// Compares two states of a repo and says in plain words what happened.
// Returns { say, more, hint } or null. `hint` is a command worth knowing right
// now, usually the way back. It never suggests anything that throws work away.

import { between, changes, command, count, freeName, hint, names, pick, short, title } from './words.js';

export function explain(before, now) {
  if (!before) return arrive(now);
  if (before.head.commit && !now.head.commit) {
    return {
      say: `You are on ${now.head.branch}, and it is empty.`,
      more: 'Your next commit here has no parent. The other branches are still there.',
    };
  }
  // The first one with something to say wins, so the order matters: a stash also
  // resets HEAD, and every commit also changes the list of files.
  const news = newMoves(before, now);
  return (
    halted(before, now, news) ??
    stashed(before, now) ??
    (news.length ? moved(before, now, news) : null) ??
    renamed(before, now) ??
    remotes(before, now) ??
    branches(before, now) ??
    tags(before, now) ??
    files(before, now)
  );
}

function arrive(now) {
  if (!now.head.commit) return { say: 'No commits yet.', more: 'Make a file, git add it, then git commit.' };
  if (now.doing) return waiting(now);
  if (now.head.detached) return loose(now);
  return { say: `You are on ${now.head.branch}.`, more: `The last commit here is ${title(now, now.head.commit)}.` };
}

function loose(now) {
  const cameFrom = now.reflog.map(({ what }) => /^checkout: moving from (\S+)/.exec(what)?.[1]);
  const branch = cameFrom.find((name) => now.branches.some((each) => each.name === name));
  return {
    say: `You are on commit ${short(now.head.commit)}, not on a branch.`,
    more: 'Good for looking around. Commits you make here belong to no branch.',
    hint: branch && hint('Go back', command('git switch', branch)),
  };
}

// Merge, rebase and friends that stopped half way.

const STEPS = {
  merge: { go: 'git commit', stop: 'git merge --abort' },
  rebase: { go: 'git rebase --continue', stop: 'git rebase --abort' },
  'cherry-pick': { go: 'git cherry-pick --continue', stop: 'git cherry-pick --abort' },
  revert: { go: 'git revert --continue', stop: 'git revert --abort' },
  am: { go: 'git am --continue', stop: 'git am --abort' },
};

const clashes = (state) => state.files.filter((file) => file.unstaged === 'U');

function halted(before, now, news) {
  if (now.doing?.what === 'bisect') return searching(before, now);
  if (now.doing) {
    const other = JSON.stringify(before.doing) !== JSON.stringify(now.doing);
    if (other || clashes(before).length !== clashes(now).length) return waiting(now, !before.doing);
    const had = new Set(clashes(before).flatMap((file) => (file.marks ? [file.path] : [])));
    const fixed = clashes(now).filter((file) => !file.marks && had.has(file.path));
    if (!fixed.length) return null;
    return {
      say: `No more conflict marks in ${names(fixed)}.`,
      more: 'If that is how you want it, tell Git with git add.',
      hint: hint('It is done', command('git add', fixed[0].path)),
    };
  }
  if (!(before.doing?.what in STEPS)) return null;
  const stayed = now.head.commit === before.head.commit && !/^commit/.test(news[0]?.what ?? '');
  if (!stayed && !/\(abort\)/.test(now.reflog[0]?.what ?? '')) return null;
  const left = clashes(before).filter(({ path }) => now.files.some((file) => file.path === path));
  return {
    say: `The ${before.doing.what} is called off.`,
    more: left.length ? `What it wrote is still in ${names(left)}, so look before you commit.` : 'Everything is back to how it was.',
  };
}

