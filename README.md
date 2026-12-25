# RAY[32]

Thirty-two things AI can do with a website. Every one of them has Ray in it.

Each room is a real word with R-A-Y inside, and the room does what its word says: X-RAY, FORAY, FRAY, RAYGUN … HOORAY. They are counted like an array, 0 to 31, and stand in the order of the spectrum, because the A in RAY is a prism: one white ray goes in, everything comes out. The homepage is the walk through that light: into the prism, through 32 coloured halls with a film of every room on the wall, down to the whole list in one line.

```
node tools/serve.mjs          → http://localhost:4187/
```

Plain HTML, CSS and ES modules. three.js for the rooms that hold models, everything else talks to the browser directly (WebGL2, Canvas 2D, WebAudio, SVG). The rooms are drawn live, and every sound is worked out while you listen. What was made beforehand, by scripts in this folder: the light in the halls, the town and the snow globe and the first stages of the lamp (Blender), the photographed ninjas in X-RAY (Higgsfield), and the films of the rooms that hang in the halls.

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
| `src/engine/` | What all rooms share: the clock, pointer and autopilot (`stage.js`), WebGL (`gl.js`), three.js (`three.js`), sound (`audio.js`), the frame (`frame.js`), handing over a saved picture (`save.js`), what older iPhones lack (`older.js`) |
| `src/rooms/`, `css/rooms/`, `src/notes/` | One script, one style sheet and one note per room. FORAY has a folder more: a file for every place, `kit.js` for what they share, and `thread.js` with `sums.js` for the numbers that a second thread works out |
| `src/home.js`, `src/home/` | The homepage: prism, halls, rolling words, list. `plain.js` is the same walk for a browser without 3D graphics |
| `src/first.json` | The first view of every room, twice, 48 pixels wide. It stands there out of focus until the room itself is ready |
| `src/home/tiny.js` | The 32 pictures of the walk in one, 32 x 20 points each, 4 KB together. Each hangs on its wall out of focus until the picture itself has arrived, so a slow line never shows a dark box. Written by `tools/home.mjs` |
| `blender/` | The scripts that model and light the halls, the town, the snow globe and the lamp (Blender 5.3, never opened by hand) |
| `trailer/` | The films: `TREATMENT.md`, `timeline.mjs`, the score, the clips, the renderer, and `shorts.mjs` for the upright clips of single rooms |
| `higgsfield/` | The photographs in X-RAY: shot list, generator, darkroom, converter. See below |
| `PLAN.md` | The idea and the contract every room was built to |

`rooms/*.html` and parts of `index.html` are written by tools. After changing `src/data.js` or a note, run `node tools/pages.mjs` and `node tools/home.mjs`.

## Tools

