// Runs every stories/*.txt with real Git in a throwaway folder and saves each
// state to public/stories.json. Same story, same commit ids, on every machine.
//
//   # Title
//   > One line about it
//   . git init            runs, but is not shown
//   $ git commit -m "x"   runs and is shown
//   friend git push       runs in a second clone, not shown
//   . remote              makes origin and the friend's clone
//
// Commands are git, echo with > or >>, and rm. <HEAD@{1}> becomes a short commit id.

import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findRepo, readRepo } from '../src/repo.js';

const STORIES = fileURLToPath(new URL('../stories', import.meta.url));
const OUTPUT = fileURLToPath(new URL('../public/stories.json', import.meta.url));
const START = Date.UTC(2026, 11, 15, 4, 30) / 1000;

export async function record(text) {
  const home = mkdtempSync(join(tmpdir(), 'git-pond-'));
  const mine = join(home, 'chai');
  const friend = join(home, 'friend');
  mkdirSync(mine);
  let clock = START;

  const git = (cwd, args) => {
    clock += 60;
    const who = cwd === friend ? 'Kabir' : 'Asha';
    const env = {
      ...process.env,
      GIT_CONFIG_GLOBAL: join(home, 'none'),
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: who,
      GIT_AUTHOR_EMAIL: `${who.toLowerCase()}@example.com`,
      GIT_COMMITTER_NAME: who,
      GIT_COMMITTER_EMAIL: `${who.toLowerCase()}@example.com`,
      GIT_AUTHOR_DATE: `${clock} +0530`,
      GIT_COMMITTER_DATE: `${clock} +0530`,
      GIT_EDITOR: 'true',
      GIT_PAGER: 'cat',
      LC_ALL: 'C',
    };
    try {
      return execFileSync('git', ['-c', 'advice.detachedHead=false', ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      // A conflict is a normal part of a story.
      if (/CONFLICT/.test(error.stdout)) return error.stdout;
      throw new Error(`git ${args.join(' ')}\n${error.stderr || error.stdout}`);
    }
  };

  const run = (cwd, line) => {
    const words = split(line);
    const [command, ...args] = words;
    if (command === 'git') return git(cwd, args);
    if (command === 'rm') return rmSync(join(cwd, args[0])) ?? '';
    if (command === 'echo') {
      const [said, arrow, path] = args;
      if (!path) throw new Error('echo needs a file, with a space on both sides of the arrow: echo "tea" > chai.txt');
      (arrow === '>>' ? appendFileSync : writeFileSync)(join(cwd, path), `${said.replaceAll('\\n', '\n')}\n`);
      return '';
    }
    throw new Error(`I do not know "${command}". Use git, echo or rm.`);
  };

  const setUpRemote = () => {
    git(home, ['init', '--quiet', '--bare', '-b', 'main', 'origin.git']);
    git(mine, ['remote', 'add', 'origin', '../origin.git']);
    git(mine, ['push', '--quiet', '-u', 'origin', 'main']);
    git(home, ['clone', '--quiet', 'origin.git', 'friend']);
  };

  const story = { title: '', about: '', steps: [] };
  const look = async () => trim(await readRepo(await findRepo(mine)));
  try {
    for (const [i, raw] of text.split(/\r?\n/).entries()) {
      try {
        const line = raw.trim().replace(/<([^<>]+)>/g, (_, ref) => git(mine, ['rev-parse', '--short', ref]).trim());
        if (!line) continue;
        if (line.startsWith('# ')) story.title = line.slice(2);
        else if (line.startsWith('> ')) story.about = line.slice(2);
        else if (line === '. remote') setUpRemote();
        else if (line.startsWith('. ')) run(mine, line.slice(2));
        else if (line.startsWith('friend ')) run(friend, line.slice(7));
        else if (line.startsWith('$ ')) {
          if (!story.steps.length) story.steps.push({ state: await look() });
          const command = line.slice(2);
          const output = run(mine, command).trimEnd();
          story.steps.push({ command, output, state: await look() });
        } else throw new Error('A line starts with #, >, a dot, $ or friend.');
      } catch (error) {
        throw new Error(`line ${i + 1}: ${raw}\n${error.message}`);
      }
    }
    if (!story.title) throw new Error('no title. Start with a line like "# Undo a pushed commit".');
    if (!story.steps.length) throw new Error('nothing to show. At least one line has to start with $.');
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
  return story;
}

export const readStories = () =>
  readdirSync(STORIES)
    .filter((name) => name.endsWith('.txt'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((name) => ({ id: name.replace(/^\d+-|\.txt$/g, ''), name, text: readFileSync(join(STORIES, name), 'utf8') }));

// Words, with "quoted parts" kept together.
function split(line) {
  return [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, plain]) => quoted ?? plain);
}

// The page does not need what the pond never shows.
function trim({ root, ...state }) {
  return { ...state, reflog: state.reflog.slice(0, 12) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stories = [];
  for (const { id, name, text } of readStories()) {
    const story = await record(text).catch((error) => {
      console.error(`stories/${name}, ${error.message}`);
      process.exit(1);
    });
    stories.push({ id, ...story });
    console.log(`${id}: ${story.steps.length - 1} steps`);
  }
  // One story per line, so a new one is one new line in the diff.
  writeFileSync(OUTPUT, `[\n${stories.map((story) => JSON.stringify(story)).join(',\n')}\n]\n`);
}