function waiting(now, isNew = false) {
  const { what, step, steps, busy } = now.doing;
  if (what === 'bisect') return searching(null, now);
  const { go, stop } = STEPS[what];
  const stuck = clashes(now);
  const where = steps ? ` at commit ${step} of ${steps}` : '';
  if (stuck.length) {
    return {
      say: `The ${what} stopped${where}. Both sides changed ${names(stuck)}.`,
      more: `Pick what stays, git add it, then ${go}`,
      // Later on this would throw away what you have sorted out by hand.
      hint: isNew ? hint('Call it off', stop) : undefined,
    };
  }
  if (what === 'am') {
    return {
      say: `A patch did not fit${where}.`,
      more: 'Change the files by hand, git add them, then git am --continue.',
      hint: isNew ? hint('Call it off', stop) : undefined,
    };
  }
  if (busy === 'list') return { say: 'Git asks what to do with each commit.', more: 'Change the list in your editor, then save and close it.' };
  if (busy === 'exec') return { say: `The rebase runs your command${where}.`, more: `If it stops there, fix it, then ${go}` };
  return { say: `The ${what} is waiting for you${where}.`, more: 'Nothing is in conflict.', hint: hint('When you are ready', go) };
}

function searching(before, now) {
  const stop = hint('Stop looking', 'git bisect reset');
  if (now.head.detached && now.head.commit !== before?.head.commit) {
    return {
      say: `Bisect wants you to test ${title(now, now.head.commit)}.`,
      more: 'Then say git bisect good or git bisect bad, and it halves what is left.',
      hint: stop,
    };
  }
  if (before?.doing) return null;
  return {
    say: 'Bisect finds the commit that broke something.',
    more: 'Mark a broken commit with git bisect bad, and one that worked with git bisect good.',
    hint: stop,
  };
}

function stashed(before, now) {
  const had = new Set(before.stashes.map((stash) => stash.id));
  const has = new Set(now.stashes.map((stash) => stash.id));
  if (now.stashes.some((stash) => !had.has(stash.id))) {
    return {
      say: 'Your changes are put away.',
      more: 'The turtle carries them. They belong to no branch, so you can take them anywhere.',
      hint: hint('Bring them back', 'git stash pop'),
    };
  }
  const gone = before.stashes.filter((stash) => !has.has(stash.id));
  if (!gone.length) return null;
  if (now.fileCount > before.fileCount) return { say: 'Your changes are back.', more: 'The turtle let go of them.' };
  return {
    say: pick(gone, 'That stash is dropped.', `${gone.length} stashes are dropped.`),
    more: `Git keeps ${pick(gone, 'it', 'them')} for a while.`,
    hint: hint(pick(gone, 'Bring it back', 'Bring the newest back'), `git stash apply ${short(gone[0].id)}`),
  };
}

// HEAD moved. Its reflog says why.

function moved(before, now, news) {
  const { what } = news[0];
  const { commit, branch } = now.head;
  const old = whereItBegan(before, now, news);
  const move = {
    before,
    now,
    what,
    old,
    lost: newlySunk(before, now),
    who: branch ?? 'You',
    back: old && old !== commit ? hint('Go back', `git reset --keep ${short(old)}`) : undefined,
  };

  if (/^commit/.test(what)) return committed(move);
  if (/^checkout: moving from/.test(what)) return switched(move);
  if (/\(finish\)/.test(what)) return rebased(move);
  if (/^(merge|pull)/.test(what)) return merged(move);
  if (/^reset/.test(what)) return wentBack(move);
  if (/^Branch: renamed/.test(what)) return renamed(before, now);
  if (/^cherry-pick/.test(what)) {
    return { say: `Copied ${title(now, commit)} to here.`, more: 'Same change, new commit. The original stays where it is.', hint: move.back };
  }
  if (/^revert/.test(what)) {
    const undone = /Revert "(.*)"/.exec(what)?.[1];
    return {
      say: undone ? `A new commit undoes “${undone}”.` : 'A new commit undoes an old one.',
      more: 'The old commit is still there, so this is fine even after a push.',
      hint: move.back,
    };
  }
  return old === commit ? null : { say: `You are at ${title(now, commit)} now.`, hint: move.back };
}

// Where the branch was before the last command. That is not always where you were
// before: `git switch main && git pull` is two moves, and a rebase is many.
function whereItBegan(before, now, news) {
  if (/\(finish\)/.test(news[0].what)) {
    const start = now.reflog.findIndex(({ what }) => /\(start\)/.test(what));
    return now.reflog[start + 1]?.id;
  }
  const hop = news.slice(1).find(({ what }) => /^checkout: moving/.test(what));
  return hop?.id ?? before.head.commit;
}

