import { el as make } from '../../engine/frame.js';
/** The engine's el(), which also accepts custom properties (--x) in style. */
export function el(tag, props = {}, ...kids) {
  const e = make(tag, props, ...kids);
  if (props.style && typeof props.style === 'object') for (const k in props.style) if (k.startsWith('--')) e.style.setProperty(k, props.style[k]);
  return e;
}
