// The small card about whatever is under the pointer.

import { command } from './words.js';

const FILES = {
  U: { say: 'Both sides changed it. You pick what stays.', run: 'git diff --' },
  '?': { say: 'New. Git does not track it yet.', run: 'git add' },
  D: { say: 'Deleted, but not staged.', run: 'git restore' },
  M: { say: 'Changed, but not staged.', run: 'git diff --' },
};

// What to write on the card: { title, lines, run }.
export function describe(thing) {
  if (thing.kind === 'commit') {
    const { id, subject, author, time, parents, sunk } = thing;
    const lines = [`${id.slice(0, 7)} by ${author}, ${ago(time)}`];
    if (sunk) lines.push('No branch has this commit. Git keeps it for about a month.');
    else if (parents.length > 1) lines.push(`A merge. It has ${parents.length} parents.`);
    else if (!parents.length) lines.push('The first commit. It has no parent.');
    return { title: subject, lines, run: `git show ${id.slice(0, 7)}` };
  }
  if (thing.kind === 'branch') {
    if (thing.ghost) return { title: thing.name, lines: ['A branch on the remote, as it was when you last fetched or pushed.'], run: 'git fetch' };
    if (thing.current) return { title: thing.name, lines: ['You are on this branch. Your next commit moves it.'], run: 'git log --oneline -10' };
    return { title: thing.name, lines: ['A branch is a name for one commit.'], run: command('git switch', thing.name) };
  }
  if (thing.kind === 'stash') return { title: thing.name, lines: [thing.what], run: `git stash show -p ${thing.name}` };
  if (thing.side === 'in')
    return { title: thing.path, lines: ['Staged. It goes into the next commit.'], run: command('git diff --staged --', thing.path) };
  const { say, run } = FILES[thing.letter] ?? FILES.M;
  return { title: thing.path, lines: [say], run: command(run, thing.path) };
}

export function createCard(card, frame, { onHide }) {
  let shown = null;

  const me = {
    pinned: false,

    show(thing, spot) {
      if (!thing) return me.hide();
      const { title, lines, run } = describe(thing);
      const text = JSON.stringify([title, lines, run]);
      if (text !== shown) {
        const name = document.createElement('b');
        name.textContent = title;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'copy';
        button.append(document.createElement('code'));
        button.firstChild.textContent = run;
        card.replaceChildren(name, ...lines.map((line) => Object.assign(document.createElement('p'), { textContent: line })), button);
        shown = text;
      }
      card.hidden = false;
      const left = Math.min(spot.x + 16, frame.clientWidth - card.offsetWidth - 10);
      const below = spot.y + 18 + card.offsetHeight < frame.clientHeight;
      card.style.left = `${Math.max(10, left)}px`;
      card.style.top = `${Math.max(10, below ? spot.y + 18 : spot.y - card.offsetHeight - 14)}px`;
    },

    pin(thing, spot) {
      me.hide();
      if (!thing) return;
      me.pinned = true;
      card.classList.add('pinned');
      me.show(thing, spot);
    },

    hide() {
      me.pinned = false;
      card.classList.remove('pinned');
      card.hidden = true;
      shown = null;
      onHide();
    },
  };
  return me;
}

const SPANS = [
  [60, 'second'],
  [60, 'minute'],
  [24, 'hour'],
  [30, 'day'],
  [12, 'month'],
  [Infinity, 'year'],
];

export function ago(time, now = Date.now() / 1000) {
  let count = Math.max(0, now - time);
  for (const [size, word] of SPANS) {
    if (count < size) {
      const whole = Math.floor(count);
      if (word === 'second') return 'just now';
      return `${whole} ${word}${whole === 1 ? '' : 's'} ago`;
    }
    count /= size;
  }
}
