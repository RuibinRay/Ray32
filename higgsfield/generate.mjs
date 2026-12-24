/**
 * RAY[32]: generate every picture and scroll film on Higgsfield from higgsfield/shots.mjs.
 *
 *   node higgsfield/generate.mjs                    plan only: what would run, what it costs, current balance (free)
 *   node higgsfield/generate.mjs images --go        make the pictures      (also: films, or single ids)
 *   node higgsfield/generate.mjs f-red --go --force re-roll one            (the old file is kept as f-red_v1.png)
 *   node higgsfield/generate.mjs films --draft --go small, cheap drafts    (in higgsfield/renders/drafts, to look at)
 *
 * A film that has a draft is finished from it: the same movement again, in full size. So look at every draft first.
 *
 * Stage 1: portraits and places. Stage 2: masks and radiographs, edited from the portraits. Stage 4: the films,
 * each starting on its still. Needs the Higgsfield CLI, logged in. Every job is recorded in
 * higgsfield/manifest.json (job ids only, never the download links).
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SHOTS } from './shots.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'higgsfield/renders');
const MANIFEST = path.join(ROOT, 'higgsfield/manifest.json');
const CONCURRENCY = Number(process.env.HF_CONCURRENCY || 4);
const DEFAULT_BIN = path.join(process.env.LOCALAPPDATA || '', 'Programs/higgsfield-cli/hf.exe');
const HF = process.env.HF_BIN || (fs.existsSync(DEFAULT_BIN) ? DEFAULT_BIN : 'higgsfield');
/* kling4_0 cannot be priced by the CLI before its stills exist: credits quoted on 2026-11-20 */
const QUOTED = { kling4_0: { '1080p': { 5: 18.75, 10: 37.5 }, '4k': { 5: 45, 10: 90 } } };

/* ── load the shot list ── */
const shots = SHOTS;
const kindOf = (s) => s.kind || 'image';
const GROUPS = { images: 'image', films: 'film' };

/* ── arguments ── */
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(`--${n}`); return i > -1 ? argv[i + 1] : undefined; };
const GO = argv.includes('--go');
const FORCE = argv.includes('--force');
const DRAFT = argv.includes('--draft');
const override = { quality: flag('quality'), resolution: flag('resolution') };
const words = argv.filter((a, i) => !a.startsWith('--') && !/^--(quality|resolution)$/.test(argv[i - 1] || ''));

/* ── helpers ── */
function hf(args) {
  return new Promise((resolve, reject) => {
    const c = spawn(HF, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let o = '', e = '';
    c.stdout.on('data', (d) => (o += d));
    c.stderr.on('data', (d) => (e += d));
    c.on('error', reject);
    c.on('close', (code) => (code === 0 ? resolve(o) : reject(new Error((e || o).trim().slice(0, 500)))));
  });
}
const readManifest = () => (fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : { images: {} });
const writeManifest = (m) => fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 2));
const renderOf = (id) => {
  for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'mp4']) {
    const f = path.join(OUT, `${id}.${ext}`);
    if (fs.existsSync(f)) return f;
  }
  return null;
};
/* refs are written as higgsfield/renders/<id>.png; accept whatever extension the download had */
const resolveRef = (ref) => renderOf(path.basename(ref).replace(/\.[^.]+$/, ''));
/* a picture made here is still at Higgsfield: its job number says the same as an upload, faster and without a second
   copy. If the file on disk was changed since, the file goes up */
const sendRef = (ref) => {
  const id = path.basename(ref).replace(/\.[^.]+$/, ''), file = renderOf(id), m = manifest.images[id];
  return file && m?.status === 'done' && m.job_id && fs.statSync(file).mtimeMs <= Date.parse(m.at) + 2000 ? m.job_id : file;
};
/* the answer to an order can get lost on the way back although the job was made: look for it before paying again */
async function lost(s, since) {
  await new Promise((r) => setTimeout(r, 5000));
  const j = JSON.parse(await hf(['generate', 'list', '--size', '20', '--json'])), list = Array.isArray(j) ? j : j.items || j.jobs || j.results || [];
  const x = list.find((q) => Date.parse(q.created_at) > since - 4000 && (q.params?.prompt || q.prompt) === s.prompt && !Object.values(manifest.images).some((m) => m.job_id === q.id));
  return x?.id || null;
}
const paramsOf = (s) => {
  const p = { ...s.params };
  if (DRAFT) { p.resolution = '480p'; p.draft = true; }
  if (s.model === 'gpt_image_2_6') {
    if (override.quality) p.quality = override.quality;
    if (override.resolution) p.resolution = override.resolution;
  }
  return p;
};
const argsOf = (s, files) => {
  /* finishing a draft: everything but the size is already decided, and it is refused when anything of it is sent again, even the text */
  const d = !DRAFT && kindOf(s) === 'film' && manifest.drafts?.[s.id]?.job_id; if (d) return [s.model, '--draft_job_id', d, '--draft_upscale_model', s.model, '--resolution', s.params.resolution];
  const a = [s.model, '--prompt', s.prompt, '--aspect_ratio', s.aspect];
  for (const [k, v] of Object.entries(paramsOf(s))) a.push(`--${k}`, String(v));
  if (kindOf(s) === 'film') { if (files[0]) a.push('--start-image', files[0]); if (files[1]) a.push('--end-image', files[1]); }
  else for (const r of files) a.push('--image', r);
  return a;
};
const findUrl = (j) => {
  const m = JSON.stringify(j).match(/https?:\/\/[^"\\]+?\.(?:png|jpe?g|webp|mp4)(?:\?[^"\\]*)?/i);
  return m ? m[0] : null;
};

