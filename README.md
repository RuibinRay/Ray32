# RAY[32]

Thirty-two things AI can do with a website. Every one of them has Ray in it.

Each room is a real word with R-A-Y inside, and the room does what its word says: X-RAY, FORAY, FRAY, RAYGUN … HOORAY. They are counted like an array, 0 to 31, and stand in the order of the spectrum, because the A in RAY is a prism: one white ray goes in, everything comes out. The homepage is the walk through that light: into the prism, through 32 coloured halls with a film of every room on the wall, down to the whole list in one line.

```
node tools/serve.mjs          → http://localhost:4187/
```

Plain HTML, CSS and ES modules. three.js for the rooms that hold models, everything else talks to the browser directly (WebGL2, Canvas 2D, WebAudio, SVG). The rooms are drawn live, and every sound is worked out while you listen. What was made beforehand, by scripts in this folder: the light in the halls, the town and the snow globe and the first stages of the lamp (Blender), the photographed ninjas in X-RAY and the filmed flight in FORAY (Higgsfield), and the films of the rooms that hang in the halls.

## The rooms

| | Room | What it does | Idea |
|---|---|---|---|
| 0 | X-RAY | A ninja. Move over the mask and see who is under it, hold to see further in | Ray |
| 1 | FORAY | Seven places in one take, flown by scrolling | Ray |
| 2 | RAYON | Satin thrown over something. Pull it off | Claude |
| 3 | FRAY | A knitted name with one loose end | Claude |
| 4 | RAYGUN | Sixty seconds, too many saucers, and a beam that bounces | Claude |
| 5 | PRAY | Write a wish, light the lantern, let it go | Claude |
| 6 | RESPRAY | One page, eight designs, sprayed over one another | Ray (web design) |
| 7 | TRAY | A town in a box; every shop is one of Ray's websites | Ray (3D world in a box) |
| 8 | SUNRAY | The sky at your hour, from physics | Claude |
| 9 | RAYTRACE | A lamp, from one sentence to the shop window | Ray (product design) |
| 10 | RAY FLORET | A field of daisies that thinks your pointer is the sun | Claude |
| 11 | CRAYON | Draw something. It gets up and walks | Claude |
| 12 | RAYMARCH | Slime | Ray |
| 13 | CATHODE RAY | An old monitor that runs the code you type | Ray (coding) |
| 14 | RAYCAST | A hedge maze in the shape of a name | Claude |
| 15 | BRAYER | Ink the block, pull the print, keep the poster | Claude |
| 16 | DEFRAY | An app for splitting the bill, from sketch to finished | Ray (app design) |
| 17 | STINGRAY | A lagoon from above. It follows you | Claude |
| 18 | MORAY | Stripes that slide until an eel swims | Claude |
| 19 | RAYLEIGH | A page full of water | Ray (liquid) |
| 20 | FLOAT32ARRAY | A real neural network, all of it on the page | Claude |
| 21 | ASTRAY | A house in a snow globe on a desk in a house in a snow globe | Ray (3D world in a snow globe) |
| 22 | ELECTRIC RAY | A plasma globe | Claude |
| 23 | ARRAY | A drum machine whose pattern is an array | Claude |
| 24 | COSMIC RAY | A black hole that bends the light behind it | Claude |
| 25 | DISARRAY | A heap of blocks whose shadows can read | Claude |
| 26 | PORTRAY | A quarter of a million grains that draw what you type | Claude |
| 27 | GRAYSCALE | One film, eight ways to lose its colour | Claude |
| 28 | BETRAY | Everything a page can tell about you without asking | Claude |
| 29 | STRAY | A cat walks across an article; the words get out of the way | Claude |
| 30 | SPRAY | A wall, eight cans, nobody watching | Claude |
| 31 | HOORAY | The end of the array | Claude |

Every room has its own "How it works" (what it is, how it is built, one honest number), a sound switch, a Reduce motion switch that is remembered, an autopilot that plays the room until somebody touches it, and the next room bottom right.

## Where things are

