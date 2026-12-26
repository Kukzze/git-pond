import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLog, parseRefs, parseReflog, parseStatus } from '../src/parse.js';

test('status: branch, staged, unstaged, renamed, new and conflicted files', () => {
  const text = [
    '# branch.oid 1111111111111111111111111111111111111111',
    '# branch.head main',
    '1 M. N... 100644 100644 100644 aaa bbb staged.txt',
    '1 .M N... 100644 100644 100644 aaa aaa two words.txt',
    '2 R. N... 100644 100644 100644 aaa aaa R100 new name.txt',
    'old name.txt',
    'u UU N... 100644 100644 100644 100644 aaa bbb ccc both sides.txt',
    '? चाय.txt',
    '',
  ].join('\0');
  assert.deepEqual(parseStatus(text), {
    head: { commit: '1111111111111111111111111111111111111111', branch: 'main' },
    files: [
      { path: 'staged.txt', staged: 'M', unstaged: '' },
      { path: 'two words.txt', staged: '', unstaged: 'M' },
      { path: 'new name.txt', staged: 'R', unstaged: '', from: 'old name.txt' },
      { path: 'both sides.txt', staged: '', unstaged: 'U', marks: true },
      { path: 'चाय.txt', staged: '', unstaged: '?' },
    ],
  });
});

test('status: a repo with no commits, and a detached HEAD', () => {
  assert.deepEqual(parseStatus('# branch.oid (initial)\0# branch.head main\0').head, { commit: null, branch: 'main' });
  assert.deepEqual(parseStatus('# branch.oid 1234\0# branch.head (detached)\0').head, { commit: '1234', branch: null });
});

test('refs: annotated tags point to the commit, origin/HEAD and a tag on a file are left out', () => {
  const text = [
    'refs/heads/feat/tea\0aaa\0commit\0\0\0\0refs/remotes/origin/feat/tea',
    'refs/remotes/origin/HEAD\0aaa\0commit\0\0\0refs/remotes/origin/main\0',
    'refs/remotes/origin/main\0aaa\0commit\0\0\0\0',
    'refs/tags/v1\0ttt\0tag\0ccc\0commit\0\0',
    'refs/tags/key\0bbb\0blob\0\0\0\0',
    'refs/tags/key2\0uuu\0tag\0bbb\0blob\0\0',
  ].join('\n');
  assert.deepEqual(parseRefs(text), {
    branches: [{ name: 'feat/tea', commit: 'aaa', upstream: 'origin/feat/tea' }],
    remotes: [{ name: 'origin/main', commit: 'aaa' }],
    tags: [{ name: 'v1', commit: 'ccc', object: 'ttt' }],
  });
});

test('log and reflog: any character is fine in a message', () => {
  assert.deepEqual(parseLog('aaa\0bbb ccc\0Asha\x001700000000\0Merge "x" | y\0ddd\0\0Kabir\x001600000000\0First\0'), [
    { id: 'aaa', parents: ['bbb', 'ccc'], author: 'Asha', time: 1700000000, subject: 'Merge "x" | y' },
    { id: 'ddd', parents: [], author: 'Kabir', time: 1600000000, subject: 'First' },
  ]);
  assert.deepEqual(parseReflog('aaa\0HEAD@{0}\0commit: First\0'), [{ id: 'aaa', at: 'HEAD@{0}', what: 'commit: First' }]);
});
