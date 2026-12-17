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

### Layer 2: The crowd (10,000)

- **Where they sit:** the lower bowl along both sidelines, closest to the ring, plus folding-chair rows on
  the field around the ring (ringside). The end zones and upper deck stay empty, as at a real fight night.
- **How they are drawn:** full people as instances, as the town's walkers are.
- **Look:** mixed shirt colors, some maize and blue, so it doesn't look copy-pasted.
- **Reactions:** fans sway in place, stand and raise their arms at big moments (entrances, knockdowns,
  the finish), then sit back down.
- **Sound:** steady crowd noise that swells at the peaks.
- **Size in one place:** `CROWD_SIZE = 10000` at the top of the file, to try more or fewer.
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

## Next steps

(Filled in at the end with any layer not finished.)
