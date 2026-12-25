/**
 * Hand the visitor a finished picture. An iPhone asks first whether it may download it and only then fetches it, so its address
 * has to live until somebody has answered: taken back right after the click, there is nothing left to save.
 */
export function saveFile(blob, name) {
  if (!blob) return; const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.hidden = true;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120000);
}
