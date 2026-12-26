// Decides where everything goes in the pond. Only numbers in here, no drawing.

import { layout } from './layout.js';
import { at, clamp, seeded, wrap } from './maths.js';

export const COLUMN = 158;
// From the middle of a pad: up to the end of its text, down to its first koi.
const ABOVE = 98;
const BELOW = 68;
const KOI_ROW = 61;
const KOI_SHOWN = 4;
const PETALS_SHOWN = 24;
const TURTLES_SHOWN = 3;

export function arrange(state, before = {}) {
  const spots = layout(state, before.spots);
  const next = nextSpot(state, spots);
  const refs = refsByCommit(state);
  const height = laneHeights(spots, refs);
  const place = ({ col, lane }) => ({ x: col * COLUMN, y: height(lane) });

  const pads = new Map(state.commits.map((commit) => [commit.id, { ...place(spots.get(commit.id)), commit, sunk: Boolean(commit.sunk) }]));
  for (const pad of pads.values()) {
    pad.stems = pad.commit.parents.map((id) => ({ to: pads.has(id) ? id : null, angle: pads.has(id) ? toward(pad, pads.get(id)) : Math.PI }));
    pad.tags = state.tags.filter((tag) => tag.commit === pad.commit.id).map((tag) => tag.name);
  }

  const koi = new Map();
  for (const [id, list] of refs) {
    const pad = pads.get(id);
    if (!pad) continue;
    const shown = list.length > KOI_SHOWN ? list.slice(0, KOI_SHOWN - 1) : list;
    pad.hidden = list.length - shown.length;
    pad.hiddenAt = { x: pad.x, y: pad.y + BELOW + shown.length * KOI_ROW - 12 };
    shown.forEach((ref, row) =>
      koi.set(ref.key, { ...ref, x: pad.x + (row % 2 ? 7 : -3), y: pad.y + BELOW + row * KOI_ROW, pad: { x: pad.x, y: pad.y } }),
    );
  }

  const bud = { ...place(next), angle: Math.PI };
  // No commit on this branch yet? Then you wait where the first one will be.
  const head = pads.get(state.head.commit) ?? bud;
  if (state.head.commit) bud.angle = toward(bud, head);
  // Changed files float beside you. If a pad is in the way, they go to the bud.
  const taken = [...pads.values()].some((pad) => pad.x === head.x + COLUMN && pad.y === head.y);
  const beside = taken || !state.head.commit ? bud : { x: head.x + COLUMN, y: head.y };
  const loose = { x: beside.x - 40, y: beside.y + 66 };
  return {
    spots,
    pads,
    koi,
    head: { x: head.x, y: head.y },
    bud,
    loose,
    petals: scatter(state.files, bud, loose),
    turtles: float(state.stashes, head, pads, koi),
  };
}

// Where the next commit will grow. Ask the layout as if it was there already.
function nextSpot(state, spots) {
  const { commit, branch } = state.head;
  const guess = {
    ...state,
    head: { commit: 'next', branch },
    branches: state.branches.map((each) => (each.name === branch ? { ...each, commit: 'next' } : each)),
    commits: [...state.commits, { id: 'next', parents: commit ? [commit] : [] }],
  };
  return layout(guess, spots).get('next');
}

// The branch you are on first, then your other ones, then the remote ones.
function refsByCommit(state) {
  const refs = new Map();
  const add = (ref) => refs.set(ref.commit, [...(refs.get(ref.commit) ?? []), ref]);
  const branches = state.branches.map(({ name, commit }) => ({ key: name, name, commit, current: name === state.head.branch, ghost: false }));
  for (const branch of branches.sort((a, b) => b.current - a.current)) add(branch);
  for (const { name, commit } of state.remotes) add({ key: `remote ${name}`, name, commit, current: false, ghost: true });
  return refs;
}

// A lane is as tall as the koi in it need. Lane 0 is always at height 0.
function laneHeights(spots, refs) {
  const rows = new Map();
  for (const [id, { lane }] of spots) rows.set(lane, Math.max(rows.get(lane) ?? 1, Math.min(refs.get(id)?.length ?? 1, KOI_SHOWN)));
  const tall = (lane) => BELOW + (rows.get(lane) ?? 1) * KOI_ROW - 8 + ABOVE;
  return (lane) => {
    let y = 0;
    for (let each = 0; each < lane; each++) y += tall(each);
    for (let each = -1; each >= lane; each--) y -= tall(each);
    return y;
  };
}

// The direction a pad opens to its parent: left, leaning up or down a bit.
const toward = (pad, parent) => Math.PI + clamp(wrap(Math.atan2(parent.y - pad.y, parent.x - pad.x) - Math.PI), -0.95, 0.95);

// Staged files lie in the bud, the others float next to it.
function scatter(files, bud, loose) {
  const petals = new Map();
  const count = { in: 0, out: 0 };
  const add = (side, file, letter) => {
    const i = count[side]++;
    if (i >= PETALS_SHOWN) return;
    const middle = side === 'in' ? { x: bud.x + 15, y: bud.y } : loose;
    // 2.4 is the golden angle, like in a sunflower. No petal covers the one before.
    const spot = at(middle.x, middle.y, i * 2.4 + 0.6, (side === 'in' ? 7 : 15) * Math.sqrt(i));
    petals.set(`${side} ${file.path}`, { ...spot, side, path: file.path, letter, turn: seeded(file.path)() * 6.28 });
  };
  for (const file of files) {
    if (file.staged) add('in', file, file.staged);
    if (file.unstaged) add('out', file, file.unstaged);
  }
  return petals;
}

// Turtles stay in the open water under whatever is near you.
function float(stashes, head, pads, koi) {
  const near = [...pads.values(), ...koi.values()].filter((each) => Math.abs(each.x - head.x) < COLUMN * 2.5);
  const low = Math.max(head.y + BELOW, ...near.map((each) => each.y));
  return new Map(
    stashes.slice(0, TURTLES_SHOWN).map(({ id, what }, i) => [id, { x: head.x - 30 - i * 118, y: low + 92, what, name: `stash@{${i}}` }]),
  );
}
