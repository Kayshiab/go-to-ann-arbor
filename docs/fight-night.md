# Fight Night at the Big House

EECS 498 AASE, Hackathon 3: a feature for Go To Ann Arbor.

## The pitch

At night, Michigan Stadium hosts a live fight. You drive or walk there, see the lights and hear the
crowd from outside, go down to the field, watch the fighters make their entrances, then step into the
ring yourself and fight for the belt.

This is a **mini game** with **NPCs**, two of the feature kinds the hackathon lists.

## What the game already gives us

- **The Big House** (`Web/js/stadium-shape.js`, `landmarks.js`): the bowl, the field 15 m down, the rows
  of seats and the walls. The player can already walk onto the field and up the rows.
- **People** (`pedestrians.js`, `pedestrian-system.js`, `PersonRig` in `controllers.js`): bodies and rigs
  that walk, sit and swing, drawn as instances.
- **Getting in and out** (`main.js` `getInOrOut`, the F key): used here to step into the ring.
- **The game clock** (`game-clock.js`) and the sound system (`audio-*.js`).

What is missing: no crowd in the stadium, no ring, and no fighting moves.

## How it is built: in layers

Each layer works on its own and is committed and pushed before the next starts, so the pull request
always holds something that works.

### Layer 1: The arena

- A ring at center field: four posts, three ropes a side, canvas, apron and steps.
- An entrance ramp from the tunnel to the ring, with a stage and arch at the tunnel end.
- Lights: spotlights on the ring, colored wash lights, and a glow over the bowl you can see from across town.
- A "FIGHT NIGHT – LIVE" banner on the scoreboard.
- **Done when:** you walk into the stadium and the arena is there, with no drop in frame rate.

### Layer 2: The crowd (5,000)

- **Where they sit:** the lower bowl along both sidelines, closest to the ring, plus folding-chair rows on
  the field around the ring (ringside). The end zones and upper deck stay empty, as at a real fight night.
- **How they are drawn:** full people as instances, as the town's walkers are.
- **Look:** mixed shirt colors, some maize and blue, so it doesn't look copy-pasted.
- **Reactions:** fans sway in place, stand and raise their arms at big moments (entrances, knockdowns,
  the finish), then sit back down.
- **Sound:** steady crowd noise that swells at the peaks.
- **Size in one place:** `CROWD_SIZE = 5000` at the top of the file, to try more or fewer.
- **Done when:** the sideline sections look full from the field and the frame rate barely moves.

### Layer 3: The show (NPC fighters)

- Two original fighters (no real wrestlers or fighters), each with a name and their own colors.
- Entrances: each walks down the ramp under spotlights, with pyro bursts and their name on screen.
- An exhibition match between them: circling, punches, kicks, a knockdown, and a referee's count.
- **Done when:** you can sit in the stands and watch a whole bout from start to finish.

### Layer 4: You fight (the mini game)

- Walk up the steps and press F to enter the ring.
- Moves: punch, kick, block, grapple/throw, and bounce off the ropes.
- Health and stamina bars, a referee's 10-count on a knockdown, and three rounds.
- Opponent AI at easy, medium and hard.
- **Done when:** you can win and lose a full match.

### Layer 5: The event

- A schedule on the game clock: doors open at dusk, the main event at 9 PM. "Now in Ann Arbor" uses the
  real time.
- A minimap marker, and a "Fight Night tonight" message when you are near the stadium.
- A championship belt for winning, shown on your character.
- A fight card: three opponents in a row, the champion last.

## Risks

1. **Fighting moves.** The person rigs only walk and sit, so every punch and throw is posed in code.
   Start with three moves; add more only once those look right.
2. **Speed.** The game is tuned for phones and the Xbox (`device-tier.js`). Test the frame rate after
   every layer, and scale the crowd with the device tier if needed.
3. **Time.** Layers 1–3 are the plan for the deadline; 4 and 5 are the stretch. Whatever is not done
   goes under "Next steps" below.

## Testing

- Run `python3 -m http.server 8000 -d Web` and open `localhost:8000` in Chrome.
- After each layer: go to the stadium on foot and by car, by day and by night, check the console for
  errors, and watch the frame rate with the crowd in view.

## Layer 3 implementation and checks

`fight-night-show.js` stages Mara “Copper Comet” Vale (copper) and Ion “Blue Shift” Reed (cyan),
with a referee, colored gloves and outfits, ramp entrances, a moving fake spotlight, instanced sparks,
and a camera-facing name/count/result card. The crowd now reacts to the show instead of a demo timer.

