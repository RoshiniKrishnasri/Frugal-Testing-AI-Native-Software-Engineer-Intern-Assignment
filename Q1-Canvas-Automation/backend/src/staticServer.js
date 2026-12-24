/**
 * Safe static file server for serving the Q1 HTML5 Canvas frontend
 * from the same origin as the HTTP/WebSocket backend.
 */

import fs from 'node:fs';
import path from 'node:path';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

export function createStaticHandler(frontendDir) {
  const rootDir = path.resolve(frontendDir);

  return function serveStatic(req, res) {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    let pathname;
    try {
      pathname = decodeURIComponent(reqUrl.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request: malformed URL encoding');
      return true;
    }

    if (pathname === '/') {
      pathname = '/index.html';
    }

    const resolvedPath = path.resolve(rootDir, `.${pathname}`);
    if (!resolvedPath.startsWith(rootDir + path.sep) && resolvedPath !== rootDir) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return true;
    }

    if (!fs.existsSync(resolvedPath) || fs.statSync(resolvedPath).isDirectory()) {
      return false;
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-store'
    });
    const stream = fs.createReadStream(resolvedPath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end('Failed to read static asset');
    });
    stream.pipe(res);
    return true;
  };
}