| Command | What it does |
|---|---|
| `node tools/serve.mjs [port] [--dist]` | Dev server; bundles `src/` on every request. `--dist` serves the built site the way GitHub Pages would |
| `node tools/build.mjs` | Writes the finished scripts to `js/` for publishing |
| `node tools/check.mjs all --part 1/4` | Opens rooms on desktop and phone and reports errors, frame rate, contrast, text that is covered or too small, buttons that are hard to hit. `home` checks the homepage, `--size desk,laptop,windows,hd,phone,short,android,wide,small,tablet,mini,flat,big,ultra,half,fold,low` other windows (four notebooks and desktops, five phones, three tablets, two large monitors, half a phone, a phone unfolded, a phone held sideways; the measurements stand in `tools/legible.mjs`) or any other as `--size 673x780`, `--calm` with Reduce motion, `--igpu` on the slower graphics chip |
| `node tools/press.mjs all --part 1/3 --size phone` | Presses every button of a room and scrolls it through, and looks after every step: are the words still readable, is every control inside the window, does anything lie on top of it |
| `node tools/same.mjs chip --part 1/6` | Every page twice, here and as another machine draws it, compared pixel by pixel. `chip`: a stricter graphics chip, as in Macs, iPhones and many Android phones, that answers "not a number" wherever a shader asks the impossible (this is how the black box in PRAY was found; Windows never shows it). `half`: numbers as coarse as a phone may make them. `android`: a cheap phone. `dark` and `contrast`: a browser or a Windows theme that repaints pages. `fast` and `slow`: 120 pictures a second as on new phones and MacBooks, and 30 as on an iPhone in Low Power Mode; everything has to move at the same speed. `self --against <address>`: this version against another one, for example the published one, after a change that touches everything |
| `node tools/edge.mjs all --part 1/4` | Plays with every room and looks for a dark box with a hard edge behind the words |
| `node tools/cost.mjs <room>` | How long the graphics card draws one picture, the packed site against the preview in turns. Tells more than pictures per second when other programs are running |
| `node tools/limits.mjs iphone` / `android` / `old` / `letters` / `blind` / `coarse` / `saver` / `lost` | The whole site in a browser that is missing something: what an iPhone cannot do, a cheap Android phone, iOS 15.4, a font server that never answers, no 3D graphics, graphics that can only draw coarse pictures, a phone that saves power and starts no film, graphics that are taken away. `--sheet x.jpg` lays every page out as a picture |
| `node tools/word.mjs` | The giant word on the homepage, through all 32 rooms and back, in six windows: no letter stays behind, none lies on a picture |
| `node tools/black.mjs` | Scrolls the whole homepage down and up in small steps and complains about black where no black belongs; `--end` only the way from the last hall into the list, `--flat` the walk without 3D graphics, `--calm` with Reduce motion on, `--sheet x.jpg` as pictures. `--late` holds back every picture for the walls and compares what hangs in each of the 32 halls with the picture that belongs there, before it has come and after, and at last the film at the end of the page, whose frame has to keep the shape of its film also while a phone is turned (`--film` only that). Its sizes `iphone` and `droid` are phones whose address bar has slid away |
| `node tools/slow.mjs all --part 1/6 --phone --port 4188` | Opens every page with an empty cache at the speed of a poor mobile connection and photographs it with the first paint, as soon as the room has come up, and later. What is black early and not black in the end is a hole. Says how long the first picture and the room take, and how much had to come |
| `node tools/touch.mjs all --part 1/2` | What a browser adds of its own when somebody touches the page: a grey box over everything that answers, zooming in after two taps, selected words. And does every button show that it is pressed |
| `node tools/type.mjs` | The keyboard of a phone takes half of the window: is the field still in sight, does what is typed arrive, does everything stand where it stood afterwards. 15 checks |
| `node tools/sound.mjs` | The sound rests while nobody looks, comes back after a call, goes on in the next room, also by an iPhone's rules |
| `node tools/save.mjs` | The three pictures somebody can take home are still there when an iPhone has asked its question |
| `node tools/back.mjs --phone --port 4188` | The ways back to the homepage: from a room into its hall or into the list, and loading the page again in a hall, in the list, at the film and at the start. Does the window have the light of that place from the first paint on, and do you stand where you stood. `--speed 1.6` on a slow line, `--only list` only some of them |
| `node tools/pace.mjs all --part 1/2 --phone` | A browser that draws only 30 pictures a second, like an iPhone in Low Power Mode: does every room stay as sharp as it was? `--late 3`: power saving begins in the middle. `--load 40`: something else keeps the graphics card busy, and now the resolution has to go down. `--igpu --size 2560x1440`: the slow chip with a large window |
| `node tools/slit.mjs all --part 1/3 --phone` | From the homepage into every room and back: does the slit of light between two pages open every time, and without standing still while the room starts up behind it |
| `node tools/turn.mjs all --part 1/2` | Turns the phone, lets its address bar come and go, drags the edge of the window: is there ever a frame without a picture, and do you still stand where you stood |
| `node tools/notch.mjs all --part 1/2 --sheet x.jpg` | An iPhone held sideways: does a word or a button lie under the camera, in a round corner or on its neighbour |
| `node tools/apart.mjs all --part 1/4` | Every page in 52 windows, from a small phone to a large monitor, upright, sideways, unfolded and with only half of the screen: do two things touch each other. `--read` also measures whether every word can be read in all of them, `--only "673x780 568x265"` takes other windows. On the homepage it also works out how far above the first sentence the beam of light passes when it is at its steepest |
| `node tools/watch.mjs all --part 1/4` | Stays in every room for half a minute and measures again and again: is there a moment when the title, the menu or a button cannot be read? `--phone`, `--for 60`, `--sheet x.jpg` with a picture of each such moment |
| `node tools/cover.mjs <room>` | Takes the first view of a room again (`src/first.json`) and writes the pages. Needed when a room begins differently than before |
| `node tools/boot.mjs <room>` | A first visit with an empty shader cache: when is it ready, how long does it freeze |
| `node tools/hands.mjs` | Uses the rooms the way a visitor would: keys, own pictures, camera, a tilted and shaken phone, copying, links, sound, the remembered switches. 34 checks |
| `node tools/auto.mjs --as mac,windows,iphone,android` | Opens every page as four devices whose system asks for less motion, and watches that it moves anyway. Slow by nature: `--part 1/3` runs a third, `--base` tests a published address |
| `node tools/first.mjs <room> --times 3` | The same first visit up close: when the first picture is there, for how long the picture stands still in its first five seconds and which shaders were compiled too late. `--times 3` keeps the best of three visits, because whatever else the computer is doing counts as well; `--after home` comes from the homepage, `--base` tests a published address |
| `node tools/brew.mjs <room>` | Which shader a first visitor is waiting for, each one timed |
| `node tools/flash.mjs <room> --show` | Films the opening of a visit and finds black or white flashes that nobody meant |
| `node tools/shot.mjs rooms/tray.html --phone --do "wait 3; shot a"` | Pictures of a page while it is being used |
| `node tools/film.mjs <room>` | Films the room on its own clock into `assets/previews/` |
| `node tools/loop.mjs` | Lets the preview films dissolve into their beginning |
| `node tools/rescale.mjs <room>` | Uses a room, changes its resolution in the middle of it and compares: nothing you drew may get lost |
| `node tools/foray-look.mjs <name> 1.7 6.0`, `foray-live.mjs`, `foray-bake.mjs`, `foray-desk.mjs` | FORAY only: stills from any point of the flight (0 is the desk, 7 the northern lights); speed, first picture and smoothness; the light that is worked out beforehand; the postcards over the desk and the picture on the laptop |
| `node trailer/shots.mjs wide` / `tall` | Films the trailer's clips; `stale` lists those older than their room |
| `node trailer/render.mjs wide` / `tall` | The film in 16:9 and 9:16; `--from 18 --to 20` draws only those seconds again |
| `node trailer/web.mjs` | The light copies the website plays, `assets/trailer.mp4` and `assets/trailer-tall.mp4`, with their still pictures, and `src/film.js`, which tells the site where the button at the end of the film is. Then `node tools/build.mjs` |
| `node trailer/measure.mjs wide` / `tall` / a file | What a finished film really is: size, length, loudness and its loudest moment, silences, stretches where nothing moves, cuts, each compared with the plan. `minute` measures the long cut |
| `node trailer/shorts.mjs film` / `look` / `draw` | Twelve seconds of one room, upright, with the trailer's music: film the room, look at single pictures, write the clip to `trailer/out/shorts/` |
| `node trailer/address.mjs film` / `wall` / `look` / `draw` | The second film, "This is a web page.", 26 seconds in 16:9 and 9:16: new takes, the 32 previews as one wall, single pictures, the finished film `trailer/out/address-wide.mp4` and `-tall.mp4`. Its music: `node trailer/address-score.mjs` |
| `node trailer/minute.mjs film` / `wall` / `look` / `draw` / `again` / `sound` / `send` | The long 16:9 cut of it: 64 seconds, all 32 rooms in full size, one pointer through the whole film, 2560 x 1440 at 60 pictures a second. `film full` takes the rooms with picture and sound, `node trailer/minute-score.mjs full` makes the music from the same plan, `draw full` writes `trailer/out/minute-full.mp4`, `again full 22-24,38-40` draws only these seconds anew, `sound full` puts new music under it without drawing it again, `send` a 1080p copy under 30 MB. The thinking behind it: `trailer/TREATMENT-minute.md` |