/* ── what to run ── */
const manifest = readManifest();
const unknown = words.filter((w) => w !== 'all' && !GROUPS[w] && !shots.some((s) => s.id === w));
if (unknown.length) { console.error('Unknown ids or groups: ' + unknown.join(', ')); process.exit(1); }
const wanted = !words.length || words.includes('all') ? shots
  : shots.filter((s) => words.includes(s.id) || words.some((w) => GROUPS[w] === kindOf(s)));
const drafted = (id) => { const f = path.join(OUT, 'drafts', id + '.mp4'); return fs.existsSync(f) ? f : null; };
const queue = wanted.filter((s) => (DRAFT ? kindOf(s) === 'film' && (FORCE || !drafted(s.id)) : FORCE || !renderOf(s.id))).sort((a, b) => a.stage - b.stage);

/* ── plan: price every job (free), show the balance ── */
const prices = {};
async function priceOf(s) {
  if (s.model in QUOTED) return QUOTED[s.model][s.params.resolution || '1080p']?.[s.params.duration] ?? null;
  const key = s.model + JSON.stringify(paramsOf(s)) + s.aspect + (manifest.drafts?.[s.id] ? 'd' : '');
  if (!(key in prices)) {
    try { prices[key] = JSON.parse(await hf(['generate', 'cost', ...argsOf(s, []), '--json'])).credits; }
    catch { prices[key] = null; }
  }
  return prices[key];
}
let total = 0;
console.log(`\n  ${queue.length} of ${shots.length} assets to make${FORCE ? ' (forced re-roll)' : ''}\n`);
for (const s of queue) {
  const c = await priceOf(s);
  total += c || 0;
  console.log(`  ${String(s.stage).padEnd(2)} ${s.id.padEnd(15)} ${s.model.padEnd(15)} ${s.aspect.padEnd(5)} ${c == null ? '?' : c.toFixed(2).padStart(6)} cr`);
}
let balance = null;
try { balance = JSON.parse(await hf(['account', 'status', '--json'])).credits; } catch (e) { console.log('\n  Could not read the balance: ' + e.message.split('\n')[0]); }
console.log(`\n  Estimated cost ${total.toFixed(2)} credits · balance ${balance == null ? 'unknown' : balance.toFixed(2)} credits\n`);

if (!GO) {
  console.log('  Plan only. Add --go to generate.\n');
  process.exit(0);
}
if (!queue.length) process.exit(0);
if (balance != null && balance < total * 1.05) {
  console.log(`  Not enough credits for this batch (need about ${(total * 1.05).toFixed(1)} with a 5% margin). Top up, or name fewer shots.\n`);
  process.exit(2);
}

