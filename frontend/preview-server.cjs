const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.env.PORT || 5173);
const root = __dirname;
const files = new Map([
  ['/', ['preview.html', 'text/html; charset=utf-8']],
  ['/landing', ['landing.html', 'text/html; charset=utf-8']],
  ['/login', ['preview.html', 'text/html; charset=utf-8']],
  ['/register', ['preview.html', 'text/html; charset=utf-8']],
  ['/src/landing.js', ['src/landing.js', 'text/javascript; charset=utf-8']],
  ['/preview.html', ['preview.html', 'text/html; charset=utf-8']],
  ['/workspace-preview', ['preview.html', 'text/html; charset=utf-8']],
  ['/editor-preview', ['editor.html', 'text/html; charset=utf-8']],
  ['/projects', ['projects.html', 'text/html; charset=utf-8']],
  ['/profile', ['profile.html', 'text/html; charset=utf-8']],
  ['/dashboard', ['dashboard.html', 'text/html; charset=utf-8']],
  ['/model-library', ['model-library.html', 'text/html; charset=utf-8']],
  ['/src/model-library.js', ['src/model-library.js', 'text/javascript; charset=utf-8']],
  ['/src/styles.css', ['src/styles.css', 'text/css; charset=utf-8']],
  ['/src/preview.js', ['src/preview.js', 'text/javascript; charset=utf-8']],
  ['/src/editor.js', ['src/editor.js', 'text/javascript; charset=utf-8']],
  ['/src/projects.js', ['src/projects.js', 'text/javascript; charset=utf-8']],
  ['/src/profile.js', ['src/profile.js', 'text/javascript; charset=utf-8']],
  ['/src/dashboard.js', ['src/dashboard.js', 'text/javascript; charset=utf-8']],
]);

function handleRequest(request, response) {
  const pathname = new URL(request.url, `http://${request.headers.host}`).pathname;
  if (pathname.startsWith('/api/')) {
    const proxy = http.request({
      hostname: '127.0.0.1',
      port: 8080,
      path: pathname + (new URL(request.url, 'http://localhost').search || ''),
      method: request.method,
      headers: { ...request.headers, host: '127.0.0.1:8080' },
    }, (upstream) => {
      response.writeHead(upstream.statusCode || 502, {
        ...upstream.headers,
        'access-control-allow-origin': '*',
      });
      upstream.pipe(response);
    });
    proxy.on('error', () => {
      response.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify({ message: 'Cannot reach the Spring Boot API on port 8080.' }));
    });
    request.pipe(proxy);
    return;
  }
  const entry = files.get(pathname);
  if (!entry || request.method !== 'GET') {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }

  const [relativePath, contentType] = entry;
  response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
  fs.createReadStream(path.join(root, relativePath)).pipe(response);
}

http.createServer(handleRequest).listen(port, '0.0.0.0', () => {
  console.log(`VIRTUCRAFT preview ready at http://localhost:${port}`);
});