A room that has changed hangs in more places than its own page. Renew them in this order: `node tools/cover.mjs <room>` (what stands there before it is ready), `node tools/film.mjs <room>` and `node tools/loop.mjs <room>` (the homepage), `node trailer/shots.mjs wide <room> flight prism` and the same with `tall` (its clip and the corridor), `node trailer/render.mjs`, `node trailer/web.mjs`, then the two later films with `film`, `wall` and `draw` or `again`. For FORAY take the postcards and the laptop first: `node tools/foray-desk.mjs cards screen`.

Filming never misses a frame: with `?cap` in the address a room only moves when it is told to, one sixtieth of a second at a time, with fixed random numbers.

## Motion starts by itself

On a Mac, on Windows, on an iPhone and on Android every page moves without being asked, whatever the system says about motion. "Reduce motion" on every page calms it down and is remembered.

- The homepage walks through the rooms alone after a few seconds. A touch, a key, the wheel or the mouse takes over; seven seconds later it goes on. `?stay` in the address switches that off for tests.
- `src/engine/alive.js`: a phone that refuses silent films (Low Power Mode, data saver) starts them at the first touch, and a page that lost its graphics in the background loads again when somebody looks at it.
- An iPhone shares its tilt and shake only after the visitor has agreed. No website can skip that, so RAYLEIGH has a button and ASTRAY asks at the first touch.

