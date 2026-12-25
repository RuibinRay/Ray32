/*
 * New contents, new address.
 * GitHub lets a browser keep every file for ten minutes without asking again. Right after something was published, a page of today could
 * meet a style or a script of yesterday: a broken page, or one that still has the fault that was just repaired. So every page names its
 * styles and its script together with a mark made of their contents. pages.mjs, home.mjs and build.mjs all write pages through this.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
export const mark = (file) => createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
const LOCAL = /(<link rel="stylesheet" href="|<script type="module" src=")([^":?]+)(?:\?v=\w+)?"/g;
/** the page `html`, which will lie at `file`, with marks on everything it loads from this folder */
export const marked = (html, file) => html.replace(LOCAL, (all, tag, url) => { const f = path.resolve(path.dirname(file), url); return `${tag}${url}${fs.existsSync(f) ? '?v=' + mark(f) : ''}"`; });
/** the same for pages that are already there */
export const remark = (files) => { for (const f of files) { const old = fs.readFileSync(f, 'utf8'), html = marked(old, f); if (html !== old) fs.writeFileSync(f, html); } };
