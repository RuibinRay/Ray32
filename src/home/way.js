/*
 * How long the walk is, counted in windows: the prism, a stop every STEP for the 32 halls, and a way out into the list.
 * The page itself has to know it too (tools/home.mjs): it has its full length from the first paint on. As long as only the script gave it
 * that, a reload in the middle of the walk came to rest at the end of a short page, was pushed down when the page grew, and you stood
 * in the list instead of the hall you were in.
 */
import { N } from '../data.js';
export const IN = 1.5, STEP = 0.8, OUT = 0.85, SCREENS = IN + (N - 1) * STEP + OUT;
