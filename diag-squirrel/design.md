# Design: Diag Squirrel

**What it is:** a way to be about the Diag, like the app's other modes (Walk, Drive, Cycle, Fly, Paddle). You're a squirrel. You run around, pick up acorns, climb trees, and bury acorns to keep them. There's **no goal, score or timer**: you collect, bury and climb as you please.

**Decided:**
- **2026-12-10:** a mode on the mode bar, not a mini-game started at the M.
- **2026-12-15:** no goal. The 10-acorn wins, their times and the saved best time are gone. It stays on the Diag, inside its invisible walls.

The code is `Web/js/acorn-play.js` (`AcornPlay`), with hooks in `main.js`, `controllers.js`, `cameras.js` and `crowd-props.js`. How it was built, step by step, is in [`implementation.md`](implementation.md).

---

## 1. Becoming a squirrel

- **Squirrel** is the 6th button on the mode bar, after Walk, Drive, Cycle, Fly and Paddle. It's also in the touch bar's list, and the gamepad bumpers cycle through it.
- Clicking it takes you to the block M in the middle of the Diag as a squirrel (`main.js` `beSquirrel()`). You're set down 3 m south of the M's centre (x 839.5, z 297.5; the M is at z 300.5), facing north toward the library (`DIAG_START`).
- **Leaving:**
  - Pick any other mode. Walk leaves you on the Diag on foot; the others go as normal.
  - Being teleported away (the map, a landmark) also turns you back into a person.
- F doesn't start or stop it. As a squirrel, F climbs (§4).

## 2. The area: invisible walls

- The walls run out to the four streets around the Diag, a few metres in from each street's centre line:

  | Side | Street | Wall |
  |---|---|---|
  | West | S State St | x 631 |
  | East | Church St | x 1126 |
  | North | N University | z 124 |
  | South | S University | z 512 |

- `start()` puts the box on the player as `p.bounds`. `controllers.js` clamps the on-foot position into it after each move, so there's no jitter at the edge. Nothing is drawn.
- Buildings inside the box keep their own collisions.

## 3. Looks and moving

- **The squirrel:** a tan cartoon squirrel with a white chest, belly, cheeks and front paws, big brown eyes, tall pink-lined ears and one big bushy plume of a tail sweeping up behind it (`buildSquirrel()`, `fluffyTail()`). It's drawn a little over life size (`SQUIRREL_SIZE` 0.45 of the model: a body about 30 cm long, about knee-high to a person when it sits up), in proportion to the people and trees. It replaces the walking person while you're one; in First-Person it's hidden.

- **Speed:** 0.6× walking, about 4.9 m/s (11 mph). It can never go past 6 m/s (13 mph, `p.speedCap`), even with a boost. The speed panel reads **Squirrel** instead of Pedestrian (`p.label`).
- **Trunks are solid at their real girth:** the squirrel stops 0.3 m from the bark (`p.solidTrunks`, `p.trunkGap`).
- **Sitting up:** stopped for about a third of a second, the squirrel sits back on its haunches. Its front paws come up to its chest, its head stays level and its tail rests up along its back.

### Cameras
V cycles the three follow views. All three are at squirrel height while you're a squirrel, and back to normal afterwards.

