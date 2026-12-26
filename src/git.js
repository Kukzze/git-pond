import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Windows looks for git.exe in the working folder before PATH. That folder would be
// the repo, and anyone can put a file there. So Git starts here and gets -C.
const HERE = fileURLToPath(new URL('.', import.meta.url));

// git-pond only ever reads. GIT_OPTIONAL_LOCKS=0 stops our `git status` from taking
// index.lock, which would break the command you are running yourself.
const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1', LC_ALL: 'C' };
// Git sets these inside hooks. They would send us to another repo.
for (const name of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY', 'GIT_PREFIX']) delete env[name];

// Settings of yours that would change what we read, or run a program of the repo.
const ALWAYS = ['-c', 'core.quotePath=false', '-c', 'core.fsmonitor=false', '-c', 'i18n.logOutputEncoding=UTF-8'];

export function git(folder, args, { input = '' } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', ['-C', folder, ...ALWAYS, ...args], { cwd: HERE, env, windowsHide: true });
    const out = [];
    const err = [];
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => err.push(chunk));
    child.on('error', (error) => {
      reject(error.code === 'ENOENT' ? new Error('Could not start git. Is it installed?') : error);
    });
    child.on('close', (code) => {
      if (code === 0) return resolve(Buffer.concat(out).toString('utf8'));
      const error = new Error(Buffer.concat(err).toString('utf8').trim() || `git ${args[0]} exited with ${code}`);
      error.code = code;
      reject(error);
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

export const gitOr = (fallback, ...call) => git(...call).catch(() => fallback);
