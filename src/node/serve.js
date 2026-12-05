// A tiny static file server for the bundled demo app, bound to 127.0.0.1. Single-page fallback for
// extensionless paths; refuses anything that resolves outside the root (including encoded ../). Node-only.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, resolve, sep, extname } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.ico': 'image/x-icon' };

/**
 * Resolve a request path inside root, or null if it escapes or is malformed.
 * @param {string} root
 * @param {string} urlPath
 */
export function safePath(root, urlPath) {
  let p;
  try {
    p = decodeURIComponent(String(urlPath).split(/[?#]/)[0]);
  } catch {
    return null;
  }
  if (p.includes('\0') || p.includes('\\')) return null;
  const base = resolve(root);
  const full = resolve(base, `.${normalize(`/${p}`)}`);
  if (full !== base && !full.startsWith(base + sep)) return null;
  if (p.split('/').some((seg) => seg === '..')) return null;
  return full;
}

/**
 * Start the server.
 * @param {string} root directory to serve
 * @param {number} port 0 picks a free port
 * @returns {Promise<{url: string, close: () => Promise<void>, port: number}>}
 */
export function serve(root, port = 4178) {
  const server = createServer(async (req, res) => {
    const headers = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, headers).end('Method not allowed');
      return;
    }
    const full = safePath(root, req.url ?? '/');
    if (!full) {
      res.writeHead(400, headers).end('Bad path');
      return;
    }
    let file = full;
    try {
      const st = await stat(file);
      if (st.isDirectory()) file = join(file, 'index.html');
    } catch {
      file = extname(full) ? full : join(resolve(root), 'index.html');
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { ...headers, 'content-type': TYPES[/** @type {keyof typeof TYPES} */ (extname(file))] ?? 'application/octet-stream' });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404, headers).end('Not found');
    }
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => {
      const addr = /** @type {import('node:net').AddressInfo} */ (server.address());
      ok({ url: `http://127.0.0.1:${addr.port}`, port: addr.port, close: () => new Promise((r) => server.close(() => r(undefined))) });
    });
  });
}
