// Turns Git's output into plain objects. No I/O here, so every function is easy to test.

// git log -z --format=%H%x00%P%x00%an%x00%at%x00%s
export function parseLog(text) {
  const cells = text.split('\0');
  const commits = [];
  for (let i = 0; i + 4 < cells.length; i += 5) {
    const [id, parents, author, time, subject] = cells.slice(i, i + 5);
    commits.push({
      id: id.trim(),
      parents: parents ? parents.split(' ') : [],
      author,
      time: Number(time),
      subject,
    });
  }
  return commits;
}

// git log -g -z --format=%H%x00%gd%x00%gs
export function parseReflog(text) {
  const cells = text.split('\0');
  const entries = [];
  for (let i = 0; i + 2 < cells.length; i += 3) {
    entries.push({ id: cells[i].trim(), at: cells[i + 1], what: cells[i + 2] });
  }
  return entries;
}

// One ref per line: refname, object, its type, peeled object, its type, symref, upstream
export function parseRefs(text) {
  const refs = { branches: [], remotes: [], tags: [] };
  for (const line of text.split('\n')) {
    const [name, object, type, peeled, peeledType, symref, upstream] = line.split('\0');
    // A tag can also sit on a file or a folder. There is no pad for that.
    if (!object || symref || (peeledType || type) !== 'commit') continue;
    const commit = peeled || object;
    if (name.startsWith('refs/heads/')) {
      refs.branches.push({ name: name.slice(11), commit, upstream: upstream ? upstream.replace('refs/remotes/', '') : null });
    } else if (name.startsWith('refs/remotes/')) {
      refs.remotes.push({ name: name.slice(13), commit });
    } else if (name.startsWith('refs/tags/')) {
      // An annotated tag is an object of its own, you need it to bring the tag back.
      refs.tags.push({ name: name.slice(10), commit, ...(peeled && { object }) });
    }
  }
  return refs;
}

// git status --porcelain=v2 --branch -z
export function parseStatus(text) {
  const head = { commit: null, branch: null };
  const files = [];
  const records = text.split('\0');
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const kind = record[0];
    if (kind === '#') {
      const [, key, value] = record.split(' ');
      if (key === 'branch.oid' && value !== '(initial)') head.commit = value;
      if (key === 'branch.head' && value !== '(detached)') head.branch = value;
    } else if (kind === '1') {
      files.push(change(record.slice(2, 4), after(record, 8)));
    } else if (kind === '2') {
      files.push({ ...change(record.slice(2, 4), after(record, 9)), from: records[++i] });
    } else if (kind === 'u') {
      // Only when both sides wrote something does Git put its marks into the file.
      files.push({ path: after(record, 10), staged: '', unstaged: 'U', marks: /^(UU|AA)$/.test(record.slice(2, 4)) });
    } else if (kind === '?') {
      files.push({ path: record.slice(2), staged: '', unstaged: '?' });
    }
  }
  return { head, files };
}

const change = (xy, path) => ({ path, staged: letter(xy[0]), unstaged: letter(xy[1]) });
const letter = (c) => (c === '.' ? '' : c);

// Paths may contain spaces, so cut after the nth space instead of splitting.
function after(record, spaces) {
  let at = 0;
  for (let n = 0; n < spaces; n++) at = record.indexOf(' ', at) + 1;
  return record.slice(at);
}