| | |
|---|---|
| `src/data.js` | The 32 rooms: word, line, hint, colours, order. Change a word here and everything follows |
| `src/glyphs.js` | The alphabet, cut for this site: solid blocks, no counters, the A is a triangle |
| `src/engine/` | What all rooms share: the clock, pointer and autopilot (`stage.js`), WebGL (`gl.js`), three.js (`three.js`), sound (`audio.js`), the frame (`frame.js`) |
| `src/rooms/`, `css/rooms/`, `src/notes/` | One script, one style sheet and one note per room |
| `src/home.js`, `src/home/` | The homepage: prism, halls, rolling words, list |
| `blender/` | The scripts that model and light the halls, the town, the snow globe and the lamp (Blender 5.3, never opened by hand) |
| `trailer/` | The films: `TREATMENT.md`, `timeline.mjs`, the score, the clips, the renderer, and `shorts.mjs` for the upright clips of single rooms |
| `higgsfield/` | Photographs and flight films for X-RAY and FORAY: shot list, generator, darkroom, converter. See below |
| `PLAN.md` | The idea and the contract every room was built to |

`rooms/*.html` and parts of `index.html` are written by tools. After changing `src/data.js` or a note, run `node tools/pages.mjs` and `node tools/home.mjs`.

## Tools

| Command | What it does |
|---|---|
| `node tools/serve.mjs [port] [--dist]` | Dev server; bundles `src/` on every request. `--dist` serves the built site the way GitHub Pages would |
| `node tools/build.mjs` | Writes the finished scripts to `js/` for publishing |
| `node tools/check.mjs all --part 1/4` | Opens rooms on desktop and phone and reports errors, frame rate, contrast, text that is covered or too small, buttons that are hard to hit. `home` checks the homepage, `--size desk,laptop,phone,short,wide,small,tablet,mini,flat,big,ultra` other windows (short, wide and small are phones, then three tablets, then two large monitors), `--calm` with Reduce motion, `--igpu` on the slower graphics chip |
| `node tools/boot.mjs <room>` | A first visit with an empty shader cache: when is it ready, how long does it freeze |
| `node tools/hands.mjs` | Uses the rooms the way a visitor would: keys, own pictures, camera, a tilted and shaken phone, copying, links, sound, the remembered switches. 34 checks |
| `node tools/auto.mjs --as mac,windows,iphone,android` | Opens every page as four devices whose system asks for less motion, and watches that it moves anyway. Slow by nature: `--part 1/3` runs a third, `--base` tests a published address |
| `node tools/first.mjs <room>` | The same first visit up close: when the first picture is there, how long the first ones take and which shaders were compiled too late |
| `node tools/brew.mjs <room>` | Which shader a first visitor is waiting for, each one timed |
| `node tools/flash.mjs <room> --show` | Films the opening of a visit and finds black or white flashes that nobody meant |
| `node tools/shot.mjs rooms/tray.html --phone --do "wait 3; shot a"` | Pictures of a page while it is being used |
| `node tools/film.mjs <room>` | Films the room on its own clock into `assets/previews/` |
| `node tools/loop.mjs` | Lets the preview films dissolve into their beginning |
| `node tools/rescale.mjs <room>` | Uses a room, changes its resolution in the middle of it and compares: nothing you drew may get lost |
| `node trailer/shots.mjs wide` / `tall` | Films the trailer's clips; `stale` lists those older than their room |
| `node trailer/render.mjs wide` / `tall` | The film in 16:9 and 9:16; `--from 18 --to 20` draws only those seconds again |
| `node trailer/web.mjs` | The light copies the website plays, `assets/trailer.mp4` and `assets/trailer-tall.mp4`, with their still pictures, and `src/film.js`, which tells the site where the button at the end of the film is. Then `node tools/build.mjs` |
| `node trailer/measure.mjs wide` / `tall` / a file | What a finished film really is: size, length, loudness and its loudest moment, silences, stretches where nothing moves, cuts, each compared with the plan. `minute` measures the long cut |
| `node trailer/shorts.mjs film` / `look` / `draw` | Twelve seconds of one room, upright, with the trailer's music: film the room, look at single pictures, write the clip to `trailer/out/shorts/` |
| `node trailer/address.mjs film` / `wall` / `look` / `draw` | The second film, "This is a web page.", 26 seconds in 16:9 and 9:16: new takes, the 32 previews as one wall, single pictures, the finished film `trailer/out/address-wide.mp4` and `-tall.mp4`. Its music: `node trailer/address-score.mjs` |
| `node trailer/minute.mjs film` / `wall` / `look` / `draw` / `again` / `sound` / `send` | The long 16:9 cut of it: 64 seconds, all 32 rooms in full size, one pointer through the whole film, 2560 x 1440 at 60 pictures a second. `film full` takes the rooms with picture and sound, `node trailer/minute-score.mjs full` makes the music from the same plan, `draw full` writes `trailer/out/minute-full.mp4`, `again full 22-24,38-40` draws only these seconds anew, `sound full` puts new music under it without drawing it again, `send` a 1080p copy under 30 MB. The thinking behind it: `trailer/TREATMENT-minute.md` |

