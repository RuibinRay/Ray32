/* What the eight filmed takes have in common with the eye that made them: measured on the finished films. */

/**
 * Where each take flies to: a point of its picture, from the left and from the top. The next place opens exactly there, and
 * both pictures grow out of that point. The first is the middle of the black screen, the last the window of the cabin,
 * which still moves a little while we come nearer (from, to).
 */
export const GOAL = [[.5, .48], [.4916, .535], [.5, .412], [.5, .511], [.5008, .472], [.5, .578], [.4995, .583], [.5087, .6734, .5108, .6725]];

/** The deep colour of each place: what is bright behind words takes this colour, as behind a graduated filter. */
export const DEEP = ['#574088', '#a81c10', '#a33307', '#9c4c08', '#2d6728', '#0f5a90', '#2a3a9a', '#7a24a6'];

/** The films are 1888 x 1072, the upright copies are the middle 604 columns. */
export const WIDE = 1888, HIGH = 1072, STRIP = 604;
