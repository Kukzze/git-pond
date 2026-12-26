// Words on the water. They are drawn in screen pixels, so they stay readable
// when you zoom out.

const HAND = '"Klee One", "Segoe Print", system-ui, sans-serif';
const CODE = '"M PLUS 1 Code", ui-monospace, monospace';
const PAPER = '#f5ead2';
const INK = '#17222d';
const RED = '#c5341d';
const FOAM = '#f3f1e1';
const DEEP = 'rgba(6, 27, 41, 0.72)';

const cache = new Map();

export function forgetWidths() {
  cache.clear();
}

// Splits text into at most `rows` lines. What does not fit ends in three dots,
// because the one-letter ellipsis of Klee One floats in the middle of the line.
function lines(ctx, text, width, rows) {
  const key = `${ctx.font}|${Math.round(width)}|${rows}|${text}`;
  if (cache.has(key)) return cache.get(key);
  if (cache.size > 3000) cache.clear();
  const fits = (words) => ctx.measureText(words).width <= width;
  const cut = (words) => {
    let end = words.length;
    while (end > 1 && !fits(`${words.slice(0, end).trimEnd()}...`)) end--;
    return `${words.slice(0, end).trimEnd()}...`;
  };
  const done = [];
  let line = '';
  const words = text.split(/\s+/).filter(Boolean);
  for (const [i, word] of words.entries()) {
    const longer = line ? `${line} ${word}` : word;
    if (fits(longer)) {
      line = longer;
      continue;
    }
    if (done.length === rows - 1) {
      line = cut(line ? `${line} ${words.slice(i).join(' ')}` : word);
      break;
    }
    if (line) done.push(line);
    line = fits(word) ? word : cut(word);
  }
  if (line) done.push(line);
  cache.set(key, done);
  return done;
}

function written(ctx, text, x, y, color, edge) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = DEEP;
  ctx.lineWidth = edge;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// The message of a commit. It grows upward from y.
export function drawMessage(ctx, { text, id, x, y, width, rows: most, size, alpha }) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `450 ${Math.max(10, size * 0.76)}px ${CODE}`;
  if (id) written(ctx, id, x, y, '#bcd8cf', 3);
  ctx.font = `600 ${size}px ${HAND}`;
  const rows = lines(ctx, text, width, most);
  rows.forEach((row, i) => written(ctx, row, x, y - (id ? size * 1.05 : 0) - (rows.length - 1 - i) * size * 1.2, FOAM, 3.5));
  ctx.restore();
}

// Small words next to things: file names, "3 more".
export function drawNote(ctx, { text, x, y, width = 150, size, alpha = 1, align = 'center' }) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = `450 ${size}px ${CODE}`;
  lines(ctx, text, width, 2).forEach((row, i) => written(ctx, row, x, y + i * size * 1.25, '#dbe9dd', 3));
  ctx.restore();
}

// A name on a paper slip. The branch you are on is stamped in red, what lives
// on the remote is see-through.
export function drawSlip(ctx, { text, x, y, size, alpha = 1, kind = 'plain', width = 150 }) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${size}px ${CODE}`;
  const [row] = lines(ctx, text, width - size * 1.4, 1);
  const wide = ctx.measureText(row).width + size * 1.4;
  const tall = size * 1.55;
  const cut = size * 0.32;
  const [left, top, right, bottom] = [x - wide / 2, y - tall / 2, x + wide / 2, y + tall / 2];
  ctx.beginPath();
  ctx.moveTo(left + cut, top);
  ctx.lineTo(right - cut, top);
  ctx.lineTo(right, top + cut);
  ctx.lineTo(right, bottom - cut);
  ctx.lineTo(right - cut, bottom);
  ctx.lineTo(left + cut, bottom);
  ctx.lineTo(left, bottom - cut);
  ctx.lineTo(left, top + cut);
  ctx.closePath();
  if (kind !== 'ghost') {
    ctx.save();
    ctx.translate(1.5, 2.5);
    ctx.fillStyle = 'rgba(4, 20, 31, 0.4)';
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = { plain: PAPER, here: RED, ghost: 'rgba(12, 42, 58, 0.62)' }[kind];
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = { plain: INK, here: '#5e130a', ghost: 'rgba(226, 240, 236, 0.7)' }[kind];
  if (kind === 'ghost') ctx.setLineDash([3, 2.5]);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = { plain: INK, here: '#fff4e2', ghost: '#e4f0ea' }[kind];
  ctx.fillText(row, x, y + size * 0.04);
  ctx.restore();
}
