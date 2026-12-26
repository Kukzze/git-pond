// Small helpers for sentences and commands.

export const short = (id) => id.slice(0, 7);
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// "it sinks" or "they sink", depending on how many there are.
export const pick = (list, one, many) => (list.length === 1 ? one : many);

// "tea.txt", "tea.txt and milk.txt" or "tea.txt and 4 more"
export function names(files) {
  const [first, second] = files.map((file) => file.path.replace(/\/$/, '').split('/').at(-1));
  if (files.length < 3) return files.length === 1 ? first : `${first} and ${second}`;
  return `${first} and ${files.length - 1} more`;
}

export function title(state, id) {
  const subject = state.commits.find((commit) => commit.id === id)?.subject;
  if (!subject) return short(id);
  return `“${subject.length > 44 ? `${subject.slice(0, 42).trimEnd()}...` : subject}”`;
}

// A command with a name from the repo in it. Anyone can push a branch called
// $(rm -rf ~), so names go in quotes. Some characters work even there, and then
// there is no command at all.
export function command(start, name, end = '') {
  if (/[$`"\\!%“”„\p{Cc}]/u.test(name)) return null;
  const safe = name.replace(/^-/, './-');
  return `${start} ${/^[\w./@+-]+$/.test(safe) ? safe : `"${safe}"`}${end}`;
}

export function hint(label, run) {
  return run ? { label, run } : undefined;
}

// "rescue", or "rescue-2" when that one is taken.
export function freeName(state, wish) {
  const used = new Set(state.branches.map((branch) => branch.name));
  let name = wish;
  for (let n = 2; used.has(name); n++) name = `${wish}-${n}`;
  return name;
}

// What is new, gone or somewhere else between two lists of branches, remotes or tags.
export function changes(before, now) {
  const was = new Map(before.map((ref) => [ref.name, ref]));
  const is = new Map(now.map((ref) => [ref.name, ref]));
  return {
    gone: before.filter((ref) => !is.has(ref.name)),
    fresh: now.filter((ref) => !was.has(ref.name)),
    moved: now.filter((ref) => was.has(ref.name) && was.get(ref.name).commit !== ref.commit),
  };
}

// Commits you can reach from `to` but not from `from`.
export function between(state, from, to) {
  const byId = new Map(state.commits.map((commit) => [commit.id, commit]));
  const reach = (start) => {
    const seen = new Set();
    const next = [start];
    while (next.length) {
      const id = next.pop();
      if (seen.has(id) || !byId.has(id)) continue;
      seen.add(id);
      next.push(...byId.get(id).parents);
    }
    return seen;
  };
  const known = reach(from);
  return [...reach(to)].filter((id) => !known.has(id));
}
