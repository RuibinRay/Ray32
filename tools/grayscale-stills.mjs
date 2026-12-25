/*
 * The first picture of each film in GRAYSCALE, assets/grayscale/<film>.webp. It stands in for the film until the film has shown
 * something itself: while it is still on its way, and on a phone that saves power until somebody touches the page.
 * Taken by the browser, so that it has exactly the colours the film has there. Needs the dev server.
 *   node tools/grayscale-stills.mjs
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--no-first-run', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage(); await page.goto('http://localhost:4187/assets/grayscale/blue.png');
  for (const film of fs.readdirSync('assets/grayscale').filter((f) => f.endsWith('.mp4'))) {
    const data = await page.evaluate(async (src) => { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = src; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; }); v.currentTime = 0.001; await new Promise((ok) => { v.onseeked = ok; }); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); return c.toDataURL('image/webp', .8); }, film);
    const to = `assets/grayscale/${film.replace('.mp4', '.webp')}`; fs.writeFileSync(to, Buffer.from(data.split(',')[1], 'base64')); console.log(to, (fs.statSync(to).size / 1e3).toFixed(0) + ' KB');
  }
} finally { await browser.close(); }
