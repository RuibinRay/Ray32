/*
 * Random dinners played on the real screen, read back from what the screen says. It runs inside the page:
 *   node tools/shot.mjs rooms/defray.html --do "wait 1; eval import('/tools/defray-screen-test.mjs').then(m => m.run())"
 */
export async function run(rounds = 220) {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)), pick = (a) => a[Math.floor(Math.random() * a.length)], $$ = (s) => [...document.querySelectorAll(s)];
  const cents = (t) => Math.round(parseFloat(t.replace('$', '')) * 100), sum = (a) => a.reduce((x, y) => x + y, 0), R = window.__room, bad = [];
  const face = () => $$('.faces > button.face[aria-pressed]'), key = (n, k) => n.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  let most = 0; R.seek(2);
  for (let k = 0; k < rounds; k++) {
    R.goTo(0); const f = pick(face()); f.click(); for (let i = 0; i < 1 + Math.random() * 3; i++) pick($$('.dish .open')).click(); f.click();
    if (Math.random() < 0.15 && $$('.dish').length < 14) { document.querySelector('.add').click(); await nap(60); for (let i = 0; i < 4; i++) pick($$('.keys button')).click(); document.querySelector('.done').click(); await nap(420); }
    R.goTo(1); if (Math.random() < 0.3) key(document.querySelector('.tip'), pick(['ArrowLeft', 'ArrowRight'])); if (Math.random() < 0.6) pick(face()).click();
    const cut = pick($$('.paybox .cut').filter((n) => !n.hidden)); if (cut) for (let i = 0; i < 5; i++) key(cut, pick(['ArrowLeft', 'ArrowRight']));
    R.goTo(2);
    const S = R.sum(), owes = $$('.am').map((n) => cents(n.dataset.t)), total = cents(document.querySelector('.gn').dataset.t), F = R.flows(), net = S.paid.map((c, p) => c - S.owes[p]);
    F.forEach((q) => { net[q.from] += q.cents; net[q.to] -= q.cents; }); most = Math.max(most, F.length);
    const listed = sum($$('.dish .price').map((n) => cents(n.dataset.t))), [food, tip] = $$('.foot .r').map((n) => cents(n.dataset.t));
    if (sum(owes) !== total || net.some((v) => v) || listed !== food || food + tip !== total || sum(S.paid) !== total || F.some((q) => q.cents <= 0) || F.length > 4) bad.push({ k, owes, total, net, listed, food, tip });
    if (k % 20 === 0) await nap(30);
  }
  return `${rounds} rounds on the real screen, ${bad.length} that did not add up, at most ${most} payments, ${$$('.dish').length} dishes at the end` + (bad.length ? ' ' + JSON.stringify(bad.slice(0, 2)) : '');
}
