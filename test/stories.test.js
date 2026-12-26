import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { explain } from '../public/explain.js';
import { readStories, record } from '../scripts/record.js';

const saved = JSON.parse(readFileSync(new URL('../public/stories.json', import.meta.url), 'utf8'));

for (const { id, text } of readStories()) {
  test(`story: ${id}`, async () => {
    const story = JSON.parse(JSON.stringify({ id, ...(await record(text)) }));
    const kept = saved.find((each) => each.id === id);
    assert.ok(kept, 'run npm run record');
    // Git words its output a little different from version to version, so only compare the repo.
    const states = ({ title, about, steps }) => ({ title, about, steps: steps.map(({ command, state }) => ({ command, state })) });
    assert.deepEqual(states(kept), states(story), 'run npm run record');

    const { steps } = story;
    for (let i = 1; i < steps.length; i++) {
      const news = explain(steps[i - 1].state, steps[i].state);
      assert.ok(news || steps[i].output, `nothing to show for: ${steps[i].command}`);
    }
  });
}

test('no hint can throw work away', () => {
  for (const { steps } of saved) {
    for (let i = 1; i < steps.length; i++) {
      const run = explain(steps[i - 1].state, steps[i].state)?.hint?.run ?? '';
      assert.doesNotMatch(run, /--hard|--force|\bclean\b|branch -D|stash (drop|clear)/);
    }
  }
});
