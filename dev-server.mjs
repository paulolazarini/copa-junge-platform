import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.mjs': 'text/javascript; charset=UTF-8',
  '.cjs': 'text/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

// Use the production routes so local validation catches routing changes.
const {rewrites} = JSON.parse(fs.readFileSync(path.join(__dirname, 'vercel.json'), 'utf8'));
const REWRITES = rewrites.map(({source, destination}) => ({
  match: new RegExp(`^${source.replace(':id', '[^/]+')}$`), dest: destination
}));

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost:3000'}`);
  let pathname = decodeURIComponent(urlObj.pathname);

  let filePath = path.join(__dirname, pathname);

  // If a static file exists directly (e.g. /fantasy/config.json), serve it without rewriting
  if (!(fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory())) {
    // Apply rewrites
    for (const r of REWRITES) {
      if (r.match.test(pathname)) {
        pathname = r.dest;
        filePath = path.join(__dirname, pathname);
        break;
      }
    }
  }


  // If path is a directory or points to /
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  } else if (!fs.existsSync(filePath) && !path.extname(filePath)) {
    if (fs.existsSync(filePath + '.html')) {
      filePath = filePath + '.html';
    }
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end(`404 Not Found: ${pathname}`);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-cache'
  });

  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Local dev server running at http://localhost:${PORT}/`);
  console.log(`- Scout:   http://localhost:${PORT}/scout`);
  console.log(`- Player:  http://localhost:${PORT}/player`);
  console.log(`- Admin:   http://localhost:${PORT}/admin`);
  console.log(`- Wrapped: http://localhost:${PORT}/wrapped`);
});