function committed({ before, now, what, back }) {
  const { branch } = now.head;
  if (/^commit \(initial\)/.test(what)) {
    if (!before.commits.length) return { say: 'Your first commit.', more: 'Every commit is a pad. The next one grows from this one.' };
    return { say: `A fresh start on ${branch}.`, more: 'This commit has no parent, so nothing connects it to the others.' };
  }
  if (/^commit \(amend\)/.test(what)) {
    return {
      say: 'You replaced the last commit.',
      more: 'A commit never changes. Git made a new one and let the old one sink.',
      hint: hint('Go back to the old one', `git reset --soft ${short(now.reflog[1].id)}`),
    };
  }
  if (/^commit \(merge\)/.test(what)) {
    return { say: 'Conflicts sorted, merge done.', more: 'The new commit has two parents, one from each side.', hint: back };
  }
  if (!branch && now.doing?.what === 'rebase') {
    return { say: 'New commit.', more: `${now.doing.branch} gets it when the rebase is done.`, hint: hint('Go on', 'git rebase --continue') };
  }
  if (!branch) {
    return {
      say: 'New commit, but on no branch.',
      more: 'Only you are holding it. Switch away and it sinks.',
      hint: hint('Keep it', `git switch -c ${freeName(now, 'my-branch')}`),
    };
  }
  const left = now.files.filter((file) => file.unstaged);
  const half = left.filter((file) => before.files.some((each) => each.path === file.path && each.staged));
  let more = `${branch} moved up to it.`;
  if (half.length) more = `Only the part of ${names(half)} you staged is in it.`;
  else if (left.length) more = `${names(left)} ${pick(left, 'is not in it, because it was', 'are not in it, because they were')} not staged.`;
  return { say: `New commit on ${branch}.`, more, hint: hint('Undo, but keep the changes', 'git reset --soft HEAD~1') };
}

function switched({ before, now, what, lost }) {
  const { branch, commit } = now.head;
  if (!branch) return loose(now);
  if (!before.branches.some((each) => each.name === branch)) {
    const from = /^checkout: moving from (\S+)/.exec(what)[1];
    const same = commit === before.head.commit && !before.head.detached;
    return {
      say: `New branch: ${branch}.`,
      more: `It starts ${same ? `where ${from} is` : `at ${title(now, commit)}`}. A branch is only a name that moves.`,
    };
  }
  if (lost.length) {
    return {
      say: `You switched to ${branch}.`,
      more: `${pick(lost, 'The commit you made is on no branch, so it sinks.', 'The commits you made are on no branch, so they sink.')}`,
      hint: rescue(now, lost),
    };
  }
  const carried = now.fileCount ? ' Your uncommitted changes came along.' : '';
  return { say: `You switched to ${branch}.`, more: `Your files now look like ${title(now, commit)}.${carried}` };
}

function rebased({ now, old, lost, who, back }) {
  const { commit } = now.head;
  if (old === commit) return { say: 'The rebase changed nothing.', more: `${who} is where it was.` };
  const copied = between(now, commit, old);
  const base = now.reflog.map(({ what }) => /\(start\): checkout (\S+)/.exec(what)?.[1]).find(Boolean);
  if (!copied.length) return { say: `${who} moved up to ${nameOf(now, base)}.`, more: 'It had nothing of its own to copy.', hint: back };

  const sinks = lost.some((each) => each.id === old);
  const rest = sinks
    ? pick(copied, 'The old one sinks.', 'The old ones sink.')
    : pick(copied, 'Another branch still has the old one.', 'Another branch still has the old ones.');
  if (/^(HEAD|@)/.test(base)) {
    return {
      say: `You rewrote ${count(copied.length, 'commit')} on ${who}.`,
      more: `${rest} Do not do this to commits that others already have.`,
      hint: back,
    };
  }
  return {
    say: `${who} now starts from ${nameOf(now, base)}.`,
    more: `${pick(copied, 'Its commit is a new copy.', 'Its commits are new copies.')} ${rest}`,
    hint: back,
  };
}

