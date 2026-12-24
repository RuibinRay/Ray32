/* Photograph Ray's published sites for the rooms that show them: assets/sites/<name>.webp (1280 x 800). */
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import fs from 'node:fs';
const S = { 'hola-ola': 'WebDesign1', 'rica-beef': 'WebDesign2', racimo: 'WebDesign3', holdfast: 'WebDesign4', kalypt: 'WebDesign5', fragua: 'WebDesign6', longhand: 'WebDeign7', horae: 'WebDesign8' };
fs.mkdirSync('assets/sites', { recursive: true });
const b = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
const only = process.argv.slice(2);
for (const [name, repo] of Object.entries(S)) {
  if (only.length && !only.includes(name)) continue;
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 800 });
  try { const r = await p.goto(`https://ruibinray.github.io/${repo}/`, { waitUntil: 'load', timeout: 30000 }); await new Promise((r) => setTimeout(r, 4500)); const buf = await p.screenshot({ type: 'png' }); await sharp(buf).webp({ quality: 86 }).toFile(`assets/sites/${name}.webp`); console.log(name, r.status(), await p.title()); }
  catch (e) { console.log(name, 'failed', String(e).slice(0, 120)); }
  await p.close();
}
await b.close();
