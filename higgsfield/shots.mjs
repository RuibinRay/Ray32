/*
 * Every picture and film RAY[32] asks Higgsfield for.
 * X-RAY: four ninjas. The person is photographed first; the mask and the radiograph are edits of that same photo,
 *        so the three layers sit exactly on top of each other.
 * FORAY: one flight through Newton's seven colours. Eight films, each starting on its still and flying straight ahead
 *        inside that one place. Kling does not travel between two different places (first and last frame far apart gave
 *        a jump cut in the middle, see Fragua in WORKFLOW.md), so the crossings are made in code: the next place opens
 *        in the vanishing point, which every picture has exactly in its centre, and grows until it is all there is.
 */
const IMG = { model: 'gpt_image_2_6', params: { quality: 'high', resolution: '2k' } };
/* Kling 4.5 first makes a small draft (5 credits); the finished film is the same movement again in 1080p */
const FILM = { model: 'kling_4_5_preview', params: { duration: 5, resolution: '1080p', prompt_mode: 'precision' } };

/* ---------------------------------------------------------------- X-RAY */
/* The first portrait was made with "plain vermilion red backdrop" and nothing about the space above the head: it came back pure red and with hair at the upper edge (optimize.mjs repairs both). */
const SET = 'Studio portrait photograph, 85mm lens, f/8, everything sharp. Head and shoulders, exactly front on, perfectly centred, the head upright and filling the middle third of the frame, looking straight into the lens. The whole head with everything on it is no taller than two thirds of the picture, and there is a wide empty strip of backdrop above it. Seamless plain backdrop in vermilion, a warm orange red, hex #EA4022, evenly lit, no shadow on it, no gradient. One large soft light from the upper left, gentle fill, crisp catchlights in both eyes. Real skin with pores and fine lines, no retouching, natural colour.';
const MASK = 'Edit this exact photograph. Keep the camera, framing, pose, head size, head position, both eyes, the skin between them, the light and the red backdrop exactly as they are, pixel for pixel. Only add clothing: a ninja hood and face mask in matt black cotton, wrapped so that nothing but a horizontal slit with the eyes, eyebrows and bridge of the nose shows. Hair, ears, mouth, chin and neck are completely covered. Deep, crisp fabric folds, visible weave, a knot at the side, black cotton jacket crossed at the chest. No weapon, no emblem, no text.';
const BONE = 'Turn this exact photograph into a clinical radiograph of the same subject. Keep the framing, head size, head position and pose exactly as they are, pixel for pixel, so the skull sits precisely inside the outline of the head in the photo, eye sockets where the eyes are, teeth where the mouth is. A real frontal X-ray film: bone in luminous white and pale blue grey, soft tissue as a faint veil, pure black background. Fine trabecular detail, sinuses, sutures, fillings in two molars, collar bones and upper ribs. No text, no markers, no border.';
const PEOPLE = {
  one: 'A woman of about thirty with dense freckles, copper red hair in two messy space buns, thick straight eyebrows, a small gap between her front teeth, the hint of a smile at one corner of the mouth, black cotton jacket crossed at the chest. Fierce, amused green eyes, slightly narrowed.',
  two: 'A grandmother of about eighty, deeply lined, sun-browned face, silver hair wound tightly on pink foam curlers, small gold hoop earrings, bright red lipstick, chin up, lips pressed in a triumphant smirk, black cotton jacket crossed at the chest. Dark, sharp, very amused eyes, slightly narrowed.',
  three: 'A big man of about forty with a shaved head, a magnificent waxed handlebar moustache, round pink cheeks, cauliflower ears, a strip of plaster across one cheek, laughing with his mouth closed, black cotton jacket crossed at the chest. Bright brown eyes, slightly narrowed.',
};
/* what the hood has to fit over */
const UNDER = {
  one: ' The hood fits over the two hair buns and bulges softly on both sides of the top of the head. No loose strands of hair anywhere, the backdrop around the hood is clean.',
  two: ' The hood is slightly lumpy where the curlers are underneath. No earrings, no hair, the backdrop around the hood is clean.',
  three: ' The moustache makes the cloth bulge a little. The backdrop around the hood is clean.',
};
const xray = Object.entries(PEOPLE).flatMap(([k, who]) => [
  { id: `x-${k}-face`, stage: 1, aspect: '16:9', prompt: `${who} ${SET}`, ...IMG },
  { id: `x-${k}-mask`, stage: 2, aspect: '16:9', refs: [`x-${k}-face`], prompt: MASK + (UNDER[k] || ''), ...IMG },
  { id: `x-${k}-bone`, stage: 2, aspect: '16:9', refs: [`x-${k}-face`], prompt: BONE, ...IMG },
]);
xray.push(
  { id: 'x-four-face', stage: 1, aspect: '16:9', prompt: `A large, extremely dignified ginger tabby cat sitting upright like a person, wide cheeks, long white whiskers, wearing a small black cotton jacket crossed at the chest, amber eyes slightly narrowed, faintly insulted. The cat's head fills the middle third of the frame, exactly front on. ${SET.replace('Real skin with pores and fine lines, no retouching, natural colour.', 'Every hair sharp, natural colour.')}`, ...IMG },
  { id: 'x-four-mask', stage: 2, aspect: '16:9', refs: ['x-four-face'], prompt: MASK.replace('Hair, ears, mouth, chin and neck', 'Fur, muzzle, whiskers, chin and neck') + ' The hood has two pointed shapes where the ears are.', ...IMG },
  { id: 'x-four-bone', stage: 2, aspect: '16:9', refs: ['x-four-face'], prompt: BONE.replace('fillings in two molars, collar bones and upper ribs', 'long canine teeth, neck vertebrae and shoulder blades') + ' It is a cat: a true feline skull.', ...IMG },
);

