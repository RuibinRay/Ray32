/*
 * The money in DEFRAY. Whole cents only, so nothing is ever rounded away.
 * Tested by tools/defray-test.mjs.
 */

/** Share cents by weight. The parts always add up to the whole; `turn` moves the odd cents around so it is not always the same person who pays them. */
export function split(cents, weights, turn = 0) {
  const n = weights.length, sum = weights.reduce((a, b) => a + b, 0);
  if (!n) return [];
  if (sum <= 0) return split(cents, weights.map(() => 1), turn);
  const exact = weights.map((w) => (cents * w) / sum), parts = exact.map(Math.floor);
  let left = cents - parts.reduce((a, b) => a + b, 0);
  const order = [...parts.keys()].filter((i) => weights[i] > 0).sort((a, b) => (exact[b] - parts[b]) - (exact[a] - parts[a]) > 1e-9 ? 1 : (exact[a] - parts[a]) - (exact[b] - parts[b]) > 1e-9 ? -1 : (a - turn + n * 99) % n - (b - turn + n * 99) % n);
  for (let k = 0; left > 0; k++, left--) parts[order[k % order.length]]++;
  return parts;
}

/**
 * dishes: [{ cents, who: { person: weight } }], n people, tip in percent, payers: { person: weight }
 * A dish nobody took is shared by everyone. Tips follow what each person had.
 */
export function bill({ dishes, n, tip = 0, payers = {} }) {
  const food = Array(n).fill(0), shares = [];
  dishes.forEach((d, i) => {
    const w = Array.from({ length: n }, (_, p) => d.who[p] || 0), open = w.every((v) => !v);
    const part = split(d.cents, open ? w.map(() => 1) : w, i);
    part.forEach((c, p) => { food[p] += c; }); shares.push({ part, open });
  });
  const sub = food.reduce((a, b) => a + b, 0), tipCents = Math.round((sub * tip) / 100), total = sub + tipCents;
  const tips = split(tipCents, food), owes = food.map((c, p) => c + tips[p]);
  const pw = Array.from({ length: n }, (_, p) => payers[p] || 0), paid = split(total, pw.some((v) => v) ? pw : pw.map((_, p) => (p ? 0 : 1)));
  const net = paid.map((c, p) => c - owes[p]);          // above zero: is owed money
  return { shares, food, sub, tipCents, tips, total, owes, paid, net };
}

/** Who pays whom, in the fewest payments there can be: find as many groups as possible that settle among themselves. */
export function settle(net) {
  const who = [...net.keys()].filter((i) => net[i] !== 0), n = who.length, full = (1 << n) - 1;
  if (!n) return [];
  const sum = new Array(full + 1).fill(0), best = new Array(full + 1).fill(0), from = new Array(full + 1).fill(-1);
  for (let m = 1; m <= full; m++) {
    const low = 31 - Math.clz32(m & -m); sum[m] = sum[m & (m - 1)] + net[who[low]];
    for (let i = 0; i < n; i++) if (m & (1 << i)) { const v = best[m ^ (1 << i)] + (sum[m] === 0 ? 1 : 0); if (from[m] < 0 || v > best[m]) { best[m] = v; from[m] = i; } }
  }
  const out = []; let m = full, group = [];
  const close = () => {
    const owe = group.filter((p) => net[p] < 0).map((p) => ({ p, c: -net[p] })), get = group.filter((p) => net[p] > 0).map((p) => ({ p, c: net[p] })); group = [];
    while (owe.length && get.length) {
      owe.sort((a, b) => b.c - a.c); get.sort((a, b) => b.c - a.c);
      const c = Math.min(owe[0].c, get[0].c); out.push({ from: owe[0].p, to: get[0].p, cents: c });
      owe[0].c -= c; get[0].c -= c; if (!owe[0].c) owe.shift(); if (!get[0].c) get.shift();
    }
  };
  while (m) { group.push(who[from[m]]); m ^= 1 << from[m]; if (sum[m] === 0) close(); }
  return out;
}

export const money = (c, sign = '$') => `${c < 0 ? '-' : ''}${sign}${Math.floor(Math.abs(c) / 100)}.${String(Math.abs(c) % 100).padStart(2, '0')}`;
