import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function sendJson(res, status, data, { head = false, headers = {} } = {}) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    ...BASE_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(head ? undefined : body);
}

function sendText(res, status, message, { head = false, headers = {} } = {}) {
  const body = Buffer.from(message, 'utf8');
  res.writeHead(status, {
    ...BASE_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(head ? undefined : body);
}

function isSameOrigin(req) {
  // Browsers send Sec-Fetch-Site. It stays accurate behind a local preview
  // proxy, where Host may point at the local port instead of the page origin.
  const fetchSite = req.headers['sec-fetch-site'];
  if (typeof fetchSite === 'string' && fetchSite) {
    return fetchSite === 'same-origin' || fetchSite === 'none';
  }

  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const host = req.headers.host;
    const forwarded = String(req.headers['x-forwarded-host'] || '')
      .split(',')[0]
      .trim();
    return originHost === host || (Boolean(forwarded) && originHost === forwarded);
  } catch {
    return false;
  }
}

async function serveStatic(req, res, pathname, distDir) {
  const head = req.method === 'HEAD';
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendText(res, 400, 'Bad request.', { head });
    return;
  }

  const root = path.resolve(distDir);
  const relative = decoded.replace(/^\/+/, '');
  let filePath = path.resolve(root, relative || 'index.html');

  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    sendText(res, 403, 'Forbidden.', { head });
    return;
  }

  let stat = await fs.stat(filePath).catch(() => null);
  if (stat && stat.isDirectory()) {
    filePath = path.join(filePath, 'index.html');
    stat = await fs.stat(filePath).catch(() => null);
  }

  if (!stat || !stat.isFile()) {
    if (path.extname(decoded)) {
      sendText(res, 404, 'Not found.', { head });
      return;
    }
    // Single-page app fallback for routes such as /models.
    filePath = path.join(root, 'index.html');
    stat = await fs.stat(filePath).catch(() => null);
  }

  if (!stat || !stat.isFile()) {
    sendText(res, 503, 'The dashboard has not been built yet. Run "npm run build" and restart Tokscale Workbench.', { head });
    return;
  }

  const data = await fs.readFile(filePath);
  res.writeHead(200, {
    ...BASE_HEADERS,
    'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
    'Content-Length': data.length,
    'Cache-Control': 'no-cache',
  });
  res.end(head ? undefined : data);
}

/**
 * Local HTTP server: serves the built dashboard and a small JSON API.
 * The API never exposes files outside the configured data folder, and
 * only exposes the report payload that the collector built.
 */
export function createWorkbenchServer({ distDir, initialPayload, refresh }) {
  let payload = initialPayload;
  let pendingRefresh = null;

  const runRefresh = () => {
    if (pendingRefresh) return pendingRefresh;
    pendingRefresh = Promise.resolve()
      .then(() => refresh())
      .then((nextPayload) => {
        payload = nextPayload;
        return payload;
      })
      .finally(() => {
        pendingRefresh = null;
      });
    return pendingRefresh;
  };

  const server = http.createServer((req, res) => {
    (async () => {
      const method = req.method || 'GET';
      const head = method === 'HEAD';
      let url;
      try {
        url = new URL(req.url || '/', 'http://localhost');
      } catch {
        sendText(res, 400, 'Bad request.', { head });
        return;
      }

      if (url.pathname === '/api/data') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Use GET for this endpoint.' }, { headers: { Allow: 'GET, HEAD' } });
          return;
        }
        sendJson(res, 200, payload, { head });
        return;
      }

      if (url.pathname === '/api/refresh') {
        if (method !== 'POST') {
          sendJson(res, 405, { error: 'Use POST for this endpoint.' }, { headers: { Allow: 'POST' } });
          return;
        }
        if (!isSameOrigin(req)) {
          sendJson(res, 403, { error: 'Cross-origin refresh requests are not allowed.' });
          return;
        }
        try {
          const next = await runRefresh();
          sendJson(res, 200, next);
        } catch (error) {
          sendJson(res, 500, { error: error instanceof Error ? error.message : 'Could not rescan this PC.' });
        }
        return;
      }

      if (url.pathname === '/api/health') {
        if (method !== 'GET' && method !== 'HEAD') {
          sendJson(res, 405, { error: 'Use GET for this endpoint.' }, { headers: { Allow: 'GET, HEAD' } });
          return;
        }
        sendJson(res, 200, { ok: true, live: true, scanning: Boolean(pendingRefresh) }, { head });
        return;
      }

      if (url.pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Unknown API route.' }, { head });
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        sendText(res, 405, 'Method not allowed.', { head, headers: { Allow: 'GET, HEAD' } });
        return;
      }

      await serveStatic(req, res, url.pathname, distDir);
    })().catch((error) => {
      if (res.headersSent) {
        res.end();
        return;
      }
      const message = error instanceof Error ? error.message : 'Unexpected server error.';
      if ((req.url || '').startsWith('/api/')) {
        sendJson(res, 500, { error: message });
      } else {
        sendText(res, 500, 'Unexpected server error.');
      }
    });
  });

  return server;
}

/**
 * Listen on the requested port. When strictPort is false, try the next
 * few ports so a busy port does not stop the launcher.
 */
export async function listenOnAvailablePort(server, { port, host, strictPort = false, maxTries = 12 }) {
  for (let attempt = 0; attempt < maxTries; attempt += 1) {
    const candidate = port + attempt;
    if (candidate > 65535) break;
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server.off('listening', onListening);
          reject(error);
        };
        const onListening = () => {
          server.off('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(candidate, host);
      });
      const address = server.address();
      return typeof address === 'object' && address ? address.port : candidate;
    } catch (error) {
      if (error && error.code === 'EADDRINUSE' && !strictPort && attempt < maxTries - 1) continue;
      throw error;
    }
  }
  throw new Error(`No free port was found near ${port}.`);
}