/* ---------------------------------------------------------------- FORAY */
const LOOK = 'Photoreal cinematic film still, shot on large format with a 24mm lens at eye level, deep focus, natural light, rich but believable colour, no people, no text, no logo. One single hair-thin, perfectly straight ray of white light, faintly glowing in the air, runs from the bottom centre of the frame to the vanishing point exactly in the middle of the picture. Strong one-point perspective towards the centre.';
const PLACES = {
  desk: `Dusk inside a small timber cabin, seen from the chair: a plain wooden desk exactly front on. In the centre an open laptop with a black screen, right in front of it a clear glass triangular prism standing on the desk, a mug, a notebook with pencil, a desk lamp that is off. Behind the desk a wide window with snowy mountains in violet dusk. A single thin white ray of light enters from the lower left, hits the glass prism, and a narrow spectrum of colours fans out onto the black laptop screen. Photoreal cinematic film still, large format, 24mm lens, deep focus, no people, no text, no logo.`,
  red: `Deep inside a narrow slot canyon of wind-carved crimson red sandstone, walls flowing like cloth on both sides, a crack of sky above, a bright orange opening at the far end in the exact centre. Everything is a shade of red. ${LOOK}`,
  orange: `Endless sea of enormous orange sand dunes at sunset, a knife-edge ridge leading away from the viewer to a low sun haze in the exact centre, long shadows, sand smoking off the crests, at the horizon a thin golden line of fields. Everything is a shade of orange. ${LOOK}`,
  yellow: `A field of tall yellow sunflowers in full bloom at midday, a straight narrow path between the rows leading to a dark green wall of forest exactly in the centre of the horizon, pollen in the air, pale yellow sky. Everything is a shade of yellow. ${LOOK}`,
  green: `Heart of a tropical cloud forest, giant tree ferns, moss, hanging vines and a narrow rope bridge leading straight away over a gorge to a waterfall and a clear pool in the exact centre, soft green light, drifting mist. Everything is a shade of green. ${LOOK}`,
  blue: `Under water in a clear deep blue sea, a natural avenue between two walls of coral and kelp, shafts of sunlight from the surface, a shoal of silver fish parting in the middle, far in the exact centre a faint glow. Everything is a shade of blue. ${LOOK}`,
  indigo: `A modern city street canyon at night just after rain, seen from the middle of the empty road, tall dark glass buildings on both sides, wet asphalt mirroring thousands of small windows, deep indigo sky at the far end in the exact centre. Everything is a shade of indigo blue. ${LOOK}`,
  violet: `Flying above a snow-covered mountain valley at night under a huge violet and magenta aurora, dark fir trees far below, in the exact centre of the valley a single small timber cabin with one dark window. Everything is a shade of violet. ${LOOK.replace(' at eye level', ' from the air')}`,
};
const still = (id, stage = 1, refs) => ({ id: `f-${id}`, stage, aspect: '16:9', prompt: PLACES[id], ...(refs ? { refs } : {}), ...IMG });
const MOVES = {
  desk: 'The camera glides slowly forward over the edge of the wooden desk, passes just above the small glass prism and flies straight into the black laptop screen, until the dark screen with its fan of rainbow light fills the whole frame. Everything on the desk stays exactly where it is, nothing moves but the camera. The thin white ray keeps hitting the prism from the left.',
  red: 'The camera flies forward, low and fast, down the narrow red canyon towards the bright opening, the flowing walls streaming past close on both sides, a little sand falling from above.',
  orange: 'The camera skims forward low along the knife-edge ridge of the dune towards the sun, sand smoking off the crest and drifting past the lens.',
  yellow: 'The camera flies forward along the straight path between the sunflowers at the height of the blossoms, large flowers brushing past left and right, pollen in the air, towards the dark forest.',
  green: 'The camera flies forward along the rope bridge, over its planks, towards the waterfall and the pool, ferns and hanging vines passing close by, mist drifting.',
  blue: 'The camera glides forward through the clear blue water along the avenue of coral, close above the sandy floor, the shoal of silver fish parting around it, shafts of sunlight moving.',
  indigo: 'The camera flies forward low over the wet asphalt down the middle of the empty night street, lights and reflections streaming towards it and past it, light rain.',
  violet: 'The camera flies forward and gently down over the snowy valley, straight towards the small timber cabin, until the cabin with its one dark window fills the middle of the frame. The violet aurora moves slowly overhead.',
};
const KEEP = ' One continuous unbroken shot inside this one place, no cut, no fade, no change of location. Smooth steady drone flight at constant speed, straight ahead towards the centre of the frame, horizon level, no rotation, no zoom effect. No people, no text. Photoreal.';
const RAY = ' The thin straight ray of white light keeps running ahead of the camera, from the bottom centre of the frame to the vanishing point.';
const foray = [
  ...Object.keys(PLACES).map((k) => still(k)),
  ...Object.entries(MOVES).map(([k, move], i) => ({ id: `fly-${i + 1}-${k}`, kind: 'film', stage: 4, aspect: '16:9', start: `f-${k}`, prompt: move + (k === 'desk' ? '' : RAY) + KEEP, ...FILM })),
];

export const SHOTS = [...xray, ...foray];
