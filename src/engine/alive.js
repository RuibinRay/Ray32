/*
 * Everything moves by itself, on a Mac, on Windows, on an iPhone and on Android. The system's own setting is not asked;
 * the button "Reduce motion" on every page is, and it is remembered.
 * Two things a phone does would leave a page standing still, and both are put right here:
 * it refuses to start a silent film (Low Power Mode, data saver), and it takes films and graphics away from a page in the background.
 */
const wanted = new Set();
const again = () => { for (const v of wanted) if (v.paused && (v.currentSrc || v.src)) v.play().catch(() => {}); };
/** Keep this silent film running: now if the phone allows it, otherwise from the first touch on. */
export function play(v) { v.muted = true; v.playsInline = true; wanted.add(v); return v.play().catch(() => {}); }
export function rest(v) { wanted.delete(v); v.pause(); }
for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, again, { passive: true, capture: true });
addEventListener('pageshow', again); document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });

/** The graphics were taken away while the page was in the background: load it again as soon as somebody looks. Never twice within half a minute. */
export function guard(canvas) {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); const back = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', back); let last = 0; try { last = +sessionStorage.getItem('ray.again') || 0; sessionStorage.setItem('ray.again', Date.now()); } catch { return; } if (Date.now() - last > 30000) location.reload(); };
    document.addEventListener('visibilitychange', back); setTimeout(back, 400);
  });
}
