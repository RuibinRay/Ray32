/*
 * The second thread of the flight. It takes a sum, works it out while the first one draws, and hands the numbers over.
 */
import { SUMS } from './sums.js';
onmessage = async ({ data: [n, name, args] }) => { const r = await SUMS[name](...args); postMessage([n, r], [r].flat().map((a) => a.buffer)); };