## Never a black page

- **Not a number.** The angle of a point without a direction, the root or the power of a negative number: the language of the shaders leaves open what that is. Windows says 0, a Mac, an iPhone and many Android phones may say "not a number", and the glow spreads one such pixel into a black box. In PRAY it covered the lantern and up to 28 percent of the window, on every machine but the one it was built on. Now `src/engine/gl.js` gives every shader of the site, those of three.js included, functions that are defined everywhere, and lets nothing out that is not a number. After any change to a shader: `node tools/same.mjs chip <room>`.
- **A quiet place behind the words is no box.** In PORTRAY the sand made room for the title in a rectangle with a sharp edge, and as soon as much of it was in the air there were two dark boxes. Let the finished colour fade softly and unevenly instead; `node tools/edge.mjs` looks for edges.
- **A browser that repaints pages.** Android's forced dark mode made the homepage's list black with unreadable titles, a contrast theme of Windows turned DEFRAY black. `color-scheme: only light` and `forced-color-adjust: none` in `css/site.css` keep the colours that were measured against each picture; the panel "How it works" follows the visitor's theme.
- The walk ends in the light behind the last door (`src/home/enfilade.js`). The page scrolls on after that, the camera does not: it once went through the wall of light into nothing, and nothing is black. For more than a screen of scrolling a black box lay over everything.
- A phone's window grows when its address bar slides away. The picture on the homepage is as tall as the window ever gets (`100vh`), the words and buttons keep to the part that is always there (`100svh`); `--bar` is what lies between. When the picture was only `100svh` tall, a black bar lay across the foot of every hall on every phone. Rooms that scroll do the same, except RAYTRACE: its labels hang on the picture, so that stays `100svh` and the page goes on below it in the same colour.
- What a browser draws around the page takes the colour of the hall you are in (`tint` in `src/home.js`).
- A canvas is empty from the moment its size changes until something is drawn on it. So nobody changes it when the window does, only right before the next picture (`src/engine/stage.js`). Whoever has a second canvas has to do the same.
- The homepage counts its way in windows. When the window changes, `keep` in `src/home.js` puts you back into the room you were in; RAYTRACE and FORAY do it too. A rule for the height of the window (`max-height`) must not switch while somebody scrolls: tie it to the picture.
- An iPhone held sideways has its camera over the page. `--side` is the margin left and right, clear of it, `--edge` the one above and below, `--notch` the difference; in scripts `notch()`. Without a camera there they are the same.
- Every page has its first picture with its first paint. A room lies out of focus behind its words until it is drawn (`css/site.css`, the class `lit` on the page). The homepage begins with its word as plain shapes (`dawn` in `tools/home.mjs`), in the place, the size and the greys of the first picture that `src/home/prism.js` draws, so the drawn one comes up over it and nothing moves.
- Whoever comes back to the homepage is in the light of the place they come to, from the first paint on: a few lines in the head of the page (`back` in `tools/home.mjs`) read the room from the address, or, when the page is loaded again, the colour that it wrote down when it was left. The length of the walk stands in the page as well (`src/home/way.js`). When only the script gave it its length, the browser put you back too early, and somebody who loaded the page again in PRAY's hall found themselves in the list at the end.
- The letters come from Google Fonts. If they are not there after 900 milliseconds, the page goes on without them and takes them over when they arrive.
- The walk needs WebGL 2. Without it, `src/home/plain.js` walks past flat pictures, and a room says in one sentence what is missing and shows its film.
- A phone may take the graphics away from a page in the background. The page loads again when somebody looks at it, and if that happens twice in a row it goes on without them.
- A phone that saves power starts no film before the first touch and has no picture of it either. A film counts only once it has really shown something; until then a still hangs in its place (`assets/previews/*.jpg` on the homepage, `assets/grayscale/*.webp` in GRAYSCALE, taken by `node tools/grayscale-stills.mjs`).
- Rooms that calculate with 32-bit textures use 16 bits where a phone cannot blend or smooth the larger ones (`src/engine/gl.js`). Places and speeds need all 32: in 16 the cloth in RAYON was gone and the sand in PORTRAY stood still like a wall. Where a cheap Android phone cannot draw into 32-bit textures, `format: 'exact'` keeps the same bits as whole numbers, which every card can draw into. A card that can only draw coarse pictures counts as none, and the film runs.
- The scripts and styles are written for Safari 15 and Chrome 94 and everything after them (`tools/target.mjs`). esbuild turns newer language into older, but not the style sheets: no rules inside rules there (an iPhone reads them only since iOS 16.5 and drops everything up to the next semicolon), every `color-mix()` has a second colour under `@supports not`, every mask stands there twice, first as `-webkit-mask` (an Android 7 phone stays on Chrome 119, which knows no other), and heights hang on `--sure` in `css/site.css`, which falls back to `vh` where `svh` is unknown. A picture that serves as a mask is transparent where it cuts, because older browsers cannot cut by brightness. `node tools/limits.mjs old` checks all of it. `src/engine/older.js` brings rounded boxes on a canvas and unpacking to browsers without them.

