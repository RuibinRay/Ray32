/*
 * Everything that can be worked out without drawing: the cube of cloud, the ground of the dunes, the bed of the sea, the
 * light in the street. The second thread (thread.js) does it. Where a browser has none to give, kit.js does it here, in pauses.
 */
import { noise3 } from './noise.js';
import { ground, seabed } from './land.js';
import { street } from './lamps.js';
export const SUMS = { cube: noise3, ground, seabed, street };
