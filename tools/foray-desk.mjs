/* The two pictures in the room where FORAY begins: the code that steers the flight on the laptop, and seven postcards on the
 * wall, one from every place of the flight. Take them again when either has changed.
 *   node tools/foray-desk.mjs cards screen            takes and saves them (the laptop shows the second postcard too)
 *   node tools/foray-desk.mjs cards --from <folder>   seven pictures that exist already: foray-<S>.jpg */
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import sharp from 'sharp';
const a = process.argv.slice(2), from = a.includes('--from') ? a.splice(a.indexOf('--from'), 2)[1] : null, shots = path.join(os.tmpdir(), 'ray32-shots'), at = [1.0, 1.7, 3.0, 4.0, 5.0, 6.0, 7.05];
const run = (args) => { const r = spawnSync('node', args, { encoding: 'utf8' }); if (r.status) throw new Error((r.stdout + r.stderr).slice(-1500)); return r.stdout; };
/* the seven pictures first: the laptop shows the second one */
if (a.includes('cards') && !from) run(['tools/foray-look.mjs', 'card', ...at.map(String), '--cols', '4', '--cell', '400']);
if (a.includes('screen')) {
  const W = 1024, H = 656, esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), hue = (i, l = 62) => `hsl(${Math.round(4 + i / 31 * 296)} 88% ${l}%)`, font = 'font-family="Consolas, Menlo, monospace"', src = fs.readFileSync('src/rooms/foray/path.js', 'utf8').replace(/\r/g, '').split('\n').filter((l) => l.trim()).slice(0, 31);
  /* words in the colours of the site: comments green, texts yellow, numbers orange, the language itself violet */
  const code = (l) => { const parts = l.slice(0, 62).split(/(\/\*.*|^ \*.*|\/\/.*|'[^']*'|\b\d[\d.e-]*\b|\b(?:const|export|function|return|import|from|for|let|if)\b)/); return parts.map((p) => `<tspan fill="${/^(\/\*| \*|\/\/)/.test(p) ? '#5fae7d' : /^'/.test(p) ? '#e8c65a' : /^\d/.test(p) ? '#f0915a' : /^(const|export|function|return|import|from|for|let|if)$/.test(p) ? '#b58cff' : '#b9c2d6'}">${esc(p)}</tspan>`).join(''); };
  const files = ['foray.js', 'foray/', '  aurora.js', '  cabin.js', '  canyon.js', '  city.js', '  dunes.js', '  flowers.js', '  forest.js', '  kit.js', '  path.js', '  skins.js', '  water.js', '  wood.js'], view = from ? path.join(from, 'foray-1.7.jpg') : path.join(shots, 'foray-card-1.7.jpg');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#0a0c12"/><rect width="${W}" height="34" fill="#12151e"/><rect width="152" y="34" height="${H - 60}" fill="#0e1119"/><rect y="${H - 26}" width="${W}" height="26" fill="#12151e"/>
    <rect x="152" width="116" height="34" fill="#0a0c12"/><rect x="152" width="116" height="2" fill="${hue(9)}"/><g ${font} font-size="14"><text x="16" y="22" fill="#8f9ab0">ray32</text><text x="172" y="22" fill="#e6ebf5">path.js</text><text x="292" y="22" fill="#76819a">dunes.js</text><text x="400" y="22" fill="#76819a">canyon.js</text></g>
    <g ${font} font-size="13.5" xml:space="preserve">${files.map((f, i) => `<text x="16" y="${60 + i * 21}" fill="${/path/.test(f) ? '#ffffff' : '#8b95ab'}">${f}</text>`).join('')}<rect x="0" y="255" width="3" height="20" fill="${hue(9)}"/></g>
    <g ${font} font-size="12.6" xml:space="preserve">${src.map((l, i) => `<text x="188" y="${56 + i * 18.4}" fill="#465068" text-anchor="end">${i + 1}</text><text x="200" y="${56 + i * 18.4}">${code(l)}</text>`).join('')}</g>
    <rect x="634" y="34" width="390" height="${H - 60}" fill="#0e1119"/><g ${font} font-size="13"><text x="650" y="${H - 9}" fill="#8b95ab">localhost:4187</text><text x="16" y="${H - 9}" fill="#5fae7d">S 0.00</text><text x="96" y="${H - 9}" fill="#8b95ab">32 rooms</text></g>
    ${Array.from({ length: 32 }, (_, i) => `<rect x="${650 + (i % 8) * 45.2}" y="${330 + Math.floor(i / 8) * 45.2}" width="40" height="40" rx="3" fill="${hue(i)}"/>`).join('')}<rect x="650" y="522" width="358" height="8" rx="4" fill="#1c2130"/><rect x="650" y="522" width="78" height="8" rx="4" fill="${hue(4)}"/><circle cx="728" cy="526" r="9" fill="#fff"/></svg>`;
  await sharp(Buffer.from(svg)).composite([{ input: await sharp(view).resize(358, 256, { fit: 'cover' }).toBuffer(), left: 650, top: 54 }]).webp({ quality: 84, effort: 6 }).toFile('assets/foray/screen.webp'); console.log('screen', fs.statSync('assets/foray/screen.webp').size);
}
if (a.includes('cards')) {
  const file = (s) => [String(s), s.toFixed(1)].flatMap((n) => from ? [path.join(from, `foray-${n}.jpg`)] : [path.join(shots, `foray-card-${n}.jpg`)]).find((f) => fs.existsSync(f)), W = 292, H = 208;
  /* a print is a little brighter and softer than the view itself */
  const parts = await Promise.all(at.map(async (s, i) => ({ left: i * W, top: 0, input: await sharp(file(s)).resize(W, H, { fit: 'cover' }).modulate({ brightness: 1.18 }).linear(0.93, 12).toBuffer() })));
  await sharp({ create: { width: W * 7, height: H, channels: 3, background: '#222' } }).composite(parts).webp({ quality: 82, effort: 6 }).toFile('assets/foray/cards.webp'); console.log('cards', fs.statSync('assets/foray/cards.webp').size);
}