`fight-night-timeline.js` defines a 168-second exhibition: two entrances, circling, jabs/crosses/front
kicks, a knockdown and eight-count recovery, a rally, a second knockdown and ten-count, a winner's
celebration, exits, and a short interval before restarting. It uses `main.js`'s gameplay `elapsed`
clock; lighting presets freeze `gameTime()`, so using that clock would freeze the bout at night.

The shared rig accepts optional separate foot targets, an outfit color, and a backpack toggle. Existing callers
keep their current poses and palette. The show adds no real lights or fighter shadows, updates world
matrices explicitly, and stops posing distant fighters. Its canvas texture is released with its material.

Validation on December 17, 2026:

- `node --test tests/fight-night-timeline.test.mjs`: three tests passed, covering every state boundary,
  large time jumps, repeat-loop event keys, and fractional frames across three bouts.
- JavaScript syntax and `git diff --check` passed. A direct rig check confirmed that equivalent separate
  feet preserve the legacy pose exactly, and 100 intermediate kick poses have finite bone transforms.
- Local in-app browser, light tier, clear weather, night, close stadium camera: two consecutive
  five-second requestAnimationFrame samples measured **33.2 fps show off / 33.1 fps show on**.
  An isolated arena/crowd scene measured **60.0 / 60.0 fps**. These are different from the prior
  Chrome baseline and should not be compared as the same environment.
- Entrances, exchanges, counts, winner celebration, crowd reactions and exits were inspected in the
  scene check, and the full game progressed through the bout to its exit sequence.
- The full game loaded without console errors; the existing traffic “lane leads nowhere” warning
  remained. Day and night rendering were checked. Temporary camera edits, measurement controls,
  and the isolated scene-check page were removed before committing.

## Layer 4 implementation and checks

`fight-night-rules.js` holds the bout's rules with no drawing in them, so whole matches run in a test.
`fight-night-play.js` draws them, built the way `fishing-play.js` is: on foot within 6.5 m of the ring's
middle (the ramp's top, the apron or the floor round it) F offers **Fight**, and the exhibition stands down
(`holdShow`) until the player leaves, then starts again from the first entrance.

- **Controls**, side-on to a ringside camera that stays on one side of the two fighters: A / D in and out
  (toward the opponent's side of the picture), W / S round them, Space / E punch, Q / C kick, Shift block
  (held), X grapple and throw, F leave. Presses are caught as they happen, so a tap shorter than a frame counts.
  On a controller the left stick moves, A punches and the left stick's click throws.
- **Moves:** punch (fast, short), kick (slower, longer reach, more damage), block (a strike does 15%, costs
  stamina), grapple/throw (beats a block, stuffed by a strike already landing), and the ropes: into them at a
  run, you bounce back toward the middle and the next blow does 1.5x.
- **Health, stamina, rounds:** each move costs stamina, which comes back when you're not swinging; tired,
  you hit softer and move slower. At no health it's a knockdown and the referee counts to ten. You get up by
  pressing Space faster than the meter drains (harder the second time, not at all the third); the opponent
  decides how long it stays down. Three 60-second rounds, 5 seconds between, then points (damage plus 15 a
  knockdown).
- **Opponents:** Easy is Blue Shift, Medium Copper Comet, Hard Sage "Nightfall" Holloway (purple), an
  original fighter met only here. Harder ones react sooner, block more, hit harder, stay down less, and
  counter-punch a missed or blocked move.
- The player's own body is posed through `p.fight` (`controllers.js` perches it on the fight's own root,
  which can lay it flat). No real lights, no fighter shadows; the bars are a small HTML overlay.

Validation on December 17, 2026:

- `node --test tests/`: nine tests passed, six of them new in `fight-night-rules.test.mjs`: picking a
  level, a simple scripted player beating Easy, a player who stands still losing by knockout at every
  level, Hard being harder than Easy for the same player, a three-round decision, and the rope bounce.
  Against that scripted player (who blocks perfectly) the wins were Easy 12/12, Medium 9/12, Hard 4/12.
- Local in-app browser, light tier, real key presses for F, A, D and Space, and the controller hook
  (`lampNativePad`) for held moves: a full **win** against Easy by knockout in round 1 (two knockdowns, the
  opponent up on 8 the first time), and a full **loss** against Hard by knockout, by day and at night.
  Leaving with F and timing out of the result screen both return the player to the ramp, with Fight
  offered again and the exhibition back on.
- Night, stadium in view: **30.0 fps** watching the exhibition, **29.6 fps** in the player's bout (worst
  frame about 50 ms both).
