/* Checks the sums in DEFRAY: node tools/defray-test.mjs */
import { split, bill, settle } from '../src/rooms/defray/sums.js';
const ok = (c, m) => { if (!c) { console.error('FAILED', m); process.exit(1); } };
const add = (a) => a.reduce((x, y) => x + y, 0);
const R = (n) => Math.floor(Math.random() * n);

/* a second, independent way to find the fewest payments: try everything */
function fewest(net) {
  const d = net.filter((v) => v); let best = Infinity;
  (function go(i, count) {
    while (i < d.length && !d[i]) i++;
    if (i === d.length) { best = Math.min(best, count); return; }
    if (count >= best) return;
    const seen = new Set();
    for (let j = i + 1; j < d.length; j++) if (d[i] * d[j] < 0 && !seen.has(d[j])) { seen.add(d[j]); d[j] += d[i]; go(i + 1, count + 1); d[j] -= d[i]; }
  })(0, 0);
  return best;
}

ok(JSON.stringify(split(100, [1, 1, 1])) === '[34,33,33]', 'a dollar between three');
ok(JSON.stringify(split(100, [1, 1, 1], 1)) === '[33,34,33]', 'the odd cent moves on');
ok(add(split(0, [1, 2])) === 0, 'nothing');
let max = 0, total = 0; const T = 60000;
for (let k = 0; k < T; k++) {
  const n = 2 + R(5), round = k % 3 === 0;
  const dishes = Array.from({ length: 1 + R(9) }, () => ({ cents: round ? R(12) * 500 : R(9000), who: Object.fromEntries(Array.from({ length: n }, (_, p) => [p, R(3) ? 0 : 1 + (R(2) ? 0 : R(20) / 20)]).filter(([, w]) => w)) }));
  const payers = Object.fromEntries(Array.from({ length: n }, (_, p) => [p, R(3) ? 0 : 1 + R(5)]).filter(([, w]) => w));
  const b = bill({ dishes, n, tip: R(31), payers });
  ok(add(b.owes) === b.total, 'shares add up to the total'); ok(add(b.paid) === b.total, 'payments add up to the total'); ok(add(b.net) === 0, 'nets cancel');
  ok(b.sub === add(dishes.map((d) => d.cents)), 'food adds up'); b.shares.forEach((s, i) => ok(add(s.part) === dishes[i].cents, 'every dish adds up'));
  ok([...b.owes, ...b.paid].every((c) => Number.isInteger(c) && c >= 0), 'whole cents, never negative');
  const net = round && k % 2 ? (() => { const v = Array.from({ length: n - 1 }, () => (R(7) - 3) * 1000); return [...v, -add(v)]; })() : b.net;
  const s = settle(net), left = [...net]; s.forEach((t) => { ok(t.cents > 0 && t.from !== t.to, 'real payment'); left[t.from] += t.cents; left[t.to] -= t.cents; });
  ok(left.every((v) => v === 0), 'everyone ends at zero'); ok(s.length === fewest(net), `fewest payments: ${s.length} for ${net}`);
  max = Math.max(max, s.length); total += s.length;
}
console.log(`${T} dinners split. Every one adds up to the cent and settles in the fewest payments (at most ${max}, ${(total / T).toFixed(2)} on average).`);
