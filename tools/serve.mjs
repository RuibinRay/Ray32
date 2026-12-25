/*
 * Local preview server.
 *   node tools/serve.mjs [port]          http://localhost:4187/   bundles src/ on every request
 *   node tools/serve.mjs [port] --dist   serves the built js/ folder the way GitHub Pages will: packed, and with 404.html
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { TARGET } from './target.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.PORT || 4187);
const DIST = process.argv.includes('--dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.md': 'text/plain; charset=utf-8',
};

async function bundle(rel, res) {
  const entry = path.join(ROOT, 'src', rel);
  try {
    const out = await esbuild.build({
      entryPoints: [entry], bundle: true, format: 'esm', target: TARGET, write: false, sourcemap: 'inline',
      loader: { '.glsl': 'text', '.wgsl': 'text' }, logLevel: 'silent', absWorkingDir: ROOT,
    });
    res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' }).end(out.outputFiles[0].contents);
  } catch (e) {
    const msg = (e.errors || []).map((x) => `${x.location?.file}:${x.location?.line} ${x.text}`).join('\n') || String(e);
    res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' })
      .end(`console.error(${JSON.stringify('BUILD ' + msg)});`);
  }
}

/* a browser that leaves in the middle of a film must not leave the file open behind it */
const send = (req, res, file, part) => { if (req.method === 'HEAD') res.end(); else if (!res.destroyed && !res.closed) pipeline(fs.createReadStream(file, part), res, () => {}); };

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const rel = path.normalize(p).replace(/^([/\\])+/, '');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (!DIST && p.startsWith('/js/')) {
    const src = p.slice(4);
    if (fs.existsSync(path.join(ROOT, 'src', src))) { bundle(src, res); return; }
  }
  fs.stat(file, (err, st) => {
    if ((err || !st.isFile()) && DIST) { res.writeHead(404, { 'content-type': TYPES['.html'] }).end(fs.readFileSync(path.join(ROOT, '404.html'))); return; }
    if (err || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    const head = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store' };
    if (DIST && !range && /text|javascript|json|svg|gltf|octet/.test(type) && /gzip/.test(req.headers['accept-encoding'] || '')) { const b = zlib.gzipSync(fs.readFileSync(file)); res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip', 'content-length': b.length, 'cache-control': 'max-age=600' }).end(b); return; }
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Number(range[2]) : st.size - 1;
      res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
      send(req, res, file, { start, end });
    } else {
      res.writeHead(200, { ...head, 'content-length': st.size });
      send(req, res, file);
    }
  });
}).listen(PORT, () => console.log(`RAY[32] preview: http://localhost:${PORT}/${DIST ? '  (built files)' : ''}`));
