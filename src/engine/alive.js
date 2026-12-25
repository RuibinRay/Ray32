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

/**
 * The graphics were taken away while the page was in the background: load it again as soon as somebody looks. Never twice within
 * half a minute, or it would go on like that for ever: then the event 'gone' says that this page has to do without them.
 * careful: strangers' shaders run here, so what was lost before somebody's eyes is not tried again.
 */
const watched = new WeakSet(); let leaving = false;   // a page can have several canvases, and a phone takes them all at once
export function guard(canvas, careful = false) {
  if (watched.has(canvas)) return; watched.add(canvas);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); const asleep = document.hidden;
    const back = () => { if (document.hidden || leaving) return; leaving = true; document.removeEventListener('visibilitychange', back); let last = Date.now(); try { last = +sessionStorage.getItem('ray.again') || 0; sessionStorage.setItem('ray.again', Date.now()); } catch { /* it cannot be remembered, so it is not tried */ } if ((asleep || !careful) && Date.now() - last > 30000) location.reload(); else dispatchEvent(new Event('gone')); };
    document.addEventListener('visibilitychange', back); setTimeout(back, 400);
  });
}
