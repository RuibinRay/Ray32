/*
 * One room each, twelve seconds, upright, for phones: trailer/out/shorts/<id>.mp4
 *   node trailer/shorts.mjs film [ids]         one unbroken take of the room, 600 pictures
 *   node trailer/shorts.mjs look [ids] 0,3,11  single pictures -> trailer/out/shorts/<id>-<t>.jpg
 *   node trailer/shorts.mjs draw [ids]         the finished clip with its music
 * The music is the trailer's, without the sounds that belong to single rooms: ten seconds of it and the last chord.
 */
export const FPS = 60, LEN = 12, CARD = 10;
/* say: what stands at the top from the first picture on. from, each, hand, view: how the room is filmed, see trailer/shots.mjs. song: second of the trailer the music starts at.
   down: the picture stands lower, so that it does not reach into the headline. word: when the word leaves, because the room writes it itself */
export const SHORTS = {
  /* a window that is taller than the picture: the ninja stands lower in it, and the line has the wall above the head to itself */
  'x-ray': { say: ['Who is under the mask?'], px: 87, view: [540, 1100, 2], word: 2.5, ink: '#fff', from: 1.0, song: 26, hand: '0:.10,.36 .7:.45,.36 1.4:.62,.44 2.2:.42,.42 3.2:.55,.36 4.2:.40,.46 5:.52,.38 5.05:.52,.38d 7.4:.50,.40d 7.5:.50,.40 8.4:.60,.44 9.4:.44,.40 10.2:.5,.4' },
  raymarch: { say: ['This slime is', 'a web page'], from: 1.6, song: 8 },
  tray: { say: ['A whole town', 'in a box'], from: 0.9, song: 8, down: 110, word: 2.5, hand: false, ink: (t) => (t < 3.42 ? '#101114' : '#fff') },
  astray: { say: ['A world in', 'a snow globe'], from: 0.8, song: 26, word: 2.5, hand: false },
  foray: { say: ['Seven worlds,', 'no cuts'], from: 1.0, song: 26, path: 'rooms/foray.html?film&v=.83', word: 2.5, hand: false, shade: '14,14,22', dim: .54 },
  crayon: { say: ['Draw it and', 'it walks'], from: 6.6, song: 8, before: "if(t>=5.7&&!window.__asked){window.__asked=1;__room.help('star')}", each: "const k=(f-105)/165;if(k>=0&&k%1===0)__room.help(['heart','fish','rocket','cat'][k])" },
  rayleigh: { say: ['This page is', 'full of water'], from: 1.35, song: 8 },
  /* its own order: the eight stages, then the live lamp in five colours, traced sixty-four times over for every picture */
  raytrace: { say: ['One sentence', 'in, a lamp out'], from: 1.2, song: 26, hand: '0:1.2,.62 6.2:1.2,.62 6.85:.80,.50 6.95:.80,.50 7:.80,.50d 9.9:.60,.485d 10.9:.60,.485d', path: 'rooms/raytrace.html?debug', down: 190, word: 1.5, ink: (t) => (t < 6.3 || t > 7.2 ? '#101114' : '#fff'),
    each: "if(!f){const s=document.createElement('style');s.textContent='.rt-words>:not(.rt-say):not(.rt-tag){display:none!important}';document.head.append(s)}"
      + "const K=[[0,0],[.35,0],[1.25,1],[1.6,1],[2.3,2],[2.6,2],[3.3,3],[3.6,3],[4.5,4],[4.9,4],[5.8,5],[6,5],[6.9,6.62],[99,6.62]];let i=0;while(t>K[i+1][0])i++;const k=(t-K[i][0])/(K[i+1][0]-K[i][0]);if(t>.35)__goto(K[i][1]+(K[i+1][1]-K[i][1])*k*k*(3-2*k));"
      + "if(t>6.9&&t<7.5&&window.__look){const q=(t-6.9)/.6;__look.room=.42*q*q*(3-2*q);__changed()}const n=(f-450)/30,C=[[4,4],[3,3],[6,1],[5,2],[0,0]];if(C[n]){__look.shade=C[n][0];__look.base=C[n][1];__changed()}if(t>6.3)return(async()=>{__cap.step(1,1e-6);for(let i=0;i<1800&&window.__rt?.tracer&&!window.__rt.ready;i++){__cap.step(1,1e-6);await new Promise((r)=>setTimeout(r,50))}if(window.__rt?.ready)for(let j=0;j<63;j++)__cap.step(1,1e-6)})()" },
};
if (globalThis.process?.argv?.[1]?.endsWith('shorts.mjs')) {
  const [{ default: fs }, { default: path }, { spawn, spawnSync }, { default: puppeteer }] = await Promise.all([import('node:fs'), import('node:path'), import('node:child_process'), import('puppeteer-core')]);
  const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'trailer/out/shorts'), RAW = path.join(ROOT, 'trailer/out/short'); fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(RAW, { recursive: true });
  const [what = 'draw', ...rest] = process.argv.slice(2), times = rest.find((a) => /^[\d.,]+$/.test(a)), only = rest.filter((a) => a !== times), ids = only.length ? only : Object.keys(SHORTS);
  if (what === 'film') {
    const one = (id) => new Promise((ok) => { const s = SHORTS[id], [w, h, dpr] = s.view || [540, 960, 2], a = ['tools/film.mjs', id, '--path', s.path || `rooms/${id}.html`, '--w', w, '--h', h, '--dpr', dpr, '--fps', FPS, '--secs', CARD + .9, '--from', s.from, '--frames', `trailer/out/short/${id}`]; if (s.each) a.push('--each', s.each); if (s.before) a.push('--before', s.before); if (s.hand) a.push('--hand', s.hand); if (s.until) a.push('--until', s.until);
      const p = spawn(process.execPath, a.map(String), { cwd: ROOT, stdio: 'inherit' }); p.on('close', (c) => { if (c) { console.log(id + ': NOT filmed'); process.exitCode = 1; } ok(); }); });
    for (const id of ids) await one(id);
  } else {
    const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
    const open = async (id) => { const p = await browser.newPage(); p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300))); await p.setViewport({ width: 400, height: 300 }); await p.goto(`http://localhost:4187/trailer/short.html?f=tall&id=${id}`, { waitUntil: 'load' }); await p.waitForFunction('window.film?.DUR === ' + LEN); await p.evaluate(() => film.READY); return p; };
    try {
      if (what === 'look') for (const id of ids) { const p = await open(id); for (const t of (times || '0,3,6,9,10.3,11.6').split(',').map(Number)) fs.writeFileSync(path.join(OUT, `${id}-${t.toFixed(2)}.jpg`), Buffer.from(await p.evaluate((t) => film.shot(t), t), 'base64')); await p.close(); console.log('looked at', id); }
      else {
        const bare = path.join(ROOT, 'trailer/out/bare.wav'); if (!fs.existsSync(bare)) console.log(spawnSync(process.execPath, ['trailer/score.mjs', bare, '--bare'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim());
        const { END } = await import('./timeline.mjs');
        const one = async (id) => {
          const p = await open(id), silent = path.join(OUT, id + '.silent.mp4'), out = path.join(OUT, id + '.mp4'), at = SHORTS[id].song, t0 = Date.now();
          const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-g', '60', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-an', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
          for (let f = 0; f < LEN * FPS; f++) { const buf = Buffer.from(await p.evaluate((t) => film.shot(t), f / FPS), 'base64'); if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); } ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await p.close();
          /* ten seconds that start on a bar, then the chord the trailer ends on. The two are joined on the beat */
          const cut = `[0:a]atrim=${at}:${at + CARD},asetpts=PTS-STARTPTS,afade=t=in:d=0.02[a];[0:a]atrim=${END}:${END + LEN - CARD},asetpts=PTS-STARTPTS,afade=t=out:st=${LEN - CARD - .9}:d=0.9[b];[a][b]concat=n=2:v=0:a=1`, probe = spawnSync('ffmpeg', ['-hide_banner', '-i', bare, '-filter_complex', cut + ',loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, m = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1));
          const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', bare, '-i', silent, '-filter_complex', `${cut},volume=${(-14 - Number(m.input_i)).toFixed(2)}dB,alimiter=limit=0.86:attack=3:release=60:level=disabled[m]`, '-map', '1:v', '-map', '[m]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String(LEN), '-movflags', '+faststart', out], { encoding: 'utf8' }); if (r.stderr) console.log(r.stderr);
          fs.rmSync(silent); console.log(`${id}: ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
        };
        const list = [...ids]; await Promise.all([0, 1].map(async () => { while (list.length) await one(list.shift()); }));
      }
    } finally { await browser.close(); }
  }
}