function merged({ now, what, old, who, back }) {
  const { commit, branch } = now.head;
  const { parents = [] } = now.commits.find((each) => each.id === commit) ?? {};
  const made = /Merge made/.test(what);
  if (/^pull/.test(what)) {
    const news = between(now, old, commit).length - (made ? 1 : 0);
    // Only the newest commits are here. If the start is not, there were more than we can count.
    const all = now.commits.some((each) => each.id === old);
    return {
      say: all ? `Pulled ${count(news, 'commit')}.` : `Pulled more than ${count(news, 'commit')}.`,
      more: made ? 'You had commits of your own, so Git made a merge commit too.' : `${who} moved up to match the remote.`,
      hint: back,
    };
  }
  // `git merge -` ends up here as @{-1}.
  const given = /^merge (.+?): /.exec(what)?.[1] ?? '';
  const other = given.startsWith('@')
    ? (now.branches.find((each) => each.commit === (parents[1] ?? commit) && each.name !== branch)?.name ?? 'the other branch')
    : given.split(' ').join(' and ');
  if (/fast-forward/i.test(what)) {
    return { say: `${who} moved up to ${other}.`, more: 'Nothing to combine, so there is no merge commit. Only the name moved.', hint: back };
  }
  if (parents.length > 2)
    return { say: `${other} are merged into ${branch ?? 'this commit'}.`, more: `The new commit has ${parents.length} parents.`, hint: back };
  return { say: `${other} is merged into ${branch ?? 'this commit'}.`, more: 'The new commit has two parents, one from each side.', hint: back };
}

function wentBack({ before, now, old, lost, who }) {
  const { commit } = now.head;
  if (old === commit) return unstaged(before, now);
  const undone = between(before, commit, old);
  const gained = between(now, old, commit);
  const place = title(now, commit);
  if (!undone.length) return { say: `${who} moved forward ${count(gained.length, 'commit')}.`, more: `Now at ${place}.` };

  let say = `${who} moved back ${count(undone.length, 'commit')}.`;
  if (gained.length) say = `${who} moved to ${place}.`;
  else if (!before.commits.some((each) => each.id === commit)) say = `${who} moved back to ${place}.`;
  const kept = now.fileCount > before.fileCount && now.files.some((file) => file.unstaged !== '?');
  const inFiles = kept ? ` ${pick(undone, 'Its', 'Their')} changes are back in your files.` : '';
  if (!lost.length) return { say, more: `A branch or a tag still has ${pick(undone, 'it', 'them')}.${inFiles}` };
  return {
    say,
    more: `${pick(lost, 'No branch has it now, so it sinks. Git keeps it', 'No branch has them now, so they sink. Git keeps them')} for about a month.${inFiles}`,
    hint: rescue(now, lost),
  };
}

// `git reset` that stays on the same commit.
function unstaged(before, now) {
  // A new folder is one line in git status, until you stage the files in it.
  const kept = (file) => now.files.some(({ path }) => path === file.path || (path.endsWith('/') && file.path.startsWith(path)));
  if (now.fileCount <= now.files.length && before.files.some((file) => !kept(file))) {
    return { say: 'Your files are as they were in the last commit.', more: 'Changes that were never committed are gone.' };
  }
  if (before.files.some((file) => file.staged) && !now.files.some((file) => file.staged)) {
    return { say: 'Nothing is staged any more.', more: 'Your changes are still in the files.' };
  }
  return null;
}

function rescue(now, lost) {
  const parents = new Set(lost.flatMap((commit) => commit.parents));
  const tip = lost.find((commit) => !parents.has(commit.id)) ?? lost[0];
  return hint(pick(lost, 'Get it back', 'Get them back'), `git branch ${freeName(now, 'rescue')} ${short(tip.id)}`);
}

// Branches, remotes and tags that changed while you stood still.

function renamed(before, now) {
  const { gone, fresh } = changes(before.branches, now.branches);
  if (gone.length !== 1 || fresh.length !== 1 || gone[0].commit !== fresh[0].commit) return null;
  return { say: `${gone[0].name} is called ${fresh[0].name} now.`, more: 'Same commits, new name.' };
}