## What a phone does on its own

- **A box over whatever is touched.** An iPhone lays a dark grey, see-through box over everything that answers to a tap, Chrome on Android a blue-grey one over everything that has the hand cursor. In PRAY, in the halls of the homepage, in DEFRAY and CATHODE RAY that is the whole picture, so with every touch a box lay over the entire screen. `-webkit-tap-highlight-color: transparent` in `css/site.css` turns it off, and what can be pressed shows it itself (`:active`; an iPhone shows that only while the page listens to `touchstart`, in `src/engine/frame.js`). In the same place: no zooming in after two quick taps, no selecting of words with a long touch on a picture, no numbers turned into telephone links. `node tools/touch.mjs` looks for all of it.
- **The keyboard takes half of the window.** In browsers inside other apps, in Firefox and on older Android phones the window itself becomes lower, 390 x 360 for example. That is as low as a phone held sideways, but as narrow as one held upright: a rule that asks only for the height is wrong there. Up to 540 pixels of width a window counts as a phone held upright, however low it is, and while somebody types the title makes room (`css/site.css`). `node tools/type.mjs` types in every room that has a field, `node tools/check.mjs all --size half` looks at all rooms in half a window, as when a second app has the rest.
- **Between a phone and a computer lie forty other windows.** A folding phone opened up (673 x 780), a tablet upright, a small phone held sideways under the bars of its browser (568 x 265): a rule made for 390 pixels and one made for 1440 meet there. SPRAY showed two of its eight cans on a folding phone, because their row always began at the same pixel. A row asks how much room there is (`seat` in `src/rooms/spray.js`). In very low windows and in half a window the title shrinks to one line and gives the picture its place (`css/site.css`). And a layout takes back what the one before it has set: a class left over from a low window pushed ARRAY's code over the title when the phone was unfolded. `node tools/apart.mjs` opens every page in 52 windows and complains when two things stand less than four pixels apart.
- **720 pixels of width is not always a phone held upright.** Small phones held sideways are 541 to 720 wide. Every rule that said "up to 720" and meant upright laid DEFRAY's slider over the phone and FRAY's buttons over the wool there. The shape decides as well: `upright(w, h)` in `src/engine/math.js`, `side` in `src/rooms/defray.js`, `(max-width: 540px), (max-width: 720px) and (orientation: portrait)` in a style sheet.
- **On a phone held sideways the middle belongs to the exhibit.** Under the bars of its browser it has 265 to 340 pixels of height. A row of buttons across the picture hid the lantern in PRAY, the eye in PORTRAY and the globe in ELECTRIC RAY, TRAY's town was as small as a stamp, and no check said so, because no word lay on another. There the controls stand on the right under the menu, one below the other or two and two, and the picture steps aside for them where it has to (`(min-width: 541px) and (max-height: 480px)` in the style sheets of these rooms). Look at all rooms in one such window side by side: what is missing or tiny is seen at once, and by nothing else.
- **Words beside an exhibit have to know where the title begins.** RAYTRACE's figures stood at a fifth of the window's height. On a notebook with 768 lines they ran into the name of the room, in the sixth of its eight stages, where no sweep had looked. `above()` in `src/rooms/raytrace.js` measures the title and moves them up or leaves a paragraph out; the names of the lamp's parts ask the title, the menu and the next link the same way. In MORAY the ground under the cat ran through the word "Next" on the same notebooks, from the second drawing on: the rule asked where a line begins, not where it ends. Walk through all stages of a room in a low window, not only through its opening: `node tools/watch.mjs all --size 1366x657m` stays in it, `node tools/press.mjs all --size 1366x657m` presses every button there (and `--size 1280x577m`).
- **Safari has no `filter` on a canvas.** It draws on without a word: the shadow of the leaves on FRAY's table had hard edges on every Mac and iPhone. `soften` in `src/rooms/fray.js` makes a picture small and large again, which every browser can. `node tools/limits.mjs iphone` takes the function away, too.
- **What was chosen by the window has to follow when the phone is turned.** X-RAY picks upright or wide photographs. It did so once, at the start; turned to the side, the upright picture was stretched over the width, and "Next" stood on a black robe. Now it fetches the other photographs, moves the figure to where no words are, and where a robe still reaches under a word the shader lets it go up in red smoke (`uKeep` in `src/rooms/x-ray.js`).
- **A room that changes by itself wants to be watched.** RAY FLORET's sun set behind the title, SUNRAY's clock was white in front of white clouds in some hours of the day: each looked right at the moment a test looked. The sun now keeps out from behind the words, SUNRAY asks the sky behind each word for its colour, and it asks for the weakest spot, not for the average: a few white clouds had put a black clock on a dark sky. ASTRAY's title lost itself every fifteen seconds in a white door frame, on short phones only: the shade behind it was given in percent of the window, the words are as tall on a short phone as on a long one, so the shade is now given in pixels. `node tools/watch.mjs` stays for a while.
- **Nothing bright runs through a sentence.** In wide, low windows, so on every phone held sideways and on most notebooks, the homepage's beam of light went straight through "Thirty-two things AI can do with a website". The word RAY now stands as far to the left as it takes for the beam to pass above it. The style sheet works that out (`#dawn` in `css/home.css`), so that it holds from the first paint, and the drawn picture reads its place from there: with two places that decide, the word would jump while the page loads. "Walk in" has a ground of its own, because the colours run through under it.
- **A field that takes the keyboard by itself hides the way on.** CATHODE RAY put the cursor into its monitor as soon as it was ready. On half a phone screen the page took that for somebody typing and cleared the title and the next room away. Only a device with a mouse gets the cursor without asking; a phone waits for a tap.
- **Sound needs a finger that has gone up.** An iPhone lets a page sound only while a touch ends, a click or a key is being handled, not when the finger comes down. `src/engine/audio.js` asks at each of these moments, or the sound somebody switched on in one room would stay silent in the next. It rests while nobody looks at the page, except for the beat in ARRAY, and comes back after a call or a locked screen, which take it away for good otherwise. `node tools/sound.mjs` plays by an iPhone's rules.
- **A saved picture is fetched late.** An iPhone asks before it downloads and takes the picture only after the answer. `saveFile` in `src/engine/save.js` keeps it for two minutes; taken back right after the click, there was nothing left to save. `node tools/save.mjs`.

