/*
 * "This is a web page.": the second film, 26 seconds, 16:9 and 9:16. The real address of every room stands on screen and changes with the cut;
 * then its last part is deleted, and the picture pulls back from one room to all thirty-two.
 *   node trailer/address.mjs film [wide|tall] [ids]   new takes of the rooms -> trailer/out/address/<form>/<id>/
 *   node trailer/address.mjs wall                     the 32 preview films as one picture -> trailer/out/address/wall-<form>/
 *   node trailer/address.mjs look <form> 0,3,18       single pictures -> trailer/out/address/<form>-<t>.jpg
 *   node trailer/address.mjs draw <form>              the finished film -> trailer/out/address-<form>.mp4 (music: node trailer/address-score.mjs)
 */
export const FPS = 60, DUR = 26, BEAT = .5, BAR = 2, HUSH = 16, DROP = 18, CREDIT = 21.5, PRESS = 24.5;
/* at: second of the cut. own: filmed for this film. skip: first picture taken from the trailer's clip */
export const CUTS = [
  { id: 'x-ray', at: 0, own: 1, say: ['This is a', 'web page.'] }, { id: 'foray', at: 3, own: 1, say: ['So is this.'] },
  { id: 'raymarch', at: 6, own: 1, say: ['And this.'] }, { id: 'rayleigh', at: 8, own: 1, say: ['And this.'] }, { id: 'astray', at: 10, own: 1, say: ['And this.'] },
  { id: 'tray', at: 12, skip: 60, say: ['And this.'] }, { id: 'raygun', at: 13, skip: 0, say: ['And this.'] },
  { id: 'spray', at: 14, skip: 2, say: ['And this.'] }, { id: 'portray', at: 14.5, skip: 2, say: ['And this.'] },
  { id: 'electric-ray', at: 15, skip: 4, say: ['And this.'] }, { id: 'cosmic-ray', at: 15.25, skip: 10, say: ['And this.'] }, { id: 'stingray', at: 15.5, skip: 2, say: ['And this.'] }, { id: 'crayon', at: 15.75, skip: 100, say: ['And this.'] },
  { id: 'cathode-ray', at: HUSH, own: 1, say: ['All of them', 'are one website.'] },
].map((c, i, a) => ({ ...c, end: a[i + 1]?.at ?? DUR }));
/* the last part of the address goes letter by letter */
export const PATH = '/rooms/cathode-ray', WIPE = 16.55, KEY = .06;
export const GRID = { wide: { cols: 8, rows: 4, x: 0, y: 176, w: 1920 }, tall: { cols: 4, rows: 8, x: 60, y: 272, w: 960 } };
const CAT = "if(!window.__g&&window.__xray){window.__g=1;__xray.go(3)}";
const TAKES = {
  'x-ray': { from: 2.2, before: CAT, hand: '0:.10,.30 .55:.20,.30 1.05:.47,.36 1.6:.56,.46 2.1:.44,.50 2.6:.52,.40 3.2:.5,.46', tall: { hand: '0:.04,.30 .55:.12,.32 1.05:.45,.36 1.6:.64,.44 2.1:.36,.48 2.6:.54,.40 3.2:.5,.44' } },
  foray: { from: 1, page: 'rooms/foray.html?v=2.6' }, /* from the desk to the northern lights */
  raymarch: { from: 3, hand: '0:.5,.62 .15:.5,.56d .95:.63,.22d 1.0:.63,.22 1.5:.56,.40 2.2:.5,.5', tall: { hand: '0:.5,.62 .15:.5,.50d .95:.66,.27d 1.0:.66,.27 1.5:.56,.40 2.2:.5,.5' } },
  rayleigh: { from: 2.6, hand: '0:.80,.62 .1:.80,.62d .6:.45,.72d 1.1:.22,.58d 1.6:.55,.70d 2.2:.78,.60d' },
  astray: { from: 2.9 },
  'cathode-ray': { from: 1, view: [1536, 960, 2], secs: 10.1, only: 'wide' },
};
if (globalThis.process?.argv?.[1]?.endsWith('address.mjs')) {
  const [{ default: fs }, { default: path }, { spawn, spawnSync }] = await Promise.all([import('node:fs'), import('node:path'), import('node:child_process')]);
  const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'trailer/out/address'); fs.mkdirSync(OUT, { recursive: true });
  const [what, form = 'wide', ...rest] = process.argv.slice(2);
  if (what === 'film') {
    const one = (id) => new Promise((ok) => { const q = TAKES[id], s = { ...q, ...(form === 'tall' ? q.tall : {}) }, c = CUTS.find((k) => k.id === id), [w, h, d] = s.view || (form === 'tall' ? [540, 960, 2] : [1280, 720, 1.5]);
      const a = ['tools/film.mjs', id, '--path', s.page || `rooms/${id}.html`, '--w', w, '--h', h, '--dpr', d, '--fps', FPS, '--secs', s.secs || c.end - c.at + .1, '--from', s.from, '--frames', path.join(OUT, form, id)]; if (s.hand) a.push('--hand', s.hand); if (s.before) a.push('--before', s.before); if (s.each) a.push('--each', s.each);
      spawn(process.execPath, a.map(String), { cwd: ROOT, stdio: 'inherit' }).on('close', (k) => { if (k) process.exitCode = 1; ok(); }); });
    for (const id of rest.length ? rest : Object.keys(TAKES).filter((k) => !TAKES[k].only || TAKES[k].only === form)) await one(id);
  } else if (what === 'wall') {
    const { ROOMS } = await import('../src/data.js'), files = ROOMS.map((r) => path.join(ROOT, 'assets/previews', r.id + '.mp4')), tw = 384, th = 240;
    for (const [name, { cols }] of Object.entries(GRID)) { const dir = path.join(OUT, 'wall-' + name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const f = files.map((_, i) => `[${i}:v]scale=${tw}:${th}:out_range=tv,format=yuv420p,setsar=1[v${i}]`).join(';') + ';' + files.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=32:layout=${files.map((_, i) => `${(i % cols) * tw}_${Math.floor(i / cols) * th}`).join('|')}[o]`;
      const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((p) => ['-stream_loop', '-1', '-i', p]), '-filter_complex', f, '-map', '[o]', '-r', '30', '-frames:v', '246', '-q:v', '3', path.join(dir, '%05d.jpg')], { encoding: 'utf8' }); console.log('wall', name, fs.readdirSync(dir).length, r.stderr.slice(0, 300)); }
  } else {
    const { default: puppeteer } = await import('puppeteer-core');
    const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
    const open = async () => { const p = await browser.newPage(); p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300))); await p.setViewport({ width: 400, height: 300 }); await p.goto(`http://localhost:4187/trailer/address.html?f=${form}`, { waitUntil: 'load' }); await p.waitForFunction('window.film?.DUR'); await p.evaluate(() => film.READY); return p; };
    try {
      if (what === 'look') { const p = await open(); for (const t of rest[0].split(',').map(Number)) fs.writeFileSync(path.join(OUT, `${form}-${t.toFixed(2)}.jpg`), Buffer.from(await p.evaluate((t) => film.shot(t), t), 'base64')); }
      else {
        /* three pages draw a third each; the parts are joined without encoding again */
        const n = DUR * FPS, parts = 3, step = Math.ceil(n / parts / FPS) * FPS, t0 = Date.now();
        await Promise.all(Array.from({ length: parts }, async (_, k) => { const p = await open(), ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-g', '60', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', path.join(OUT, `${form}-part${k}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
          for (let f = k * step; f < Math.min(n, (k + 1) * step); f++) { const b = Buffer.from(await p.evaluate((t) => film.shot(t), f / FPS), 'base64'); if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r)); } ff.stdin.end(); await new Promise((r) => ff.on('close', r)); }));
        const list = path.join(OUT, form + '.txt'), out = path.join(ROOT, `trailer/out/address-${form}.mp4`); fs.writeFileSync(list, Array.from({ length: parts }, (_, k) => `file '${form}-part${k}.mp4'`).join('\n'));
        const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', path.join(OUT, 'score.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-t', String(DUR), '-movflags', '+faststart', out], { encoding: 'utf8' }); console.log(form, r.stderr || 'done', ((Date.now() - t0) / 1000).toFixed(0) + ' s', (fs.statSync(out).size / 1048576).toFixed(1) + ' MB');
      }
    } finally { await browser.close(); }
  }
}
