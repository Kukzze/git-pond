#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { findRepo } from '../src/repo.js';
import { startServer } from '../src/server.js';

const HELP = `
  git-pond            watch the repo you are in
  git-pond <folder>   watch another one
  git-pond --demo     no repo, just the recorded stories

  -p, --port <n>      port to use (4040, or the next free one)
  -n, --limit <n>     how many commits to show (80)
      --no-open       do not open the browser
  -v, --version
  -h, --help

  It only reads. Your repo is never changed and nothing leaves your machine.
`;

function fail(message) {
  console.error(`git-pond: ${message}`);
  process.exit(1);
}

function options() {
  try {
    return parseArgs({
      allowPositionals: true,
      allowNegative: true,
      options: {
        demo: { type: 'boolean', default: false },
        open: { type: 'boolean', default: true },
        port: { type: 'string', short: 'p', default: '4040' },
        limit: { type: 'string', short: 'n', default: '80' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (error) {
    return fail(`${error.message}\n${HELP}`);
  }
}

function whole(value, name, min, max) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) fail(`--${name} wants a number from ${min} to ${max}.`);
  return number;
}

function openBrowser(url) {
  const [command, args] =
    process.platform === 'win32'
      ? [process.env.ComSpec ?? 'C:\\Windows\\System32\\cmd.exe', ['/c', 'start', '', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
  child.on('error', () => {});
  child.unref();
}

const { values, positionals } = options();

if (values.help) {
  console.log(HELP);
  process.exit(0);
}
if (values.version) {
  console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  process.exit(0);
}

const port = whole(values.port, 'port', 0, 65535);
const limit = whole(values.limit, 'limit', 10, 1000);
let repo = null;
if (!values.demo) {
  const folder = resolve(positionals[0] ?? '.');
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) fail(`There is no folder ${folder}.`);
  try {
    repo = await findRepo(folder);
  } catch (error) {
    fail(
      /not a git repository/i.test(error.message)
        ? `${folder} is not a Git repo.\nRun it inside one, or add --demo to watch the stories.`
        : error.message,
    );
  }
}

const { url } = await startServer({ port, repo, limit }).catch((error) => fail(error.message));
console.log(`\n  ${repo ? `Watching ${repo.name}` : 'Playing the stories'}\n  ${url}\n\n  Ctrl+C to stop\n`);
if (values.open) openBrowser(url);
