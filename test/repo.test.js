import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fingerprint, readRepo } from '../src/repo.js';
import { sandbox } from './sandbox.js';

test('an empty repo', async (t) => {
  const { read } = await sandbox(t);
  const state = await read();
  assert.deepEqual(state.head, { commit: null, branch: 'main', detached: false });
  assert.deepEqual(state.commits, []);
});

test('files with spaces and other scripts in their name', async (t) => {
  const { read, write } = await sandbox(t);
  write('two words.txt', 'a');
  write('चाय.txt', 'b');
  assert.deepEqual((await read()).files.map((file) => file.path).sort(), ['two words.txt', 'चाय.txt']);
});

test('a hard reset sinks commits and a branch brings them back', async (t) => {
  const { read, git } = await sandbox(t, 4);
  const tip = git('rev-parse', 'HEAD');
  git('reset', '--hard', 'HEAD~2');
  const sunk = (state) => state.commits.filter((commit) => commit.sunk).map((commit) => commit.subject);
  assert.deepEqual(sunk(await read()), ['Step 4', 'Step 3']);
  git('branch', 'rescue', tip);
  assert.deepEqual(sunk(await read()), []);
});

test('a merge that stopped half way', async (t) => {
  const { read, git, write } = await sandbox(t, 1);
  git('switch', '-c', 'sweet');
  write('tea.txt', 'three sugars');
  git('commit', '-am', 'Sweet');
  git('switch', 'main');
  write('tea.txt', 'no sugar');
  git('commit', '-am', 'Plain');
  git('merge', 'sweet');
  const state = await read();
  assert.deepEqual(state.doing, { what: 'merge' });
  assert.deepEqual(state.files, [{ path: 'tea.txt', staged: '', unstaged: 'U', marks: true }]);
  write('tea.txt', 'two sugars');
  assert.equal((await read()).files[0].marks, false);
});

test('an old commit you check out is there even when the limit is small', async (t) => {
  const { git, repo } = await sandbox(t, 30);
  const old = git('rev-parse', 'HEAD~25');
  git('checkout', '--quiet', old);
  const state = await readRepo(repo, { limit: 10 });
  assert.ok(state.commits.some((commit) => commit.id === old));
  assert.equal(state.head.detached, true);
});

test('what you just lost is in the picture, however old it is', async (t) => {
  const { git, repo } = await sandbox(t, 2);
  git('switch', '-c', 'old-idea');
  git('commit', '--allow-empty', '-m', 'Old idea', '--date', '2001-01-01T00:00:00');
  git('switch', 'main');
  for (let i = 0; i < 15; i++) git('commit', '--allow-empty', '-m', `Newer ${i}`);
  git('branch', '-D', 'old-idea');
  const { commits } = await readRepo(repo, { limit: 10 });
  assert.equal(commits.length >= 10, true);
  git('switch', '--detach', 'HEAD~14');
  git('commit', '--allow-empty', '-m', 'Loose');
  git('switch', 'main');
  assert.ok((await readRepo(repo, { limit: 10 })).commits.some((commit) => commit.subject === 'Loose' && commit.sunk));
});

test('a tag on a file does not break anything', async (t) => {
  const { git, read } = await sandbox(t, 1);
  git('tag', 'key', 'HEAD:tea.txt');
  git('tag', '-a', 'v1', '-m', 'one');
  const { tags } = await read();
  assert.deepEqual(
    tags.map((tag) => tag.name),
    ['v1'],
  );
});

test('the fingerprint changes when the repo does, and only then', async (t) => {
  const { git, write, repo } = await sandbox(t, 2);
  const key = async () => (await fingerprint(repo)).key;
  let last = await key();
  assert.equal(await key(), last);
  for (const change of [
    () => write('tea.txt', 'other'),
    () => git('add', '.'),
    () => git('stash'),
    () => git('branch', 'idea'),
    () => git('tag', 'v1'),
    () => git('switch', 'idea'),
    () => git('commit', '--allow-empty', '-m', 'Empty'),
  ]) {
    change();
    const now = await key();
    assert.notEqual(now, last, String(change));
    last = now;
  }
});

test('reading does not touch the repo', async (t) => {
  const { folder, read, write } = await sandbox(t, 2);
  write('tea.txt', 'changed');
  const index = join(folder, '.git', 'index');
  const before = [readFileSync(index).toString('base64'), statSync(index).mtimeMs];
  await read();
  assert.deepEqual([readFileSync(index).toString('base64'), statSync(index).mtimeMs], before);
});
