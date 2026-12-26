import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layout } from '../public/layout.js';
import { arrange } from '../public/places.js';

// commits: { child: 'parent parent' }, newest first.
function pond(commits, { branches = {}, remotes = {}, head = 'main', sunk = [], files = [], stashes = [] } = {}) {
  const refs = (named) => Object.entries(named).map(([name, commit]) => ({ name, commit }));
  return {
    commits: Object.entries(commits).map(([id, parents]) => ({
      id,
      parents: parents.split(' ').filter(Boolean),
      sunk: sunk.includes(id) || undefined,
    })),
    branches: refs(branches),
    remotes: refs(remotes),
    tags: [],
    stashes,
    files,
    head: { commit: branches[head] ?? head, branch: branches[head] ? head : null },
  };
}

const at = (spots, id) => [spots.get(id).col, spots.get(id).lane];
const noneShared = (spots) =>
  assert.equal(new Set([...spots.values()].map(({ col, lane }) => `${col} ${lane}`)).size, spots.size, 'two commits in one place');

test('main is a straight line, oldest first', () => {
  const spots = layout(pond({ c: 'b', b: 'a', a: '' }, { branches: { main: 'c' } }));
  assert.deepEqual(
    ['a', 'b', 'c'].map((id) => at(spots, id)),
    [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
  );
});

test('a branch gets its own lane and a merge comes back to main', () => {
  const spots = layout(pond({ m: 'c x', x: 'b', c: 'b', b: 'a', a: '' }, { branches: { main: 'm', idea: 'x' } }));
  assert.equal(at(spots, 'c')[1], 0);
  assert.deepEqual(at(spots, 'm'), [3, 0]);
  assert.notEqual(at(spots, 'x')[1], 0);
  noneShared(spots);
});

test('commits stay where they were when new ones come', () => {
  const before = layout(pond({ x: 'b', c: 'b', b: 'a', a: '' }, { branches: { main: 'c', idea: 'x' } }));
  const after = layout(pond({ y: 'x', d: 'c', x: 'b', c: 'b', b: 'a', a: '' }, { branches: { main: 'd', idea: 'y' } }), before);
  for (const id of before.keys()) assert.deepEqual(at(after, id), at(before, id));
  noneShared(after);
});

test('nothing slides when the oldest commit falls out of view', () => {
  const before = layout(pond({ c: 'b', b: 'a', a: '' }, { branches: { main: 'c' } }));
  const after = layout(pond({ d: 'c', c: 'b', b: 'a' }, { branches: { main: 'd' } }), before);
  assert.deepEqual(at(after, 'b'), at(before, 'b'));
  assert.deepEqual(at(after, 'd'), [3, 0]);
});

test('origin/main ahead of main is still one line', () => {
  const spots = layout(pond({ d: 'c', c: 'b', b: 'a', a: '' }, { branches: { main: 'b' }, remotes: { 'origin/main': 'd' } }));
  assert.deepEqual(
    [...spots.values()].map(({ lane }) => lane),
    [0, 0, 0, 0],
  );
});

test('lost commits stay put until main grows over them', () => {
  const start = layout(pond({ c: 'b', b: 'a', a: '' }, { branches: { main: 'c' } }));
  const lost = layout(pond({ c: 'b', b: 'a', a: '' }, { branches: { main: 'a' }, sunk: ['b', 'c'] }), start);
  assert.deepEqual(at(lost, 'c'), [2, 0]);
  const grown = layout(pond({ n: 'a', c: 'b', b: 'a', a: '' }, { branches: { main: 'n' }, sunk: ['b', 'c'] }), lost);
  assert.deepEqual(at(grown, 'n'), [1, 0]);
  assert.equal(at(grown, 'b')[1], at(grown, 'c')[1]);
  assert.notEqual(at(grown, 'b')[1], 0);
  noneShared(grown);
});

test('the next commit gets a free place', () => {
  const state = pond(
    { x: 'a', b: 'a', a: '' },
    { branches: { main: 'b', idea: 'a', other: 'x' }, head: 'idea', files: [{ path: 'tea.txt', staged: 'A', unstaged: '' }] },
  );
  const { bud, pads, petals } = arrange(state);
  for (const pad of pads.values()) assert.ok(Math.hypot(pad.x - bud.x, pad.y - bud.y) > 100, 'the bud is on top of a pad');
  assert.equal(petals.get('in tea.txt').side, 'in');
});

test('an empty repo, and a branch with no commits next to others', () => {
  const empty = arrange({ ...pond({}), head: { commit: null, branch: 'main' } });
  assert.deepEqual([empty.bud.x, empty.bud.y], [0, 0]);
  const orphan = arrange({ ...pond({ b: 'a', a: '' }, { branches: { main: 'b' } }), head: { commit: null, branch: 'fresh' } });
  assert.notEqual(orphan.bud.y, 0);
  assert.deepEqual([orphan.head.x, orphan.head.y], [orphan.bud.x, orphan.bud.y]);
});

test('many branches on one commit: some koi, and a number for the rest', () => {
  const branches = Object.fromEntries(['main', ...Array.from({ length: 9 }, (_, i) => `b${i}`)].map((name) => [name, 'a']));
  const { koi, pads } = arrange(pond({ a: '' }, { branches }));
  assert.equal(koi.size + pads.get('a').hidden, 10);
  assert.ok(koi.has('main'), 'the branch you are on is always shown');
});

test('a big tangled repo stays fast and nothing overlaps', () => {
  const commits = {};
  const branches = {};
  for (let i = 999; i >= 0; i--) commits[`c${i}`] = i ? `c${Math.max(0, i - 1 - (i % 7))}${i % 5 ? '' : ` c${Math.max(0, i - 3)}`}` : '';
  for (let i = 0; i < 200; i++) branches[i ? `b${i}` : 'main'] = `c${999 - i * 3}`;
  const began = performance.now();
  noneShared(layout(pond(commits, { branches })));
  assert.ok(performance.now() - began < 1500);
});
