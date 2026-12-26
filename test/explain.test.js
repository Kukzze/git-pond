import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sandbox } from './sandbox.js';

// Runs a command and checks the first line the page shows for it.
async function follow(t, commits, steps) {
  const box = await sandbox(t, commits);
  for (const [run, say, hint] of steps) {
    run(box);
    const news = await box.news();
    assert.match(news?.say ?? '(nothing)', say);
    if (hint) assert.match(news.hint?.run ?? '(no hint)', hint);
  }
}

test('from a new file to a commit', (t) =>
  follow(t, 0, [
    [({ write }) => write('tea.txt', 'water'), /^New: tea\.txt\.$/, /^git add tea\.txt$/],
    [({ git }) => git('add', '.'), /^tea\.txt goes into the next commit\.$/],
    [({ git }) => git('commit', '-m', 'Boil water'), /^Your first commit\.$/],
    [({ write }) => write('tea.txt', 'milk'), /^You changed tea\.txt\.$/],
    [({ git }) => git('restore', 'tea.txt'), /^tea\.txt is as it was in the last commit\.$/],
    [({ git }) => git('mv', 'tea.txt', 'chai.txt'), /^tea\.txt becomes chai\.txt in the next commit\.$/],
    [({ git }) => git('commit', '-m', 'Rename'), /^New commit on main\.$/, /^git reset --soft HEAD~1$/],
    [({ git }) => git('rm', 'chai.txt'), /^The next commit deletes chai\.txt\.$/],
  ]));

test('going back, and forward again', (t) =>
  follow(t, 4, [
    [({ git }) => git('reset', '--hard', 'HEAD~2'), /^main moved back 2 commits\.$/, /^git branch rescue [0-9a-f]{7}$/],
    [({ git }) => git('branch', 'rescue', 'ORIG_HEAD'), /^rescue holds the lost commits now\.$/],
    [({ git }) => git('merge', 'rescue'), /^main moved up to rescue\.$/],
    [({ git }) => git('branch', '-D', 'rescue'), /^rescue is deleted\.$/],
    [({ git }) => git('commit', '--amend', '-m', 'Better words'), /^You replaced the last commit\.$/, /^git reset --soft [0-9a-f]{7}$/],
    [({ git }) => git('revert', '--no-edit', 'HEAD'), /^A new commit undoes “Better words”\.$/],
  ]));

test('no branch under your feet', (t) =>
  follow(t, 3, [
    [({ git }) => git('checkout', 'HEAD~1'), /^You are on commit [0-9a-f]{7}, not on a branch\.$/, /^git switch main$/],
    [({ git }) => git('commit', '--allow-empty', '-m', 'Loose'), /^New commit, but on no branch\.$/, /^git switch -c/],
    [({ git }) => git('switch', 'main'), /^You switched to main\.$/, /^git branch rescue [0-9a-f]{7}$/],
    [({ git }) => git('switch', '--orphan', 'fresh'), /^You are on fresh, and it is empty\.$/],
    [({ git }) => git('commit', '--allow-empty', '-m', 'New start'), /^A fresh start on fresh\.$/],
  ]));

test('rebase, cherry-pick and a conflict on the way', (t) =>
  follow(t, 2, [
    [({ git }) => git('switch', '-c', 'idea'), /^New branch: idea\.$/],
    [({ git, write }) => (write('tea.txt', 'idea'), git('commit', '-am', 'Idea')), /^New commit on idea\.$/],
    [({ git }) => git('switch', 'main'), /^You switched to main\.$/],
    [({ git, write }) => (write('milk.txt', 'milk'), git('add', '.'), git('commit', '-m', 'Milk')), /^New commit on main\.$/],
    [({ git }) => git('switch', 'idea'), /^You switched to idea\.$/],
    [({ git }) => git('rebase', 'main'), /^idea now starts from main\.$/, /^git reset --keep/],
    [({ git }) => git('switch', 'main'), /^You switched to main\.$/],
    [({ git, write }) => (write('honey.txt', 'honey'), git('add', '.'), git('commit', '-m', 'Honey')), /^New commit on main\.$/],
    [({ git }) => git('cherry-pick', 'idea'), /^Copied “Idea” to here\.$/],
    [({ git }) => git('merge', '--no-ff', '-m', 'Join', 'idea'), /^idea is merged into main\.$/],
    [({ git, write }) => (git('switch', '-c', 'left', 'HEAD~1'), write('tea.txt', 'left'), git('commit', '-am', 'Left')), /^New commit on left\.$/],
    [({ git, write }) => (git('switch', 'main'), write('tea.txt', 'right'), git('commit', '-am', 'Right')), /^New commit on main\.$/],
    [({ git }) => git('merge', 'left'), /^The merge stopped\. Both sides changed tea\.txt\.$/, /^git merge --abort$/],
    [({ write }) => write('tea.txt', 'both'), /^No more conflict marks in tea\.txt\.$/, /^git add tea\.txt$/],
    [({ git }) => git('add', '.'), /^The merge is waiting for you\.$/, /^git commit$/],
    [({ git }) => git('merge', '--abort'), /^The merge is called off\.$/],
  ]));

