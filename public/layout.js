// Gives every commit a column (older to newer, left to right) and a lane (up and
// down, main is lane 0). `before` is the last result. Commits that were there
// already keep their place, so pads do not jump around while you work.

const TRUNKS = ['main', 'master', 'trunk', 'develop'];
const key = (lane, col) => `${lane}:${col}`;

export function layout(state, before = new Map()) {
  const byId = new Map(state.commits.map((commit) => [commit.id, commit]));
  const columns = countColumns(byId);
  keepColumns(columns, before);
  const lanes = pickLanes(state, byId, columns, before);
  return new Map([...columns].map(([id, col]) => [id, { col, lane: lanes.get(id) }]));
}

// One further right than the furthest parent.
function countColumns(byId) {
  const columns = new Map();
  for (const start of byId.keys()) {
    const todo = [start];
    while (todo.length) {
      const id = todo.at(-1);
      const parents = byId.get(id).parents.filter((parent) => byId.has(parent));
      const waiting = columns.has(id) ? [] : parents.filter((parent) => !columns.has(parent));
      if (waiting.length) {
        todo.push(...waiting);
        continue;
      }
      columns.set(id, 1 + Math.max(-1, ...parents.map((parent) => columns.get(parent))));
      todo.pop();
    }
  }
  return columns;
}

// When the oldest commits fall out of view everything would slide left by one.
// Let the commits vote on how far, and slide it back.
function keepColumns(columns, before) {
  const votes = new Map();
  for (const [id, col] of columns) {
    if (!before.has(id)) continue;
    const slid = before.get(id).col - col;
    votes.set(slid, (votes.get(slid) ?? 0) + 1);
  }
  const [slid] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [0];
  if (slid) for (const [id, col] of columns) columns.set(id, col + slid);
}

function pickLanes(state, byId, columns, before) {
  const lanes = new Map();
  const taken = new Map();
  const put = (id, lane) => {
    lanes.set(id, lane);
    taken.set(key(lane, columns.get(id)), id);
  };

  // All of them stay where they were, or none.
  const stay = (ids) => {
    const free = ids.every((id) => before.has(id) && !taken.has(key(before.get(id).lane, columns.get(id))));
    if (free) for (const id of ids) put(id, before.get(id).lane);
    return free;
  };

  // Follow first parents down until we meet something that has a lane.
  const lay = (tip, isTrunk = false) => {
    const chain = [];
    let id = tip;
    while (byId.has(id) && !lanes.has(id)) {
      chain.push(id);
      id = byId.get(id).parents[0];
    }
    if (!chain.length) return;
    const from = columns.get(chain.at(-1));
    const to = columns.get(chain[0]);
    const parent = lanes.has(id) ? id : null;
    const lane = freeLane(taken, from, to, parent, isTrunk ? 0 : (lanes.get(parent) ?? 0), isTrunk);
    for (const each of chain) put(each, lane);
    // The stem runs through the empty columns in between, so nothing else may sit there.
    for (let col = from; col <= to; col++) if (!taken.has(key(lane, col))) taken.set(key(lane, col), 'stem');
  };

  const alive = state.commits.filter((commit) => !commit.sunk).map((commit) => commit.id);
  const tips = [...state.branches, ...state.remotes, ...state.tags]
    .map((ref) => ref.commit)
    .filter((id) => byId.has(id))
    .sort((a, b) => columns.get(b) - columns.get(a));

  for (const id of alive) stay([id]);
  for (const id of findTrunk(state)) lay(id, true);
  // Sunk commits go where they were, unless main grew over them. Then they drift off together.
  const adrift = sunkChains(state, byId).filter((chain) => !stay(chain));
  for (const id of [state.head.commit, ...tips, ...alive]) lay(id);
  for (const [tip] of adrift) lay(tip);
  return lanes;
}

function sunkChains(state, byId) {
  const seen = new Set();
  const chains = [];
  for (const { id: tip, sunk } of state.commits) {
    if (!sunk || seen.has(tip)) continue;
    const chain = [];
    for (let id = tip; byId.get(id)?.sunk && !seen.has(id); id = byId.get(id).parents[0]) {
      seen.add(id);
      chain.push(id);
    }
    chains.push(chain);
  }
  return chains;
}

// The nearest lane with room. A branch goes straight on if it can, but lane 0 is
// only for main.
function freeLane(taken, from, to, parent, near, isTrunk) {
  const free = (lane) => {
    for (let col = from; col <= to; col++) if (taken.has(key(lane, col))) return false;
    const left = taken.get(key(lane, from - 1));
    return (left === undefined || left === parent) && !taken.has(key(lane, to + 1));
  };
  if ((isTrunk || near !== 0) && free(near)) return near;
  for (let away = 1; ; away++) {
    for (const lane of [near - away, near + away]) if ((isTrunk || lane !== 0) && free(lane)) return lane;
  }
}

// main and the remote's main, so both stay on one line.
function findTrunk(state) {
  for (const name of TRUNKS) {
    const refs = [...state.branches.filter((ref) => ref.name === name), ...state.remotes.filter((ref) => ref.name.endsWith(`/${name}`))];
    if (refs.length) return refs.map((ref) => ref.commit);
  }
  return [state.head.commit];
}
