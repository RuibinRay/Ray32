/* The site's letters as plain outlines for Blender: node tools/tray-words.mjs writes blender/out/words.json (cap height 1, y up). */
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const root = path.resolve(import.meta.dirname, '..'); const { layout } = await import(pathToFileURL(path.join(root, 'src/glyphs.js')).href);
export function outline(d, n = 14) {
  const tk = d.match(/[a-zA-Z]|-?\d*\.?\d+/g), out = []; let i = 0, x = 0, y = 0, c = ''; const num = () => Number(tk[i++]);
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) c = tk[i++];
    if (c === 'Z' || c === 'z') continue;
    if (c === 'M' || c === 'L') { x = num(); y = num(); out.push([x, y]); if (c === 'M') c = 'L'; } else if (c === 'H') { x = num(); out.push([x, y]); } else if (c === 'V') { y = num(); out.push([x, y]); } else if (c === 'A') {
      let rx = num(), ry = num(); num(); const big = num(), sw = num(), x2 = num(), y2 = num(), hx = (x - x2) / 2, hy = (y - y2) / 2, L = (hx / rx) ** 2 + (hy / ry) ** 2; if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); }
      const q = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * hy * hy - ry * ry * hx * hx) / (rx * rx * hy * hy + ry * ry * hx * hx))) * (big === sw ? -1 : 1), cx = q * rx * hy / ry + (x + x2) / 2, cy = -q * ry * hx / rx + (y + y2) / 2;
      const a0 = Math.atan2((y - cy) / ry, (x - cx) / rx); let da = Math.atan2((y2 - cy) / ry, (x2 - cx) / rx) - a0; if (sw && da < 0) da += 2 * Math.PI; if (!sw && da > 0) da -= 2 * Math.PI;
      const m = Math.max(3, Math.ceil(Math.abs(da) / Math.PI * n)); for (let k = 1; k <= m; k++) out.push([cx + rx * Math.cos(a0 + da * k / m), cy + ry * Math.sin(a0 + da * k / m)]); x = x2; y = y2;
    } else throw new Error('path command ' + c);
  }
  const s = out.filter((p, k) => { const q = out[(k + out.length - 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; }); return s;
}
const words = {}; for (const w of ['TRAY', 'ASTRAY']) { const l = layout(w); words[w] = { width: l.width / 100, letters: l.items.map((it) => outline(it.d).map(([a, b]) => [+((a + it.x) / 100).toFixed(4), +(1 - b / 100).toFixed(4)])) }; }
fs.writeFileSync(path.join(root, 'blender/out/words.json'), JSON.stringify(words)); console.log(Object.entries(words).map(([k, v]) => k + ' ' + v.width.toFixed(2) + ' wide, ' + v.letters.map((l) => l.length).join(' ')).join('\n'));
