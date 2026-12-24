# RAY[32]

Thirty-two things AI can do with a website. Every one of them has Ray in it.

Ray asked for one showcase of everything AI can do with a website: slime, liquid, a 3D world in a box, another in a
snow globe, a ninja whose mask comes off under the mouse, product design, app design, web design, coding, a hero you
scroll through, and at least twenty more ideas on top. "Surprise me and surprise everyone."

**The idea.** Ray's name is already inside the words. Every room is a real English word with R-A-Y in it, and the room
does exactly what its word says: X-RAY, FORAY, RAYON, FRAY, RAYGUN ... HOORAY. 32 rooms, counted from 0 to 31, set in
spectrum order from red to violet, because the A in RAY is a prism: one white ray goes in, everything comes out.

**The look.** One custom alphabet of solid blocks (`src/glyphs.js`): no counters, thin slits, the A is a triangle.
Text is Schibsted Grotesk. Spline Sans Mono only for code. Each room has its own full-bleed world and art direction;
the frame around it never changes: logo `RAY[07]` top left, switches top right, label bottom left, next room bottom
right, spectrum along the bottom edge with a dark line for every room you have not seen.

---

## The contract for a room

**Files you own** (touch nothing else, other people are editing the rest right now):

    src/rooms/<id>.js      the room
    css/rooms/<id>.css     its styles, if it needs any (linked automatically once it exists)
    src/notes/<id>.json    what "How it works" says
    assets/<id>/           its files, under 1.5 MB in total
    tools/<id>-*.mjs|py    scripts that make those files

`src/data.js` holds each room's word, line, hint, background colour and ink. If one of those should change, say so in
your report instead of editing. The shared engine, `css/site.css` and `tools/` belong to everyone: do not edit them.
If you need something the engine lacks, write it in your room and mention it in your report.

**The page** is generated: `node tools/pages.mjs` writes `rooms/<id>.html` from `src/data.js` and your notes. Run it
after you add a CSS or notes file. Inside the page:

- `#stage` fixed, full window. Your canvas goes here.
- `#ui` fixed, empty. Your controls go here; position it in your CSS (see `css/rooms/raymarch.css`).
- Label bottom left: about 480 x 230 px on a desktop, the bottom 190 px on a phone. Next link bottom right: 240 x 70 px.
  Top bar: 75 px. The exhibit runs full bleed behind them, but keep its focus clear of them. Controls sit bottom centre
  on a desktop and under the top bar (top: 74px) on a phone, unless the room has a better idea.

**Start here.** Read `src/rooms/raymarch.js`: it is the finished example and the bar to clear.

```js
import { Stage, calm, CAP } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
start(() => {
  const { ui, sound, hint, me } = room();          // wires up the frame
  const stage = new Stage({ dpr: 2, budget: 4 });  // canvas in #stage, sized, adaptive resolution
  const P = stage.pointer;                         // x y dx dy vx vy (css px), u v (0..1), nx ny (-1..1), down pressed released user auto idle wheel type
  stage.auto = (t) => ({ x, y, down });            // the autopilot: plays the room until somebody touches it
  stage.onResize((w, h, pr) => { ... });           // css size and pixel ratio
  stage.run((dt, t) => { ... });                   // the only clock
});
```

- `engine/gl.js`: `context`, `Program(gl, fragment, vertex?)` with `.set({ uniforms })`, `pass(gl, prog, uniforms, target?)`,
  `texture`, `target`, `pingpong`, `loadImage`, `GLSL.hash / noise / tone`.
- `engine/three.js`: `world({ fov, shadows, exposure })` gives `{ stage, renderer, scene, camera }`; `Orbit`, `pointerRay`,
  `onPlane`, `glyphShape(d)` (letter outline to THREE.Shape). Import THREE from there; extras from `three/addons/...`.
- `engine/math.js`: `clamp lerp inv smooth damp ease rng noise Spring oklch hexLinear spectrum roomColor`.
- `engine/audio.js`: `sound.tone({...})`, `sound.noise({...})`, `sound.bed({...})`. Silent until the visitor turns sound on.
- `src/glyphs.js`: `layout(word)`, `wordPaths(word)` (Path2D), `wordSVG(word)`, `findRay(word)`.
- DOM rooms without a canvas use `ticker((dt, t) => ...)` from `stage.js`.

