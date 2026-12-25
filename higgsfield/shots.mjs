/*
 * Every picture RAY[32] asks Higgsfield for: the photographs in X-RAY. Everything else on the site is computed.
 * X-RAY: four ninjas. The person is photographed first; the mask and the radiograph are edits of that same photo,
 *        so the three layers sit exactly on top of each other.
 */
const IMG = { model: 'gpt_image_2_6', params: { quality: 'high', resolution: '2k' } };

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

export const SHOTS = xray;