## Smooth from the first moment

A first visit is the hardest: nothing is in any cache yet. Four things made the picture stand still for up to a second, and all of them belong behind the first view that is out of focus, not into the moment a room comes up.

- **Never ask the graphics card in the middle of things.** A question such as `getShaderParameter`, `getProgramParameter` or `readPixels` waits until everything sent before is done. What the page knows itself it writes down (the kind of each shader, in `src/engine/gl.js`). three.js asks after every shader whether it is in order; here it does so only with `?errors` in the address.
- **The first drawing with a shader takes its time**, a tenth to a third of a second. So the canvas is seen as soon as two pictures in a row were finished without a wait (`settled()` in `src/engine/stage.js`), and until then the next picture goes out only when the last one is done.
- **Chrome builds small programs of its own** for whatever a page shows: a colour gradient, a mask, a blur, a ring inside a rounded corner. The first time after an update each costs 0.1 to 0.6 seconds on Windows. An effect that only comes later is therefore painted once behind the first view, next to invisible: the waiting sheet in RESPRAY, the coloured patches in RAY FLORET, all four looks of DEFRAY (`steady()` in `stage.js`). RAYTRACE's progress line starts a hair above zero for the same reason. A gradient nobody can tell from a plain colour is better a plain colour.
- **Between two pages a slit of light opens** (`@view-transition` in `css/site.css`). It asks for two things. Chrome wants to know whether a page has one before it has applied the styles, so the last line in every head makes it apply them (`SLIT` in `tools/pages.mjs`): of twenty ways between two pages two had the slit without that line, and all twenty have it now. And a room begins its work only once the slit is open (`start` in `src/engine/frame.js`), otherwise it stood still for up to a second in the middle of it.
- **What never changes lies in a layer of its own** when something beside it changes all the time, such as the ticks around the knobs in ARRAY.
- **Thirty pictures a second may be all the device wants.** `Stage` lowers the resolution when a room is too much for a machine, and it took every gap over 21 ms for a sign of that. An iPhone in Low Power Mode gives out 30 pictures a second however little there is to do: 16 of 17 rooms went down to half their sharpness there, for nothing. Now the stage listens how often the device asks for a picture while the room is still loading, and that is its yardstick. When somebody turns power saving on later, eight pictures are weighed before anything changes, and if two steps down made nothing quicker the full resolution comes back (`node tools/pace.mjs`).
- **Count time, never pictures.** An iPhone Pro draws 120 pictures a second, the same phone in Low Power Mode 30. What moves on "a little with every picture" runs four times as fast on one as on the other, and a memory of 24 pictures lasts 0.4 seconds on one screen and 0.2 on the next: in FLOAT32ARRAY the last three rows of the network stood still on fast screens for as long as somebody drew. `node tools/same.mjs fast` and `slow` compare 120 and 30 with 60.