function remotes(before, now) {
  const { gone, fresh, moved } = changes(before.remotes, now.remotes);
  const changed = [...fresh, ...moved];
  const [first] = gone;
  // origin/main is gone and github/main is new, at the same commit.
  const inside = (refs) => refs.map(({ name, commit }) => `${name.slice(name.indexOf('/'))} ${commit}`).join();
  if (first && inside(gone) === inside(fresh)) {
    return { say: `${first.name.split('/')[0]} is called ${fresh[0].name.split('/')[0]} now.`, more: 'Same remote, new name.' };
  }
  if (!changed.length) {
    if (!first) return null;
    return { say: pick(gone, `${first.name} is gone.`, `${gone.length} remote branches are gone.`), more: 'Your own branches are not touched.' };
  }
  if (changed.length > 1)
    return { say: `${changed.length} remote branches ${moved.length ? 'changed' : 'are new'}.`, more: 'Your own branches did not move.' };

  const [remote] = changed;
  const mine =
    now.branches.find((branch) => branch.upstream === remote.name) ?? now.branches.find((branch) => remote.name.endsWith(`/${branch.name}`));
  const known = before.commits.some((commit) => commit.id === remote.commit);
  if (mine?.commit === remote.commit && known) return { say: `You pushed ${mine.name}.`, more: `${remote.name} is now at the same commit as yours.` };
  const coming = mine ? between(now, mine.commit, remote.commit) : [];
  if (!coming.length) {
    return { say: fresh.length ? `New on the remote: ${remote.name}.` : `${remote.name} moved.`, more: `It is at ${title(now, remote.commit)} now.` };
  }
  // A pull with commits on both sides needs a decision first, a merge does not.
  const easy = mine.upstream === remote.name && !between(now, remote.commit, mine.commit).length;
  return {
    say: `${remote.name} has ${count(coming.length, 'new commit')}.`,
    more: `Your ${mine.name} did not move. Fetch only looks.`,
    hint: mine.name === now.head.branch ? hint('Take them', easy ? 'git pull' : command('git merge', remote.name)) : undefined,
  };
}

function branches(before, now) {
  const { gone, fresh, moved } = changes(before.branches, now.branches);
  if (gone.length) {
    const [branch] = gone;
    const lost = newlySunk(before, now);
    let more = 'Only the name is gone. A branch or a tag still has its commits.';
    if (lost.length) more = `Nothing else has its ${pick(lost, 'commit, so it sinks', `${lost.length} commits, so they sink`)}.`;
    else if (!now.commits.some((commit) => commit.id === branch.commit)) more = 'Its commits may be on no branch now, so keep this number.';
    return {
      say: pick(gone, `${branch.name} is deleted.`, `${gone.length} branches are deleted.`),
      more,
      hint: hint('Bring it back', command('git branch', branch.name, ` ${short(branch.commit)}`)),
    };
  }
  if (fresh.length) {
    const [branch] = fresh;
    const saved = before.commits.find((commit) => commit.id === branch.commit)?.sunk;
    if (saved) return { say: `${branch.name} holds the lost commits now.`, more: 'They have a name again, so they come back up.' };
    return { say: `New branch: ${branch.name}.`, more: `You are still on ${now.head.branch ?? 'the same commit'}.` };
  }
  if (moved.length) return { say: `${moved[0].name} moved.`, more: `It is at ${title(now, moved[0].commit)} now.` };
  return null;
}

function tags(before, now) {
  const { gone, fresh } = changes(before.tags, now.tags);
  if (fresh.length) {
    const [tag] = fresh;
    const more = 'A tag stays on its commit. Branches move, tags do not.';
    if (fresh.length > 1) return { say: `${fresh.length} new tags.`, more };
    return { say: `${title(now, tag.commit)} is ${tag.name} now.`, more, hint: hint('Take it off', command('git tag -d', tag.name)) };
  }
  if (gone.length) {
    const [tag] = gone;
    return {
      say: `Tag ${tag.name} is gone.`,
      more: newlySunk(before, now).length ? 'Nothing else has its commit, so it sinks.' : 'The commit is still there.',
      hint: hint('Bring it back', command('git tag', tag.name, ` ${short(tag.object ?? tag.commit)}`)),
    };
  }
  return null;
}

// Nothing but files changed.

