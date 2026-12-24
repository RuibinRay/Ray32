/*
 * The trailer ends on a button that is only drawn. As soon as it is on screen a real link lies exactly over it,
 * for the pointer, for the keyboard and for a screen reader. Where it is comes from the film: trailer/web.mjs writes src/film.js.
 */
import { GO } from '../film.js';
export function goIn(video, box, tall, href) {
  const at = GO[tall ? 'tall' : 'wide'], a = document.createElement('a'), pc = (v) => (v * 100).toFixed(3) + '%';
  a.href = href; a.className = 'go-in'; a.textContent = 'Go in'; a.hidden = true; Object.assign(a.style, { left: pc(at.x), top: pc(at.y), width: pc(at.w), height: pc(at.h) });
  const see = () => { a.hidden = video.currentTime < at.from; }; for (const e of ['timeupdate', 'seeked', 'ended']) video.addEventListener(e, see); box.append(a); return a;
}