Filming never misses a frame: with `?cap` in the address a room only moves when it is told to, one sixtieth of a second at a time, with fixed random numbers.

## Motion starts by itself

On a Mac, on Windows, on an iPhone and on Android every page moves without being asked, whatever the system says about motion. "Reduce motion" on every page calms it down and is remembered.

- The homepage walks through the rooms alone after a few seconds. A touch, a key, the wheel or the mouse takes over; seven seconds later it goes on. `?stay` in the address switches that off for tests.
- `src/engine/alive.js`: a phone that refuses silent films (Low Power Mode, data saver) starts them at the first touch, and a page that lost its graphics in the background loads again when somebody looks at it.
- An iPhone shares its tilt and shake only after the visitor has agreed. No website can skip that, so RAYLEIGH has a button and ASTRAY asks at the first touch.

## Photographs and flight films

Made on Higgsfield on 23 December 2026 for 180 credits: 20 pictures with GPT Image 2.6 (2 each) and 8 films with Kling 4.5 (5 for a small draft, 12.50 for the finished film made from it). X-RAY opens with the photographed ninjas and FORAY with the filmed flight; a button in each room shows the version computed in 3D.

| | |
|---|---|
| `higgsfield/shots.mjs` | The shot list: every prompt, size and model |
| `node higgsfield/generate.mjs` | What is still missing and what it would cost. **Free. With `--go` it spends credits**, so ask before; `films --draft --go` makes the cheap drafts first, one id with `--force` makes that picture again |
| `node higgsfield/optimize.mjs` | From `higgsfield/renders/` to `assets/photo/`, and the list `src/photos.js`. Free, runs by itself after `generate` |
| `higgsfield/darkroom.mjs` | Lays person, mask and X-ray of one ninja exactly on top of each other and makes the wall one even colour |
| `higgsfield/cast.mjs` | The four ninjas, measured: eyes, traced eyelids, which part of the picture is shown. Belongs to exactly these four portraits |
| `node higgsfield/flow.mjs` | Measures how fast each spot of each film flies past, for the movement between two film pictures. Again only when a film changes |
| `src/rooms/foray/takes.js` | By hand: the point each film flies to, and the colour behind the words in each place |

With `?live` FORAY starts with the 3D flight. On a slow or metered connection it does that by itself: the films weigh 31 MB for one whole flight (9 MB upright), the 3D version a third of one.

## Publishing

The site is at https://ruibinray.github.io/Ray32/ and every push to `main` publishes it (Settings, Pages: deploy from the branch `main`). For another address:

1. Put the public address into `tools/site.json` (`{ "url": "https://…/" }`), then `node tools/pages.mjs` and `node tools/home.mjs`: share cards need full addresses.
2. `node tools/build.mjs`
3. Upload everything except `node_modules/`, `trailer/out/`, `blender/out/` and `higgsfield/renders/`.

With the address known, `node trailer/render.mjs wide --from 47 --to 52` and the same for `tall` also write it on the last card of the film; `node trailer/web.mjs` then makes the site's copies again. Post the film anywhere else only after that: without the address nobody finds the rooms.