- Once, in a tab reloaded about nine times, the graphics device was lost ("Unknown reason") just after a
  loss; the same loss in a fresh tab ran clean, through the result screen and back to the ramp. Watch for it.

## Layer 5 implementation and checks

`fight-night-schedule.js` sets the evening on the game clock (`game-clock.js`: real Ann Arbor time under
"Now", a preset's hour otherwise): **closed** until the doors, **doors** at sunset (`lighting.js` `sunTimes`, but
by 8:30 PM at the latest, so a summer evening still has a warm-up), the **main event** from 9 PM, shut at 1 AM.
`fight-night-play.js` checks it twice a second:

- **Closed:** the stands are empty and quiet (`setCrowdOpen`), the exhibition is off, F offers nothing.
- **Doors:** fans in, the exhibition loops, and F by the ring offers **Fight**: a warm-up bout at the level you pick.
- **Main event:** F offers **Main event**, the fight card: Blue Shift, Copper Comet, then the champion
  Nightfall, in a row and in order (no choosing). Win a bout, Space brings on the next; lose, the card ends.
- **Belt:** winning the card saves `fightBelt` and puts a navy belt with a gold plate on the player's waist,
  following their hips each frame (`afterPlayer`, after `controllers.js` draws them), on foot only.
- **Message and marker:** within 330 m of the stadium a notice says what's on ("Fight Night tonight ·
  doors 5:04 PM, main event 9:00 PM", "doors are open", "main event is on"), again after you've been 520 m
  away or the phase changes. While open, the maps (`city-map.js`) show a maize-and-blue star at the stadium's
  pin, with a maize ring for the main event.

Validation on December 17, 2026:

- `node --test tests/`: 13 tests passed, four new in `fight-night-schedule.test.mjs` (a winter day through
  every phase, a summer sunset after 9 PM, a missing sunset, and the messages).
- Local in-app browser, light tier, real time 7:24 PM (sunset 5:04 PM): doors phase, the marker on the
  minimap, and the doors message on arriving 300 m from the stadium. Night button (23:00): main event, the
  card screen, D unable to skip ahead, and the whole card played with the controller hook: bout 1 won by KO,
  the screen waiting past 12 s for Space, bout 2 won by KO in round 2 after getting up from a knockdown,
  the title bout won by KO, "CHAMPION!", the belt saved and worn, and still worn after a reload. Sunny Midday:
  closed, empty stands, no exhibition, no marker, no F, and the "tonight" message.
- Night, by the ring: **32.7 fps** on the ramp, **32.2 fps** in the main event (one 67 ms frame). No new
  console errors.
- Balance: the controller-hook player, punching as fast as it could, beat Hard more easily than the Node
  tests' player did. Tuned below.

### Tuning: punch spam against Hard

Punching as fast as possible won 12 of 12 bouts against every level. Hard reacted to each swing with a
half-second guard, so against a constant flurry it only ever blocked (2,159 blocked punches and 61 of its own
blows landed in 12 bouts) while 15% chip damage wore it down; and every landed punch cancelled its move and
stunned it again. Three changes in `fight-night-rules.js`, for both fighters:

- A strike into a guard now knocks its thrower off balance for 0.35 s (no move, a gap). An opponent that
  counters (Medium sometimes, Hard always) drops its guard and punishes it. The screen says so.
- Hits in quick succession stun less each time (half each, the run reset after 0.9 s), so a flurry can't keep
  anyone helpless.
- Chip damage through a guard is 10% (was 15%), and a block costs the blocker 6 stamina (was 8).

Spam now beats Hard 2 of 12 (the careful, blocking test player 3 of 12; Easy still falls to spam, by design).
Two new tests hold this (`punching as fast as possible does not beat Hard`, and the stagger). In the game, the
same controller-hook flurry that won the title lost it: knocked down three times, out on the count in round 2.

## Next steps

- Playtest with people at the keys and tune the levels further (spam against Hard is handled; Medium
  still falls to it 11 of 12, which may be fine).
- Try a real controller (kick and block have no pad button yet) and phone touch controls.
- Watch for the graphics device loss noted under Layer 4.
- Repeat the full-bout and five-second A/B checks in Chrome on the target machine, including arrival
  on foot and by car, and check phone/Xbox tiers. The native Chrome connection was unavailable here.