function files(before, now) {
  // Only the first files have names here, the rest is just a number.
  if (before.fileCount > before.files.length || now.fileCount > now.files.length) {
    if (before.fileCount === now.fileCount) return null;
    return {
      say: now.fileCount ? `${count(now.fileCount, 'changed file')}.` : 'No changed files.',
      more: `A moment ago there were ${before.fileCount || 'none'}.`,
    };
  }
  const was = new Map(before.files.map((file) => [file.path, file]));
  const is = new Map(now.files.map((file) => [file.path, file]));

  const stuck = clashes(now).filter((file) => was.get(file.path)?.unstaged !== 'U');
  if (stuck.length) return { say: `Both sides changed ${names(stuck)}.`, more: 'Pick what stays, then git add it. The stash is still there.' };

  const staged = now.files.filter((file) => file.staged && file.staged !== was.get(file.path)?.staged);
  if (staged.length === 1 && staged[0].from) {
    return { say: `${names([{ path: staged[0].from }])} becomes ${names(staged)} in the next commit.`, more: 'Git saw that it is the same file.' };
  }
  if (staged.length && staged.every((file) => file.staged === 'D')) {
    return { say: `The next commit deletes ${names(staged)}.`, more: `Older commits still have ${pick(staged, 'it', 'them')}.` };
  }
  if (staged.length)
    return { say: `${names(staged)} ${pick(staged, 'goes', 'go')} into the next commit.`, more: 'git commit saves what is staged, nothing else.' };

  const back = now.files.filter((file) => !file.staged && was.get(file.path)?.staged);
  if (back.length) {
    return {
      say: `${names(back)} will not be in the next commit.`,
      more: pick(back, 'The change is still in the file.', 'The changes are still in the files.'),
    };
  }

  const fresh = now.files.filter((file) => file.unstaged === '?' && !was.has(file.path));
  if (fresh.length) {
    return {
      say: `New: ${names(fresh)}.`,
      more: pick(fresh, 'Git sees it but does not track it yet.', 'Git sees them but does not track them yet.'),
      hint: hint('Track it', command('git add', fresh[0].path)),
    };
  }

  const touched = now.files.filter((file) => file.unstaged && file.unstaged !== was.get(file.path)?.unstaged);
  if (touched.length && touched.every((file) => file.unstaged === 'D')) {
    return {
      say: `You deleted ${names(touched)}.`,
      more: touched[0].staged ? 'What you staged is still there.' : `The last commit still has ${pick(touched, 'it', 'them')}.`,
      hint: hint('Bring it back', command('git restore', touched[0].path)),
    };
  }
  if (touched.length) return { say: `You changed ${names(touched)}.`, more: 'Only in your folder so far. git add puts it in the next commit.' };

  const cleared = before.files.filter((file) => !is.has(file.path));
  if (!cleared.length) return null;
  if (cleared.every((file) => file.unstaged === '?' || file.staged === 'A')) {
    return { say: `Git does not see ${names(cleared)} any more.`, more: `It has no copy of ${pick(cleared, 'it', 'them')} either.` };
  }
  return {
    say: `${names(cleared)} ${pick(cleared, 'is as it was', 'are as they were')} in the last commit.`,
    more: 'Changes that were never committed are gone.',
  };
}

// "main" if a branch is there, the message of the commit if not.
function nameOf(state, base) {
  if (!base) return 'the new base';
  if (!/^[0-9a-f]{7,}$/.test(base)) return base;
  const ref = [...state.remotes, ...state.branches].find(({ name, commit }) => commit.startsWith(base) && name !== state.head.branch);
  return ref?.name ?? title(state, state.commits.find((commit) => commit.id.startsWith(base))?.id ?? base);
}

// What HEAD did since the last state, newest first.
function newMoves(before, now) {
  const last = before.reflog[0];
  if (!last) return now.reflog;
  const known = now.reflog.findIndex((move) => move.id === last.id && move.at === last.at && move.what === last.what);
  return known === -1 ? now.reflog : now.reflog.slice(0, known);
}

function newlySunk(before, now) {
  const already = new Set(before.commits.flatMap((commit) => (commit.sunk ? [commit.id] : [])));
  return now.commits.filter((commit) => commit.sunk && !already.has(commit.id));
}
