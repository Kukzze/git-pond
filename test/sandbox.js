// A throwaway repo for tests. Real Git, none of your own settings.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { explain } from '../public/explain.js';
import { findRepo, readRepo } from '../src/repo.js';

export async function sandbox(t, commits = 0) {
  const folder = mkdtempSync(join(tmpdir(), 'git-pond test '));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: join(folder, 'none'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Asha',
    GIT_AUTHOR_EMAIL: 'asha@example.com',
    GIT_COMMITTER_NAME: 'Asha',
    GIT_COMMITTER_EMAIL: 'asha@example.com',
    GIT_EDITOR: 'true',
  };

  const git = (...args) => {
    try {
      return execFileSync('git', args, { cwd: folder, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    } catch (error) {
      if (/CONFLICT/.test(error.stdout)) return error.stdout;
      throw error;
    }
  };
  const write = (path, text) => writeFileSync(join(folder, path), `${text}\n`);

  git('init', '--quiet', '-b', 'main');
  for (let i = 1; i <= commits; i++) {
    write('tea.txt', `step ${i}`);
    git('add', '.');
    git('commit', '-m', `Step ${i}`);
  }

  const repo = await findRepo(folder);
  let last = await readRepo(repo);
  return {
    folder,
    repo,
    git,
    write,
    read: () => readRepo(repo),
    // What the page would say about everything since the last time you asked.
    async news() {
      const before = last;
      last = await readRepo(repo);
      return explain(before, last);
    },
  };
}
