import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS, pickKind } from '../public/koi.js';

for (const [name, { body, marks, color, second, other }] of Object.entries(KINDS)) {
  test(`koi: ${name}`, () => {
    assert.ok(body && color, 'it needs a body and a color');
    assert.equal(Boolean(second), Boolean(other), 'second and other go together');
    for (const mark of [...marks, ...(second ?? [])]) {
      const [from, to] = mark;
      assert.ok(mark.length === 4 && from >= 0 && from < to && to <= 15, `look at this mark again: [${mark}]`);
    }
  });
}

test('main is red and white, and nobody gets a kind twice while there are others', () => {
  assert.equal(pickKind('main'), 'kohaku');
  const used = new Set();
  for (let i = 0; i < Object.keys(KINDS).length - 1; i++) {
    const kind = pickKind(`branch ${i}`, used);
    assert.ok(!used.has(kind) && kind !== 'kohaku', kind);
    used.add(kind);
  }
  assert.ok(KINDS[pickKind('one more', used)]);
  assert.equal(pickKind('idea'), pickKind('idea'));
});