## Photographs

X-RAY opens with four photographed ninjas, twelve pictures made on Higgsfield with GPT Image 2.6 (2 credits each) on 23 December 2026. A button in the room shows the version computed in 3D. They are the only pictures on the site that a model made; FORAY, like every other room, is drawn live.

| | |
|---|---|
| `higgsfield/shots.mjs` | The shot list: every prompt, size and model |
| `node higgsfield/generate.mjs` | What is still missing and what it would cost. **Free. With `--go` it spends credits**, so ask before; one id with `--force` makes that picture again |
| `node higgsfield/optimize.mjs` | From `higgsfield/renders/` to `assets/photo/`, and the list `src/photos.js`. Free, runs by itself after `generate` |
| `higgsfield/darkroom.mjs` | Lays person, mask and X-ray of one ninja exactly on top of each other and makes the wall one even colour |
| `higgsfield/cast.mjs` | The four ninjas, measured: eyes, traced eyelids, which part of the picture is shown. Belongs to exactly these four portraits |

## Publishing

The site is at https://ruibinray.github.io/Ray32/ and every push to `main` publishes it (Settings, Pages: deploy from the branch `main`). GitHub lets a browser keep every file for ten minutes without asking again. So that a page of today never meets a style or a script of yesterday, every page names them with a mark made of their contents (`site.css?v=1a2b3c4d`, `tools/mark.mjs`): run `node tools/build.mjs` last, right before the commit. For another address:

1. Put the public address into `tools/site.json` (`{ "url": "https://…/" }`), then `node tools/pages.mjs` and `node tools/home.mjs`: share cards need full addresses.
2. `node tools/build.mjs`
3. Upload everything except `node_modules/`, `trailer/out/`, `blender/out/` and `higgsfield/renders/`.

With the address known, `node trailer/render.mjs wide --from 47 --to 52` and the same for `tall` also write it on the last card of the film; `node trailer/web.mjs` then makes the site's copies again. Post the film anywhere else only after that: without the address nobody finds the rooms.
