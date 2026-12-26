import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { watchRepo } from './watch.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

// Serves the pond on 127.0.0.1 only. With a repo it also streams every new state
// of it on /events. Without one the page plays the recorded stories.
export async function startServer({ port = 4040, repo = null, limit } = {}) {
  const pages = new Set();
  let stop = null;
  let last = null;

  const send = (page, event, data) => page.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const tell = (event, data) => {
    last = { event, data };
    for (const page of pages) send(page, event, data);
  };

  function stream(req, res) {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    if (req.method === 'HEAD') return res.end();
    res.write('retry: 1000\n\n');
    pages.add(res);
    if (last) send(res, last.event, last.data);
    // Nobody looking means nothing to read.
    stop ??= watchRepo(repo, {
      limit,
      onState: (state) => tell('state', state),
      onError: (error) => tell('trouble', { message: error.message }),
    });
    req.on('close', () => {
      pages.delete(res);
      if (pages.size) return;
      stop?.();
      stop = null;
      last = null;
    });
  }

  async function handle(req, res) {
    if (!isLocal(req.headers.host)) return plain(res, 403, 'git-pond only answers to localhost.');
    if (req.method !== 'GET' && req.method !== 'HEAD') return plain(res, 405, 'Only GET works here.');
    const [pathname] = req.url.split('?');
    if (pathname === '/events') return repo ? stream(req, res) : plain(res, 404, 'No repo here.');
    return file(res, pathname === '/' ? '/index.html' : pathname, repo);
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(() => plain(res, 500, 'Something went wrong.'));
  });
  await listen(server, port);
  return {
    // Not localhost: that can also mean ::1, where someone else may be listening.
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      stop?.();
      server.closeAllConnections();
      return new Promise((done) => server.close(done));
    },
  };
}

// Other websites can point a hostname at 127.0.0.1. Checking the Host header
// keeps them from reading the repo.
export function isLocal(host = '') {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
}

async function file(res, pathname, repo) {
  let path;
  try {
    path = normalize(join(PUBLIC, decodeURIComponent(pathname)));
  } catch {
    return plain(res, 400, 'Bad address.');
  }
  if (!path.startsWith(PUBLIC + sep)) return plain(res, 404, 'Not found.');
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) return plain(res, 404, 'Not found.');
  const headers = { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-cache' };
  if (repo && pathname === '/index.html') {
    const page = (await readFile(path, 'utf8')).replace('<html ', '<html data-live ');
    res.writeHead(200, headers);
    return res.end(page);
  }
  res.writeHead(200, { ...headers, 'content-length': info.size });
  await pipeline(createReadStream(path), res).catch(() => res.destroy());
}

function plain(res, status, text) {
  if (res.headersSent) return res.end();
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(text);
}

// Takes the next free port when the one asked for is busy.
async function listen(server, port, tries = 20) {
  for (let i = 0; ; i++) {
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port === 0 ? 0 : port + i, '127.0.0.1', () => {
          server.off('error', reject);
          resolve();
        });
      });
      return;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' || i >= tries || port + i >= 65535) throw error;
    }
  }
}