| View | As a squirrel | Up a trunk |
|---|---|---|
| Chase | d 1.7, h 0.9, target y -2.9 (`p.walkCam`; the camera aims 5.2 m ahead, so it's aimed low to keep the small squirrel in frame) | d 2.4, h 0.5, y -2.1, further back so the trunk doesn't fill the view |
| Low-Angle Action | `p.actionCam` side 0.35, back 1.0, y 0.15 | same |
| First-Person | eye at z -0.05, y 0.2 (`p.pov`); the model is hidden | eye pulled back off the bark, z -0.8 |

## 4. Trees and climbing

- **Which trees:** the trunks the town draws (`treeField.obstacles()`) that fall inside the walls. The City's tree survey has none on the Diag, because it's University land.
- **Trees load as you get near them**, on every device. If you become a squirrel from across town, there may be no trees yet, so the list is looked for again every second (`refreshTrees()`).
- **Starting:** within 0.5 m of a trunk's side, the F hint reads **"Climb"**. Press F.
- **On the trunk:**
  - Forward climbs up and back climbs down, at 2.5 m/s (3.5 m/s with a boost).
  - ←/→ go around the trunk, to the left and right as the camera sees it.
  - The top is 60% of the tree's height, where the canopy starts.
  - The squirrel clings head-up, belly to the bark.
- **At the top:** it turns away from the trunk and perches upright, sitting up, as if on a branch. Climbing back down, it turns back to cling.
- **Getting off:** F or Space jumps off, landing at the foot of the tree. Climbing all the way down steps you off.

## 5. Acorns

- **On the ground:**
  - 24 at a time across the area. Each falls from the canopy of a Diag tree and lands 1.5–4 m from its trunk.
  - Each lasts 25 s. It blinks for the last 5 s, then it's gone, as if another squirrel got it.
  - A new one drops from a tree at least 15 m from you, so there are always 24.
- **Up in the trees:**
  - 3 each in up to 24 trees, from 2 m up to the climb top.
  - You can only reach them by climbing.
  - They don't vanish. A taken one grows back after 45 s, up another of the trees.
- **Picking up:** walk within 1.5 m of a ground acorn. A tree acorn needs to be within 1.5 m in 3D, so you have to climb to it.
- Acorns are about 8 cm long, larger than life so they're seen, but in proportion to the squirrel. They glint now and then so they're easy to spot. They're drawn as two instanced meshes (nut and cap), which keeps them cheap on phones.

## 6. Cheeks, eating and burying

These work any time you're on foot, as a squirrel or a person.

| Where an acorn is | Safe? |
|---|---|
| On the ground | No: gone after 25 s |
| In your cheeks | Mostly: kept between visits (`acornStash`), at most **5**, and they spill if you're knocked down or caught |
| Buried | Yes: kept (`acornBuried`) until you dig it up |

- **Cheeks:** every acorn you pick up goes in, up to 5. With full cheeks you can't pick up more ("Cheeks full! Bury some (U) or eat one (Y)").
- **Eat (Y):** one acorn gives 6 s of speed (×1.5). As a squirrel it's still capped at 6 m/s, which is just faster than a dog.
- **Bury or dig (U):** buries one at your feet as a small mound, or digs up the mound you're standing on.
  - **Only on grass.** Not on the walks, streets or plazas. Grass is a lawn from the town's map less the paving laid over it (`yards.js`, the same shapes the ground is drawn from). Off the grass the Bury hint and the shovel button hide, and U says "Acorns only go in the grass. Find some lawn!". Digging up works wherever a mound is.
  - At most 30 buried at once.
  - Not while climbing.
  - Mounds are rebuilt when the page loads.
- **Knocked down** (hit by a car or something flying): as a squirrel, all your acorns spill on the ground around you; grab them before they vanish. As a person they're just lost, since there are no acorns on the ground outside squirrel mode.
- **Hints:** the Y and U hints show only when they'd do something: "Eat acorn (3)" (with how many are in your cheeks), "Bury acorn" or "Dig up".
- **On a gamepad:** as a squirrel, **B** eats and the **d-pad's left** buries or digs. Those buttons are the horn and music-back on foot, so they're only changed while you're a squirrel.
- **On a phone:** an **acorn** button eats and a **shovel** button buries or digs, next to the Jump and Get in buttons. Like the car's horn and siren, they only show while you're a squirrel, and only when they'd do something.

## 6b. Controls and hints

The squirrel has its own list of controls (`main.js` `controlHints.squirrel`), like golf and fishing do. Up a trunk it switches to a climbing list (`controlHints.squirrelClimbing`). The hints on the right show the list for whatever you're holding, keyboard or gamepad.

| Does | Keyboard | Gamepad | Phone |
|---|---|---|---|
| Run, turn | W/S, A/D | left stick | joystick |
| Jump | Space | A | Jump button |
| Climb / Jump off | F (or Space to jump off) | X | Get in button (reads Climb / Jump off) |
| Up a trunk: climb up and down, go around | W/S, A/D | left stick | joystick |
| Eat acorn | Y | B | acorn button |
| Bury acorn / Dig up | U | d-pad left | shovel button |
| Camera view | V | Y | — |
| Music | R | d-pad right | — |

Eat, Bury, Dig up and Climb only show when they'd do something.

## 7. Dogs

- Walkers' dogs chase a running squirrel that comes within 9 m. They run at 5.4 m/s, a little faster than the squirrel but slower than one boosted by an acorn, for up to 7 s, and never more than 35 m from their owner (`crowd-props.js` `dogChase`).
- **Caught:** one acorn spills from your cheeks, to grab back. With empty cheeks it's just a fright. The dog then goes back to its owner and rests for 20 s.
- **Up a tree you're safe:** the dog waits at the foot.
- While you're a squirrel, more walkers near the Diag have dogs: within 320 m of it, at least 45% of the walkers out strolling have one (half that in rain or snow), instead of the usual few, which depend on the time of day (`pedestrian-system.js` `dressFor`).

## 8. Open questions and ideas

1. **Acorn counter on screen.** A small "🌰 3 / 5" while on foot, instead of only messages.
2. **A bonus for burying.** An acorn left buried for a real day could dig up as two, or grow into a little sapling.
3. **Golden acorns.** One rare acorn at the top of a random tree.
4. **Shake a tree.** Jumping off knocks an acorn or two down.
5. **Map marker** for the Diag's squirrels, and for your buried acorns.
6. **Polygon walls** that follow the Diag's real shape instead of a box.

---

## 9. Test checklist (play it in the app)

`node diag-squirrel/test-squirrel.mjs` checks the game's state automatically (see implementation.md). This list is what it can't check: how it looks and feels.

**Becoming a squirrel**
- [X] Squirrel on the mode bar puts you at the M as a squirrel, from nearby and from across town
- [X] Walk turns you back into a person on the Diag; Drive, Cycle, Fly and Paddle work as normal
- [X] Teleporting away (map, landmark) turns you back into a person there
- [X] Normal walking, never having been a squirrel, is unchanged

**Moving and the walls**
- [X] You can't leave in any direction, and there's no jitter at a wall
- [X] You stop at tree trunks, not inside them
- [X] It runs about 11 mph (13 mph boosted), and the speed panel says Squirrel
- [ ] Its size looks right next to people and trees
- [X] Stopping, the squirrel sits up; moving again, it drops back to all fours smoothly
- [X] V cycles Chase, Low-Angle Action and First-Person, all at squirrel height. In First-Person the model isn't in the way
- [X] Out of squirrel mode, all three views are exactly as before

**Climbing**
- [X] Next to a trunk, the hint reads "Climb", and F climbs
- [X] Forward and back go up and down, ← goes round to the left and → to the right, and you stop at the top and the ground
- [X] At the top, it turns out and perches sitting up; going down, it turns back to the bark
- [X] F or Space jumps off and lands you at the foot
- [X] All three camera views work on the trunk

**Acorns**
- [X] Ground acorns sit on the lawn and the walks, not floating, not hidden under the paving
- [X] They fall from trees, land near trunks, blink and vanish, and new ones fall elsewhere
- [X] Tree acorns are only reachable by climbing, and grow back after a while
- [X] No win messages, no "n / 10": picking up just shows your cheeks ("Nom! 🌰 3 / 5")

**Cheeks, eating, burying**
- [X] With 5 in your cheeks you can't pick up more
- [X] Y eats one and you're faster for about 6 s, as a squirrel and as a person
- [X] U buries one on the grass (a mound appears), but not on a walk or street; U on a mound digs it up
- [X] Cheeks and mounds are still there after a page reload
- [X] As a squirrel, knocked down or caught by a dog, your acorns spill and can be grabbed back (as a person, a knockdown loses them)aw

**Dogs**
- [X] A dog chases you when you run near it, and gives up after a few seconds
- [ ] Up a tree, the dog waits at the foot and doesn't catch you