test('the stash', (t) =>
  follow(t, 1, [
    [({ write }) => write('tea.txt', 'half done'), /^You changed tea\.txt\.$/],
    [({ git }) => git('stash'), /^Your changes are put away\.$/, /^git stash pop$/],
    [({ git }) => git('stash', 'pop'), /^Your changes are back\.$/],
    [({ git }) => git('stash'), /^Your changes are put away\.$/],
    [({ git }) => git('stash', 'drop'), /^That stash is dropped\.$/, /^git stash apply [0-9a-f]{7}$/],
  ]));

test('bisect', (t) =>
  follow(t, 6, [
    [({ git }) => git('bisect', 'start'), /^Bisect finds the commit/],
    [({ git }) => (git('bisect', 'bad'), git('bisect', 'good', 'HEAD~4')), /^Bisect wants you to test “Step \d”\.$/, /^git bisect reset$/],
    [({ git }) => git('bisect', 'reset'), /^You switched to main\.$/],
  ]));

test('two commands in one line: the way back is the last one', async (t) => {
  const { git, write, news } = await sandbox(t, 2);
  git('switch', '-c', 'idea');
  write('idea.txt', 'idea');
  git('add', '.');
  git('commit', '-m', 'Idea');
  const tip = git('rev-parse', '--short=7', 'HEAD');
  git('switch', 'main');
  write('main.txt', 'main');
  git('add', '.');
  git('commit', '-m', 'Main');
  await news();
  git('switch', 'idea');
  git('merge', '--no-edit', 'main');
  assert.equal((await news()).hint.run, `git reset --keep ${tip}`);
  git('reset', '--hard', tip);
  git('switch', 'main');
  await news();
  git('switch', 'idea');
  git('rebase', 'main');
  const { say, hint } = await news();
  assert.equal(say, 'idea now starts from main.');
  assert.equal(hint.run, `git reset --keep ${tip}`);
});

test('a rebase that stopped on the way still knows where it began', async (t) => {
  const { git, write, news } = await sandbox(t, 1);
  git('switch', '-c', 'idea');
  write('tea.txt', 'idea');
  git('commit', '-am', 'Idea');
  const tip = git('rev-parse', '--short=7', 'HEAD');
  git('switch', 'main');
  write('tea.txt', 'main');
  git('commit', '-am', 'Main');
  git('switch', 'idea');
  await news();
  git('rebase', 'main');
  assert.match((await news()).say, /^The rebase stopped at commit 1 of 1\./);
  write('tea.txt', 'both');
  git('add', '.');
  await news();
  git('rebase', '--continue');
  assert.equal((await news()).hint.run, `git reset --keep ${tip}`);
});

test('only the staged part of a file is in the commit', (t) =>
  follow(t, 1, [
    [({ git, write }) => (write('tea.txt', 'one'), git('add', '.')), /^tea\.txt goes into the next commit\.$/],
    [({ write }) => write('tea.txt', 'two'), /^You changed tea\.txt\.$/],
    [({ git }) => git('commit', '-m', 'One'), /^New commit on main\.$/],
  ]));

test('nothing changed, nothing to say', async (t) => {
  const { news } = await sandbox(t, 2);
  assert.equal(await news(), null);
});
