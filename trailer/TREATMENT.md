# RAY[32], the trailer

**Idea in one sentence:** Three letters stand still while the word around them, and the whole website behind them, turns into something else on every beat, so the viewer sees how far one idea and an AI can go.
**Promise on screen from the first frame:** What can AI do with a website?
**Answer at 1.5 s, when the light splits:** Thirty-two answers.
**Plays:** muted in a feed, on a phone; and with sound on the homepage.
**Spec:** 52 s, 60 frames a second, 1920 x 1080 and 1080 x 1920, 26 bars at 120 beats a minute.

## Learn from, and leave alone
- Printed type specimens that set one syllable in every size: the fixed part makes the changing part readable. Not their layouts.
- Railway departure boards: a word changes letter by letter, in place, and is never blank for long. Not the flaps, not the clatter.

## Three shapes
1. **A fixed word, everything else changes** (chosen). It is the site's own idea, and it lets a viewer read a new room in half a second because only the ends of the word are new.
2. A visitor's screen recording with a voice over it. Rejected: it explains, it does not surprise.
3. A countdown from 32 to 0. Rejected: every room would get the same second and a half, and a film at one speed is dead.

## Dials
Clock: a designed music grid. Continuity: cuts on the beat, held together by RAY and the spectrum along the bottom. Register: kinetic.
Text: the word is the hero, one short line under it says what you see. The accent colour is always the room's own.

## Arc
| from | to | what happens | sound |
|---|---|---|---|
| 0 | 4 | The prism. A line of light, then 32 colours on the third beat, then into the red | a held note, 32 glass notes up the scale |
| 4 | 8 | X-RAY. The pointer opens the mask, then a press goes through to the bone | half time, a hum when the bones show |
| 8 | 18 | Five rooms, two seconds each: water, a drawing, slime, a town, a cat | full beat, one layer more every four seconds |
| 18 | 22 | **RAYTRACE.** A sentence is typed and stands long enough to be read; then it is a sketch, a wireframe, clay, parts, a finished lamp, and the lights go out so that the lamp can throw RAY on the table | keys; the drums step back while the sentence is read, a roll while it is built, a switch, and one warm chord in the dark |
| 22 | 26 | **The long take.** FORAY: a desk, a canyon, dunes, sunflowers, a jungle, the sea, a city, the northern lights, without a cut | the drums stop; the tune goes up an octave, air at every border |
| 26 | 30 | Two rooms, two seconds each: a globe, a neural network | the beat comes back |
| 30 | 34 | Four rooms, one second each: web design, app design, code, games | the tune at full width |
| 34 | 37 | Six rooms, half a second each | a snare on every cut |
| 37 | 38 | Four rooms, a quarter each | a roll |
| 38 | 39 | RAY alone on black | nothing at all |
| 39 | 47 | **The walk through all 32 rooms, one on every eighth, every word in turn** | the drop, the loudest moment |
| 47 | 52 | All 32 words shrink into one column and RAY lines up through every one of them. The name, who did what, the way in. The click on "Go in" sends a ray across to the list, a light runs through it from there, and every word keeps its colour | one long chord, then the 32 glass notes again |

What can be counted: seconds per room. 4, 2, two of 4 that breathe, 2, 1, 1/2, 1/4, silence, then all of them.
The end answers the beginning: the 32 colours that left the prism are now 32 words in one line, and the same 32 notes light them up.
The tune is RAY in Morse code (.-. .- -.--). With one rest it is 32 sixteenths long, which is exactly two bars.

## Decisions
- DECISION: no voice. The film has to work muted, and the words are already the show.
- DECISION: every picture is the real site, stepped frame by frame on its own clock (`tools/film.mjs`), not a mock-up. Nothing is composited into a room.
- DECISION: a pointer is drawn on top wherever a hand is moving something, so that it is clear the rooms are played and not watched.
- DECISION: CRAYON runs 1.5 times as fast while the star is coloured in, RESPRAY twice and SUNRAY three times as fast. TRAY fills its town twice as fast, FORAY flies its whole route in four seconds, DEFRAY goes through its four stages in one. RAYTRACE types twice as fast, lets the sentence stand for more than a second, builds the lamp a little over three times as fast and then lets it glow at life speed. RAYMARCH is pulled up at up to three times life speed and wobbles at twice. PORTRAY and the last second of STRAY's jump run faster as well. The other clips run at life speed.
- DECISION: four seconds without a cut in the middle of the film. The flight is the one room that is a film itself, and a run of cuts is only fast if something before it was slow.
- DECISION: the neural network is in the film, because a showcase of what AI can do should show an AI thinking.
- DECISION: one second for "Web design", "App design", "Code", "Games". Two words in a place where the eye already is can be read in 0.8 s, and the film has to speed up here.
- DECISION: the last line gives credit both ways: "Ray had the idea. AI wrote the code."
- DECISION: RAYTRACE gets four seconds although every other room of its kind gets two. It shows a whole job from a sentence to a finished product, and in two seconds nobody could read the sentence.
- DECISION: a drawn pointer fades when it rests, comes back shortly before it moves and is never seen jumping. A parked arrow that teleports says "edited", and the point of the arrow is that somebody is playing.
- DECISION: the end lasts five seconds. The list, the name and the three lines are there after two, and nothing is gained by looking at them longer.
- DECISION: on the site a real link lies over the drawn button (`src/engine/reel.js`), so "Go in" goes in.
- DECISION: no address on the end card until the site has one. As soon as `tools/site.json` holds it, the card shows it.

## Facts on screen
| said | true because |
|---|---|
| Thirty-two answers / Thirty-two rooms to play in | `src/data.js` lists 32, `rooms/` holds 32 pages, `tools/check.mjs all` opens each one on a desktop and a phone |
| Ray had the idea | the brief asked for this showcase and named the ninja, the liquid, the slime, the world in a box, the world in a snow globe, app design, web design, code, product building and a hero to scroll through |
| AI wrote the code | everything in `src/`, `css/`, `tools/`, `blender/` and `trailer/` was written by Claude Opus 5.6. The libraries it stands on, three.js and Lenis, are other people's work and are credited on the homepage |
| Seven places, one take | FORAY's flight has seven worlds and no cut |

Not claimed: that anything is a first, a record or faster than anything else.

## Make it again
`node trailer/score.mjs` · `node trailer/shots.mjs wide` and `tall` (needs `node tools/serve.mjs`) · `node trailer/render.mjs wide` and `tall` (`--from 18 --to 20` draws only those seconds again) · `node trailer/measure.mjs wide` and `tall`
