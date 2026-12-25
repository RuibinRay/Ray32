/*
 * Two things an iPhone learned late: rounded boxes on a canvas (iOS 16) and unpacking what was packed (iOS 16.4).
 * Every newer browser uses its own and never fetches the unpacker; test it with node tools/limits.mjs old.
 */

/** Unpacks a Response or a Blob. how: 'gzip' or 'deflate-raw' */
export async function unpack(packed, how) {
  if (window.DecompressionStream) return new Uint8Array(await new Response((packed.body ?? packed.stream()).pipeThrough(new DecompressionStream(how))).arrayBuffer());
  const [{ gunzipSync, inflateSync }, bytes] = await Promise.all([import('three/examples/jsm/libs/fflate.module.js'), packed.arrayBuffer().then((b) => new Uint8Array(b))]), out = how === 'gzip' ? gunzipSync(bytes) : inflateSync(bytes);
  return out.byteOffset || out.byteLength !== out.buffer.byteLength ? out.slice() : out;   // whoever reads it as larger numbers needs it to start at the start
}

function roundRect(x, y, w, h, r = 0) {
  const c = (Array.isArray(r) ? r : [r]).map((v) => (typeof v === 'object' ? v.x : v)), k = Math.min(1, w / 2 / Math.max(...c, 1e-9), h / 2 / Math.max(...c, 1e-9)), [a, b = a, d = a, e = b] = c.map((v) => v * k);
  this.moveTo(x + a, y); this.arcTo(x + w, y, x + w, y + h, b); this.arcTo(x + w, y + h, x, y + h, d); this.arcTo(x, y + h, x, y, e); this.arcTo(x, y, x + w, y, a); this.closePath();
}
for (const C of [window.CanvasRenderingContext2D, window.Path2D, window.OffscreenCanvasRenderingContext2D]) if (C) C.prototype.roundRect ??= roundRect;