**Rules that keep 32 rooms one site**

1. *Time comes only from `dt` and `t`.* No `Date.now()`, `performance.now()`, `setTimeout`, `setInterval` or your own
   `requestAnimationFrame` for anything visible: the rooms are filmed on a virtual clock (`?cap`, `window.__cap.step(n)`).
   CSS animations and transitions are fine, the virtual clock drives them too.
2. *It performs by itself.* With no input, the autopilot shows the room at its best. The loop on the homepage is filmed
   with `?cap&clean` from t = 1 s to t = 7 s, so something worth seeing must happen in that window, near the middle of
   the frame (it also gets cropped to 4:3 and 9:16). If assets load late, set `window.__ready = false` first and `true` after.
3. *A first touch does something at once.* No instructions needed, no dead areas, no delay.
4. *Contrast.* The label's ink is `dark` or `light` from `data.js`. What you draw behind it must keep 4.5:1. If your scene
   changes brightness, set `document.body.dataset.ink` live (`light` / `dark`) and `--bg` for button text.
5. *Reduce motion.* `calm()` is true when the visitor pressed the switch (event `calm` on window). Then ambient movement
   slows right down or stops; interaction still works. Never read the system setting.
6. *Phones.* Works by touch at 390 x 844, nothing overlaps, targets at least 40 px. If touch scrolling matters, pass `touch: 'pan-y'`.
7. *Speed.* 60 fps at 1440 x 900 here (RTX 4060 laptop), at least 30 on the Intel chip (`--igpu`) once the governor settles.
   No garbage per frame in hot loops.
8. *Words.* Plain, short, sentence case. No em dashes. No "not X but Y". No exclamation marks except HOORAY. Copy must be true.
9. *Taste.* No small label above a heading, no gradient text, no glass cards, no emoji or unicode symbols as icons (draw SVG),
   no sunburst or rising-sun emblems, monospace only for code, letter-spacing never tighter than -0.04em. No film grain over everything.
10. *Private.* Nothing leaves the page. No requests except our own files and Google Fonts.
11. Controls are real buttons and inputs with names. The canvas gets an `aria-label`. Keyboard where it makes sense.

**Notes file** (`src/notes/<id>.json`): `how` 50 to 90 words in plain language about the real technique; `code` 2 to 7 lines
of the actual code that does the trick; `says` one sentence on what those lines do; `made` optional credit. It must match
what you built.

**Looking at it**

    node tools/shot.mjs rooms/<id>.html --do "wait 2; shot rest; drag .5 .5 .7 .3; shot pulled; fps 2"
    node tools/shot.mjs rooms/<id>.html --phone --do "wait 2; shot a"
    node tools/shot.mjs rooms/<id>.html --cap --do "step 240; shot auto"      virtual clock
    node tools/shot.mjs rooms/<id>.html --igpu --do "wait 6; fps 2"
    node tools/film.mjs <id>                                                   the homepage loop, assets/previews/<id>.mp4 + .jpg

Shots land in `%TEMP%/ray32-shots/<id>-<name>.jpg`; open them with Read and look hard. The preview server runs on
http://localhost:4187 (if it is down: `node tools/serve.mjs 4187` in the background). At most two browsers run at once,
the tool queues by itself. Blender only through `node tools/blend.mjs script.py`, which queues too.

**Done means:** looks finished at rest, mid-interaction and on a phone; the autopilot sells it; no console errors; speed
checked on both chips; notes written; preview filmed and watched (pull a few frames out of the mp4). Then ask: would a
stranger send this to a friend? If the honest answer is no, it is not done.

---

## The rooms

R = Ray asked for it. C = Claude added it.

0 **X-RAY** (R) A ninja. Move over the mask and see who is under it. The pointer opens a hole in the mask with a drifting
smoke edge; hold to go further in, to the skull; click throws a smoke bomb. Perfect registration between the three layers
is everything. Black, bone and one plain vermilion disc.

1 **FORAY** (R) Seven places in one take, scrubbed by scroll. A thread of light leads the way, from a desk with a laptop,
through the screen, and back out to the desk.

