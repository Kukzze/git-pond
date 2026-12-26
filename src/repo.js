import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { git, gitOr } from './git.js';
import { parseLog, parseReflog, parseRefs, parseStatus } from './parse.js';

const LOG = '--format=%H%x00%P%x00%an%x00%at%x00%s';
const REFLOG = '--format=%H%x00%gd%x00%gs';
const REFS = '--format=%(refname)%00%(objectname)%00%(objecttype)%00%(*objectname)%00%(*objecttype)%00%(symref)%00%(upstream)';
const STATUS = ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=normal'];
const REFLOG_DEPTH = 80;
const FILES_SHOWN = 60;

export async function findRepo(folder) {
  const lines = await git(folder, ['rev-parse', '--absolute-git-dir', '--git-common-dir', '--is-bare-repository']);
  const [gitDir, commonDir, bare] = lines.trim().split(/\r?\n/);
  const isBare = bare === 'true';
  const root = isBare ? gitDir : (await gitOr(folder, folder, ['rev-parse', '--show-toplevel'])).trim();
  return {
    root,
    gitDir,
    commonDir: resolve(folder, commonDir),
    bare: isBare,
    name: basename(root).replace(/\.git$/, ''),
  };
}

// Two quick reads that change whenever the picture could change. The full read
// below only runs when this string is different from last time.
export async function fingerprint(repo) {
  const [status, refs] = await Promise.all([readStatus(repo), git(repo.root, ['for-each-ref', REFS])]);
  const logs = [modified(join(repo.gitDir, 'logs', 'HEAD')), modified(join(repo.commonDir, 'logs', 'refs', 'stash'))];
  // The status of a file in conflict stays the same while you fix it.
  for (const { path } of parseStatus(status).files.filter(clashes)) logs.push(modified(join(repo.root, path)));
  return { key: [status, refs, ...logs, JSON.stringify(readDoing(repo.gitDir))].join('\n'), status, refs };
}

export async function readRepo(repo, { limit = 80, seen } = {}) {
  const { status, refs } = seen ?? (await fingerprint(repo));
  const { head, files } = parseStatus(status);
  const named = parseRefs(refs);
  const born = Boolean(head.commit);

  // --date=unix turns HEAD@{0} into HEAD@{1798286807}. That one stays the same when new
  // entries come in, so explain.js can tell which ones are new.
  const [reflogText, stashText] = await Promise.all([
    born ? gitOr('', repo.root, ['log', '-g', '-z', '-n', `${REFLOG_DEPTH}`, '--no-show-signature', '--date=unix', REFLOG, 'HEAD', '--']) : '',
    gitOr('', repo.root, ['stash', 'list', '-z', REFLOG]),
  ]);
  const reflog = parseReflog(reflogText);
  const sunk = new Set(born ? await readSunk(repo, reflog) : []);
  const tips = [...named.branches, ...named.remotes, ...named.tags].map((ref) => ref.commit);
  // What you lost a moment ago is always in the picture, however old it is.
  const dropped = reflog.slice(0, 5).flatMap(({ id }) => (sunk.has(id) ? [id] : []));
  const commits = await readCommits(repo, { head: head.commit, tips: [...tips, ...sunk], dropped }, limit);
  for (const commit of commits) if (sunk.has(commit.id)) commit.sunk = true;
  for (const file of files.filter(clashes)) file.marks &&= hasMarks(join(repo.root, file.path));

  return {
    name: repo.name,
    root: repo.root,
    head: { ...head, detached: born && !head.branch },
    ...named,
    stashes: parseReflog(stashText).map(({ id, what }) => ({ id, what })),
    commits,
    files: files.slice(0, FILES_SHOWN),
    fileCount: files.length,
    doing: readDoing(repo.gitDir),
    reflog: reflog.slice(0, 40),
  };
}

// The newest commits of the whole repo, plus enough of HEAD's own past to stand
// on when it is somewhere old.
async function readCommits(repo, { head, tips, dropped }, limit) {
  const log = async (ids, count) => {
    if (!ids.length) return [];
    const args = ['log', '-z', '-n', `${count}`, '--no-show-signature', '--ignore-missing', LOG, '--stdin'];
    return parseLog(await git(repo.root, args, { input: `${ids.join('\n')}\n` }));
  };
  const mine = head ? [head] : [];
  const lists = await Promise.all([
    log([...new Set([...mine, ...tips])], limit),
    log(mine, Math.ceil(limit / 4)),
    log(dropped, Math.ceil(limit / 8)),
  ]);
  return [...new Map(lists.flat().map((commit) => [commit.id, commit])).values()];
}

// Commits HEAD has been on that no branch, tag or remote reaches any more.
async function readSunk(repo, reflog) {
  const ids = [...new Set(reflog.map((entry) => entry.id))];
  if (!ids.length) return [];
  const args = ['rev-list', '-n', '60', '--ignore-missing', ...ids, '--not', '--branches', '--tags', '--remotes', 'HEAD', '--'];
  return (await gitOr('', repo.root, args)).split('\n').filter(Boolean);
}

async function readStatus(repo) {
  // To find renames Git needs old files. A partial clone may not have them, and we do not fetch.
  if (!repo.bare) return git(repo.root, STATUS).catch(() => git(repo.root, [...STATUS, '--no-renames']));
  const [branch, commit] = await Promise.all([
    gitOr('(detached)', repo.root, ['symbolic-ref', '-q', '--short', 'HEAD']),
    gitOr('(initial)', repo.root, ['rev-parse', '--verify', '-q', 'HEAD']),
  ]);
  return `# branch.oid ${commit.trim()}\0# branch.head ${branch.trim()}\0`;
}

const clashes = (file) => file.unstaged === 'U';

function hasMarks(path) {
  try {
    return /^<{7}( |$)/m.test(readFileSync(path, 'utf8'));
  } catch {
    return false;
  }
}

// What Git is in the middle of, if anything.
function readDoing(gitDir) {
  const has = (name) => existsSync(join(gitDir, name));
  const read = (name) => {
    try {
      return readFileSync(join(gitDir, name), 'utf8').trim();
    } catch {
      return '';
    }
  };
  for (const folder of ['rebase-merge', 'rebase-apply']) {
    if (!has(folder)) continue;
    const step = Number(read(`${folder}/msgnum`) || read(`${folder}/next`)) || 0;
    const steps = Number(read(`${folder}/end`) || read(`${folder}/last`)) || 0;
    if (has(`${folder}/applying`)) return { what: 'am', step, steps };
    const doing = { what: 'rebase', branch: read(`${folder}/head-name`).replace('refs/heads/', ''), step, steps };
    // `git rebase -i` waits for you to close the list, `--exec` runs your tests in between.
    if (!steps) doing.busy = 'list';
    else if (/(^|\n)exec .*$/.test(read(`${folder}/done`))) doing.busy = 'exec';
    return doing;
  }
  if (has('MERGE_HEAD')) return { what: 'merge' };
  if (has('CHERRY_PICK_HEAD')) return { what: 'cherry-pick' };
  if (has('REVERT_HEAD')) return { what: 'revert' };
  if (has('BISECT_LOG')) return { what: 'bisect' };
  return null;
}

function modified(path) {
  try {
    const { mtimeMs, size } = statSync(path);
    return `${mtimeMs}:${size}`;
  } catch {
    return '';
  }
}
