/**
 * Put text on the clipboard. The new way needs https (or localhost) and the visitor's permission; where it is missing or
 * refused, the old way: select the text in a field nobody sees and copy the selection. Says whether it worked.
 */
export async function toClipboard(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* the old way, then */ }
  const had = document.activeElement, a = document.createElement('textarea'); a.value = text; a.readOnly = true; a.setAttribute('aria-hidden', 'true'); a.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0';
  document.body.append(a); a.focus({ preventScroll: true }); a.setSelectionRange(0, text.length); let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* neither way */ }
  a.remove(); had?.focus?.({ preventScroll: true }); return ok;
}