2 **RAYON** (C) A satin cloth thrown over something. Pull it off and see what it hid; a new one falls. Real cloth
simulation with collision. Deep wine studio, one big soft light, satin that catches it in long folds. Under it, in turn:
the letters RAY in black lacquer, a balloon dog, two more surprises. Heavy, slow, expensive.

3 **FRAY** (C) A knitted panel lying on a cream table, seen from above, RAY knitted into it in red. One loose end. Pull it
and the knitting unravels stitch by stitch, row by row; the freed yarn keeps its crinkle and piles up in loops. Let go,
press "Knit it back", and it rebuilds itself. You must be able to see the yarn's plies and fuzz.

4 **RAYGUN** (C) A sixty-second shooter drawn like a mid-century atomic-age print: flat inks, slight misregistration,
boomerangs, four-point stars. Zap rings travel along the beam, the beam bounces off the walls, bounce shots score more.
Saucers with character. Local high score. It plays itself until you take the gun.

5 **PRAY** (C) A lake at night with thousands of paper lanterns rising. Type a wish: it is written on your own lantern, you
light it, it lifts off past you and joins the others, reflected in the water. Nothing is stored or sent, and it says so.
Quiet, slow, warm light on ink blue.

6 **RESPRAY** (R) Web design. One landing page (Ray's) in eight designs that could each win on its own: same words, same
sections, nothing else shared. The pointer is a spray gun that paints the next design over the last, with speckle, wet
edges and the odd run. When enough is covered it finishes itself and becomes a real page with live links.

7 **TRAY** (R) A town in a cardboard box: the lid is the scenery, every shop is one of Ray's websites and opens it. Turn the
box, switch day and night, a train runs round the rim. Modelled and baked in Blender.

8 **SUNRAY** (C) The sky at the visitor's own hour, computed from scattering. Drag the sun and the whole day follows:
noon, gold, ember, blue hour, stars and a moon. The letters RAY stand in the sea like towers and throw their shadows and
reflections. A clock tells the time you have made.

9 **RAYTRACE** (R) Product building. A lamp from one sentence to the shop window, by scroll: the sentence, the sketch, the
wireframe, clay, the exploded view with real part names, materials, light on. Then a configurator that path traces the
same lamp live in your colours. Blender sequence plus a GLSL path tracer.

10 **RAY FLORET** (C) A hillside of daisies that treat your pointer as the sun: heads turn, petals (ray florets) open wide in
light and fold at dusk, wind runs through in waves. Click to plant one and watch it grow. Fresh, graphic, almost a poster.

11 **CRAYON** (C) A sheet of paper and wax crayons. Draw a closed shape and it puffs up into a soft 3D toy wearing your
scribble, gets legs, wakes up, hops off across the paper. Several can live on the page and bump into each other. The wax
must look like wax: grain of the paper, build-up, skipped fibres.

12 **RAYMARCH** (R) Slime. Built. This is the bar.

13 **CATHODE RAY** (R) Coding. An old monitor in a dark room that runs whatever you type: `help`, `ls`, `open slime`, `draw`,
`life`, `snake`, `edit` (live GLSL with instant result inside the tube), and a few hidden ones. Real CRT: curvature,
mask, bloom, roll, degauss with a wobble, power-off dot. Phosphor green, amber or white.

14 **RAYCAST** (C) A hedge maze in the shape of the letters RAY, walked in first person, one ray per column, low sun over the
hedges. The plan in the corner shows your rays fanning out. Framed websites hang where paths end (`assets/sites/*.webp`,
Ray's own sites). Find all of them.

15 **BRAYER** (C) A print studio table from above: ink slab, brayer, a carved lino block with RAY in it, paper. Roll until the
block shines, lay the paper, rub it, peel it back. The print shows exactly how you inked it. Several colours, overprinting,
take the poster home as a PNG.

16 **DEFRAY** (R) App design. A phone with a bill-splitting app that really works: items, people, drag a face onto a dish, tip,
who owes what. One slider takes the same live screen from pencil sketch to wireframe to finished design to its own code,
while you keep using it. Springs you can interrupt.

17 **STINGRAY** (C) A lagoon from above on a bright day: ripples that spread from your pointer, caustics dancing on sand, a
ray gliding after you with its wings rolling, small fish that scatter. Click drops food. You want to put a hand in.

18 **MORAY** (C) Barrier-grid animation: stripes on the page, a striped sheet you slide, and an eel swims. Only black and
white, full bleed, op art. Several plates to choose from. Explain the trick by letting people lift the sheet off.

19 **RAYLEIGH** (R) Liquid. "This page is full of water": a real fluid simulation fills the lower half and the room's own big
letters float in it. Stir, throw letters, pour more, pull the plug, tip the phone. Clear water with weight, refraction and
bright caustic light, not blobs.

20 **FLOAT32ARRAY** (C) A neural network small enough to live in the page. Draw a number; every weight and activation is there
in 3D, lighting up layer by layer to the answer, thinking live while you draw. Trained by a script in `tools/` on digits the
script scribbled itself. Say the honest accuracy.

21 **ASTRAY** (R) A house in a snow globe on a desk in a house in a snow globe, for as long as you scroll. Drag to shake up the
snow: real six-sided flakes. Baked in Blender.

22 **ELECTRIC RAY** (C) A plasma globe the size of the screen in a dark room. Filaments wander until you touch the glass, then
they come to your hand, thick and pink where they land. Hold and it hums. Two fingers, two arcs.

23 **ARRAY** (C) An array you can hear: a step sequencer that looks like good hardware in light grey, 16 steps by 8 sounds, all
synthesised. The same pattern is shown as the literal nested array, editable from both sides. Presets, tempo, swing, a link
that holds your beat. Pads have travel and light.

24 **COSMIC RAY** (C) A black hole with real light bending: photon ring, the far side of the disc lifted over the top, one side
brighter because it is coming at you, stars sliding round the edge. Drag to orbit, scroll to fall in and come out again.

25 **DISARRAY** (C) A heap of blocks hanging in a corner. From most angles, junk. Turn it until the shadows on the two walls
read RAY and AI at the same time. It clicks into place. Then it scatters and rebuilds as another pair of words.

26 **PORTRAY** (C) A quarter of a million grains on the graphics card that draw anything you type, with sweep and drift, and
get pushed around by your hand. Sand and light on deep violet. Beautiful in between words, too.

27 **GRAYSCALE** (C) One colour film playing, eight ways to lose its colour: halftone, engraving, stipple, dither, ASCII,
linocut, risograph, contour lines. A lens gives the colour back. Your own camera or picture can go in; it stays in the page.

28 **BETRAY** (C) Everything this page can tell about you without asking, typed onto a case file while you watch: hour, city
from the time zone, screen, graphics chip, battery, how your hand moves, where you hesitated. Then the plan of your own
cursor. Then the good news: none of it left this tab. Funny and a little chilling.

29 **STRAY** (C) A black cat walks across a well-set magazine page and the words make way around its body, live, line by line.
It sits, stretches, chases the cursor, sleeps. Adopt it and it follows you to other rooms. The text is a real little essay.

30 **SPRAY** (C) A concrete wall, eight cans, caps from skinny to fat, a stencil of RAY. Paint that mists, builds up, goes glossy
and runs when you hold still. Rattle and hiss with sound on. Save the wall as a picture.

31 **HOORAY** (C) The end of the array. HOORAY in foil balloons bumping against the ceiling; click and they pop into thousands of
pieces of paper that flutter down. How many rooms you have seen, who made what, the trailer, and the way back to the start.

---

## The homepage

1. **Dark.** Big R, glass A, Y. A white ray, steered by the pointer, goes into the A and comes out as the spectrum. True
   refraction, real dispersion. "Thirty-two things AI can do with a website. Every one of them has Ray in it."
2. **Through the glass.** Scroll: the bands of colour open into rooms, one inside the other.
3. **The enfilade.** A straight row of 32 lit rooms, each one colour of the spectrum, seen through its doorways. The camera walks
   the white ray. In every room a white plaster object on a plinth and the exhibit itself playing on the wall. One
   giant word at the bottom: RAY never moves, the letters around it roll. Click to go in.
4. **The index.** All 32 words stacked so the three letters line up in one glowing column.
5. **How it was made**, with true numbers, the trailer, and the way to each site.

## The trailer

RAY stands still in the middle of the frame. On every beat the letters around it change and so does the world behind it.
45 to 60 seconds, 16:9 and 9:16, filmed from the real rooms with `tools/film.mjs`.
