import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe } from '../public/card.js';
import { command, names, title } from '../public/words.js';

test('a command only gets a name that is safe to paste', () => {
  assert.equal(command('git switch', 'feat/tea'), 'git switch feat/tea');
  assert.equal(command('git add', 'two words.txt'), 'git add "two words.txt"');
  assert.equal(command('git tag -d', 'v1;reboot'), 'git tag -d "v1;reboot"');
  assert.equal(command('git add', '-rf'), 'git add ./-rf');
  for (const name of ['$(reboot).txt', '`reboot`', 'a"b', 'a\\b', '%PATH%', 'wow!', 'two\nlines']) assert.equal(command('git add', name), null, name);
});

test('names and titles stay short', () => {
  const files = ['a/tea.txt', 'milk.txt', 'sugar/', 'honey.txt'].map((path) => ({ path }));
  assert.equal(names(files.slice(0, 1)), 'tea.txt');
  assert.equal(names(files.slice(1, 3)), 'milk.txt and sugar');
  assert.equal(names(files), 'tea.txt and 3 more');
  assert.equal(title({ commits: [{ id: 'abcdef123', subject: 'x'.repeat(60) }] }, 'abcdef123').length, 47);
  assert.equal(title({ commits: [] }, 'abcdef123'), 'abcdef1');
});

test('the card knows what you point at', () => {
  const commit = { kind: 'commit', id: 'abcdef1234', subject: 'Boil water', author: 'Asha', time: 0, parents: [] };
  assert.deepEqual(describe(commit).lines[1], 'The first commit. It has no parent.');
  assert.match(describe({ ...commit, sunk: true }).lines[1], /^No branch has this commit/);
  assert.equal(describe({ kind: 'branch', name: 'idea' }).run, 'git switch idea');
  assert.equal(describe({ kind: 'file', side: 'out', letter: '?', path: 'two words.txt' }).run, 'git add "two words.txt"');
  assert.equal(describe({ kind: 'file', side: 'out', letter: '?', path: '$(reboot)' }).run, null);
});