/* ── run ── */
async function runJob(s) {
  const inputs = kindOf(s) === 'film' ? [s.start, s.end].filter(Boolean).map((id) => `higgsfield/renders/${id}.png`) : s.refs || [];
  if (inputs.map(resolveRef).some((r) => !r)) throw new Error('input not made yet: ' + inputs.join(', '));
  const refs = inputs.map(sendRef);
  const started = Date.now();
  /* Submit, save the job id at once, then wait. A dropped connection during a long wait (a film) can then be
     picked up by running the command again, instead of paying for a second job. */
  const book = DRAFT ? (manifest.drafts ||= {}) : manifest.images, prior = book[s.id];
  let jobId = !FORCE && prior?.status === 'running' && prior.job_id ? prior.job_id : null;
  if (jobId) console.log(`  … ${s.id}: resuming job ${jobId}`);
  else {
    let raw = '';
    try { raw = await hf(['generate', 'create', ...argsOf(s, refs), '--json']); }
    catch (e) { const id = /no response|timeout|5\d\d/i.test(e.message) ? await lost(s, started).catch(() => null) : null; if (!id) throw e; raw = JSON.stringify({ id }); console.log(`  … ${s.id}: the answer got lost, the job was there`); }
    let created = null;
    try { created = JSON.parse(raw); } catch {}
    const c0 = Array.isArray(created) ? created[0] : created;
    jobId = c0?.id || c0?.job_id || (raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/) || [])[0];
    if (!jobId) throw new Error('submitted, but no job id in the CLI output: ' + raw.slice(0, 300));
    book[s.id] = { status: 'running', kind: kindOf(s), model: s.model, job_id: jobId, submitted: new Date().toISOString() };
    writeManifest(manifest);
  }
  const timeout = kindOf(s) === 'film' ? '40m' : '15m';
  let first = null;
  for (let attempt = 1; attempt <= 3 && !first; attempt++) {
    try {
      await hf(['generate', 'wait', jobId, '--timeout', timeout, '--quiet']);
      first = JSON.parse(await hf(['generate', 'get', jobId, '--json']));
    } catch (e) {
      if (attempt === 3) throw new Error(`job ${jobId} is saved in manifest.json; run again to resume. Last error: ${String(e.message || e).split('\n')[0]}`);
    }
  }
  if (first.status && first.status !== 'completed') throw new Error(`job ${jobId} ended as ${first.status}`);
  const url = first.result_url || first.results?.[0]?.url || findUrl(first);
  if (!url) throw new Error('no result url for job ' + jobId);
  const ext = (url.match(/\.(png|jpe?g|webp|mp4)(?:\?|$)/i)?.[1] || (kindOf(s) === 'film' ? 'mp4' : 'png')).toLowerCase().replace('jpeg', 'jpg');
  const dir = DRAFT ? path.join(OUT, 'drafts') : OUT; fs.mkdirSync(dir, { recursive: true });
  const old = DRAFT ? drafted(s.id) : renderOf(s.id);
  if (old) {
    let n = 1;
    while (fs.existsSync(path.join(dir, `${s.id}_v${n}${path.extname(old)}`))) n++;
    fs.renameSync(old, path.join(dir, `${s.id}_v${n}${path.extname(old)}`));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed ${res.status}`);
  const file = path.join(dir, `${s.id}.${ext}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return {
    status: 'done', kind: kindOf(s), model: s.model, params: paramsOf(s), aspect: s.aspect, inputs,
    job_id: jobId, file: path.relative(ROOT, file).replaceAll('\\', '/'),
    seconds: Math.round((Date.now() - started) / 1000), at: new Date().toISOString(),
  };
}

async function runStage(list) {
  let i = 0; const book = DRAFT ? (manifest.drafts ||= {}) : manifest.images;
  const worker = async () => {
    while (i < list.length) {
      const s = list[i++];
      try {
        book[s.id] = await runJob(s);
        console.log(`  ✓ ${s.id.padEnd(15)} ${book[s.id].seconds}s`);
      } catch (e) {
        /* a job that was submitted keeps its id (status running), so running the command again resumes it */
        const sub = book[s.id]?.status === 'running' ? book[s.id] : null;
        book[s.id] = { ...(sub || {}), status: sub ? 'running' : 'failed', error: String(e.message || e).slice(0, 300), at: new Date().toISOString() };
        console.log(`  ✗ ${s.id.padEnd(15)} ${e.message.split('\n')[0]}`);
      }
      writeManifest(manifest);
    }
  };
  /* Higgsfield runs fewer videos than images at once */
  const n = list.every((s) => kindOf(s) === 'film') && !process.env.HF_CONCURRENCY ? 2 : CONCURRENCY;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, worker));
}

for (const stage of [1, 2, 3, 4]) {
  const list = queue.filter((s) => s.stage === stage);
  if (!list.length) continue;
  console.log(`  Stage ${stage}: ${list.map((s) => s.id).join(', ')}`);
  await runStage(list);
}

const failed = queue.filter((s) => (DRAFT ? manifest.drafts : manifest.images)?.[s.id]?.status !== 'done');
console.log(`\n  Done: ${queue.length - failed.length} made, ${failed.length} failed${failed.length ? ' (' + failed.map((s) => s.id).join(', ') + '). Run the same command again to retry them.' : '.'}\n`);

if (DRAFT) process.exit(0);

/* hand the new renders to the site */
await new Promise((resolve) => {
  const c = spawn(process.execPath, [path.join(ROOT, 'higgsfield/optimize.mjs')], { stdio: 'inherit' });
  c.on('close', resolve);
});
