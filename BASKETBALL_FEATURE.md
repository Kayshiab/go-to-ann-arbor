# Basketball shootaround

Status: first playable implementation added. Automatic court entry, dribbling, timed shooting, rebounds, recall, session statistics, a full-body athletic stance and planted-foot shuffles, crossover/spin/step-back moves, and keyboard/gamepad/touch controls are implemented. Basketball is available to the primary player in single-player mode.

To try it, serve `Web/`, open the map with **M**, search **Basketball court**, select a result and teleport there. Court destinations put the player on foot; entering the court starts shootaround automatically. Hold **Space** and release when the meter reaches green. **Q** crosses over, **E** spins, **Shift** steps back, **R** recalls the ball, **Tab** changes hoop, and **F** stops.

Validation commands:

```bash
node --test tests/basketball.test.mjs
node tests/basketball-browser.mjs
```

The optional browser check requires Google Chrome on macOS (`CHROME_BIN` can override its executable). It starts an isolated browser and temporary server, checks the running game, and writes a screenshot to the system temporary directory. The sections below retain the intended design; a dedicated basketball camera now frames the player, ball, and hoop; broader device/performance testing remains follow-up work. The browser check covers ball world transforms and actual render submissions, free turning with W/A/S/D, planted shuffle footwork, a made basket, keyboard moves, gamepad routing, touch shooting, charge cancellation on blur/map opening, recall, reentry, snapshots, and mode-change cleanup. Gamepad and touch inputs are simulated; physical-device playtesting is still needed.

## Movement and visibility revision

- Basketball meshes participate in the explicit dynamic-transform update used by this repo. Their matrices are also finalized after character animation so the rendered ball follows the current hand/flight position.
- A brighter orange ball, dark seams, and a ground shadow make possession and bounces legible.
- W/S moves forward/backward; A/D turns freely, including turning in place. Short acceleration, braking, and steering ramps smooth direction changes. The camera follows the character’s heading without locking movement to a hoop. Tab still changes the shooting target.
- Stationary and moving dribbles use a low bounce with a hand-contact phase. Moves blend from the current bounce instead of teleporting the ball.
- Crossover, spin, and step-back include crouch, torso rotation, weight shifts, and collision-checked root movement. World-space foot plants and short, alternating steps keep dribbling footwork grounded.
- Jump shots gather from the dribble, dip, lift into the jump before release, and retain a follow-through. Hand targets blend between phases.
- Step-back now loads a planted leg, pushes backward relative to the character, protects the ball, and absorbs a two-step landing before returning to the dribble. Its backward travel happens during the push, rather than sliding through the entire animation.
- Pointer camera changes are accumulated and eased per frame. Drag or two-finger scroll orbits; pinch, Shift+scroll, or a conventional mouse wheel zooms. Scroll-gesture classification stays stable through momentum events, with bounded input spikes and cleared motion on focus loss.
- Basketball uses a higher, offset follow camera that respects orbit and zoom and restores the previous camera behavior on exit.

The direction is inspired by the feel of a basketball sports game such as NBA 2K. These animations remain procedural and use the existing character model; they are not a motion-capture animation set.

## Goal

Let the player walk onto an existing outdoor basketball court in Ann Arbor, automatically pick up a basketball, and shoot around. The player can move freely, dribble, perform a few basketball moves, shoot at the existing hoops, and collect rebounds without leaving the city scene.

The first version is a solo, casual activity. It includes no opponents, teams, fouls, timed matches, or multiplayer ball ownership. Dunks and layup-specific animations can follow after shooting and dribbling feel good.

## Player experience

1. Walk onto a basketball court while controlling the character on foot.
2. Basketball mode activates automatically. A ball appears in the character's hand, a short notice says “Shoot around,” and basketball controls replace the normal on-foot hints.
3. Move around the court with the ball automatically dribbling. The camera continues to follow the character.
4. Face a hoop, hold Shoot to prepare a jump shot, and release near the marked timing window. A meter explains the timing, and a subtle marker identifies the target hoop.
5. Watch the ball travel, hit the rim or backboard, bounce, and either score or miss. A made basket produces a net reaction, sound, and a brief “Made it!” notice.
6. Walk close to the loose ball to collect it automatically. A Recall ball action returns a lost or inconveniently placed ball so practice stays quick.
7. Walk off the court to return to normal exploration, or choose Stop basketball to stop immediately.

Driving, cycling, flying, and paddling through a court do not activate basketball. Entering on foot must not teleport the character, open a separate scene, or require a confirmation dialog.

## First-version mechanics

### Entering and leaving

- Detect the character inside the court's rotated bounds, with feet near its playing surface. Do not trigger from an overflight or a bridge above the court.
- Require normal on-foot movement: no sitting, swinging, falling, parachuting, riding a bus, golfing, or fishing.
- Keep one basketball session and one ball active for the primary player. Defer split-screen basketball until ownership and per-player HUD routing are implemented; normal exploration remains available in split screen.
- Use a short entry dwell and a slightly expanded exit boundary to avoid repeated starts and stops along a sideline. Initial tuning: 0.25 seconds inside to enter; 1 second beyond a 1.5 m exit margin to leave.
- After Stop basketball, suppress automatic entry on that court until the player leaves its bounds and returns.
- Leaving, teleporting, resetting, changing travel mode, or enabling split screen ends the session and restores normal controls and camera behavior.
- Cancel a charged shot when the session ends. Remove its ball and temporary HUD; do not leave orphaned balls in the city.

### Movement and moves

- Keep ordinary on-foot movement and terrain collision while dribbling. Basketball poses blend over the existing walking animation rather than freezing the character as golf and fishing currently do.
- Dribble automatically while moving; use a relaxed ball-holding pose when standing still.
- Crossover: move the ball between hands with an upper-body feint. Movement direction stays under player control.
- Spin: play a brief body turn and protected dribble while continuing in the intended movement direction.
- Step-back: take a short step away from the selected hoop, then settle into a shooting stance.
- Moves require possession, cannot interrupt a released shot, and have short cooldowns to prevent repeated snapping between poses.
- Sweep any move displacement against the existing world collision system. Never push the character through fences, walls, props, or court posts.

### Shooting and aiming

- Select the hoop the character is facing; on full courts, allow an explicit target switch while idle. A half court has one valid target.
- Show the selected hoop before charging. Lock that target for the current shot so crossing the court center does not change the aim mid-shot.
- Holding Shoot gathers the ball, raises the arms, and advances a release meter. Releasing launches the ball from the animated hand at the release point.
- Use distance-aware aim assistance: a well-timed release should be forgiving from normal shooting positions. Timing error produces understandable short, long, or lateral misses; do not randomly declare a miss after a valid physical shot.
- Increase difficulty with distance and movement speed. A settled stance gives the widest timing window; a recent move can flow into a shot after its gather animation.
- Cap charge duration and show when the best release window has passed. Cancel a charge on focus loss or input interruption without launching an unintended shot.
- Use one active shot at a time. Disable Shoot until the player regains possession.

### Ball, rebounds, and scoring

- Use a lightweight sphere simulation with gravity and bounded fixed substeps for consistent behavior across frame rates.
- During possession, drive the ball from hand and dribble animation targets. Use free-flight physics after release; do not let possession and physics both control its position.
- Support court-surface bounces, backboard collisions, and rim contacts. Add a small number of nearby world collision checks so a loose ball does not roll through a fence or building.
- Detect a basket only when the ball crosses the rim opening downward from above, accounting for ball radius. Count each released shot at most once; upward crossings and rim-edge grazes do not score.
- Automatically collect a slow loose ball within reach. Do not collect a ball still traveling through the hoop or immediately after release.
- Recall returns the ball safely to possession and resolves an outstanding shot as a miss. Also recover automatically if the ball leaves the court's recovery area, falls below terrain, becomes invalid, or remains unreachable too long.
- Show session makes, attempts, shooting percentage, and current make streak. Count an attempt on release; an unresolved shot is excluded from the percentage until it resolves.
- Keep version one statistics in the current session. Walking away starts a fresh session on the next visit.

## Proposed controls

Bindings below are design defaults to audit against existing global actions before implementation. Basketball consumes its assigned actions only while active, and text fields, menus, and the full map retain input priority.

| Action | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Move and dribble | W/A/S/D or arrow keys | Left stick | Existing movement stick |
| Look / aim direction | Existing camera controls | Right stick | Existing look gesture |
| Shoot | Hold / release Space | Hold / release A | Hold / release Shoot |
| Crossover | Q | B | Crossover |
| Spin | E | Y | Spin |
| Step-back | Left Shift | Left trigger | Step-back |
| Switch target hoop | Tab, consumed only during active play | Right bumper | Target |
| Recall ball | R | Left bumper | Recall |
| Stop basketball | F | X | Stop |

Space replaces normal jump only during basketball; the shooting animation supplies the jump. F stops the activity before normal enter/exit interactions resume. Gamepad actions should use the runtime's semantic button constants and the game's device-aware labels. On touch, show Shoot prominently with a compact expandable Moves panel.

## Architecture and implementation plan

### Existing foundations

- `Web/index.html` and `Web/css/style.css`: game page and HUD presentation.
- `Web/js/main.js`: startup, activity creation, contextual interaction hints, input routing, per-frame updates, snapshots, restoration, and disposal.
- `Web/js/street-details.js`: already renders basketball surfaces, lines, backboards, rims, and nets as part of `ParkCourts`.
- `Web/data/street-furniture.json`: existing court source. Its flat `courts` array uses six values per court: `[sport, cx, cz, angle, length, width]`; basketball has `sport === 1`.
- `Assets/Tools/build-street-furniture.py`: generates this court data. The initial feature should reuse the shipped data without downloading or regenerating the city.
- `Web/js/golf-play.js` and `Web/js/fishing-play.js`: examples of activity objects, notices, camera integration, character posing, snapshots, and cleanup.
- `Web/js/controllers.js`: character movement and rig integration. Existing golf/fishing branches stop movement; basketball needs its own moving activity path.
- `Web/js/terrain.js`, `Web/js/cameras.js`, `Web/js/touch-controls.js`, `Web/js/gamepad-controls.js`, and `Web/lamp-game.js`: terrain, cameras, device input, runtime lifecycle, save/load, sound, and rumble foundations.

### Proposed modules

| File | Responsibility |
| --- | --- |
| `Web/js/basketball-courts.js` | Decode existing court records; provide stable court IDs, bounds, surface sampling, and exact hoop/backboard transforms shared with court rendering. |
| `Web/js/basketball-play.js` | Own session state, court entry/exit, possession, input actions, shooting, moves, HUD state, statistics, and lifecycle. |
| `Web/js/basketball-physics.js` | Ball flight, surface/backboard/rim contacts, scoring crossings, and recovery checks as independently testable logic. |
| `Web/js/basketball-poses.js` | Dribble, gather, shot, follow-through, crossover, spin, and step-back poses using the existing character rig. |

Expose an activity lifecycle similar to the existing sports: `active`, `update(dt)`, `quit()`, `snapshot()`, `restore(state)`, and `dispose()`. These are proposed interfaces, not APIs that exist today. The constructor should receive scene, controller manager, camera system, court descriptors, notices, and sound settings rather than reach into unrelated systems.

### Share court geometry with gameplay

Extract court and hoop placement calculations from `street-details.js` into shared descriptors before adding hit detection. Court rendering currently merges geometry; individual hoops are not separate gameplay objects.

The current basketball renderer treats court length >= 20 m as full court with two hoops; shorter courts have one. It scales painted boundaries to fit the surveyed footprint, while hoop hardware uses its own dimensions. Gameplay must use the actual rendered rim centers and backboards, including terrain height and rotation, rather than estimating targets from the painted arcs. Preserve current court visuals during extraction.

Use the same local-to-world transform for court bounds, hoop placement, target selection, collision, and entry detection. Give overlapping or adjacent courts a deterministic selection rule: retain the current court while inside its exit margin; otherwise choose the nearest valid court center.

### Integrate with the main loop

1. Build or cache court descriptors from the already-loaded street furniture data.
2. Construct `BasketballPlay` beside `GolfPlay` and `FishingPlay`.
3. Detect eligible court entry during exploration and update only the active session each frame. Avoid scanning city geometry or allocating objects every frame.
4. Route basketball actions through the existing keyboard, gamepad, and touch systems. Audit global shortcuts and prevent one press from triggering both a move and a global action.
5. Add contextual basketball hints, target marker, release meter, and statistics. Preserve the existing notices, map, quality settings, mute control, and accessible device labels.
6. Add a moving basketball pose path to the character controller without reusing the stationary golf/fishing early return.
7. Use the existing camera system with mild hoop framing assistance. Keep the player and ball visible without forcing a camera jump or taking away look controls.
8. Include activity state in runtime snapshots for Lamp code reloads. Version one does not need persistent cross-launch basketball sessions. Restore only against a valid court and eligible on-foot character; otherwise return safely to exploration. Invalid in-flight state recovers to possession without awarding a basket.
9. Dispose listeners, UI, temporary meshes, materials, and audio resources on runtime replacement. Reuse a single ball mesh and existing court meshes; do not rebuild courts each frame.

### State transitions

`inactive → holding ↔ dribbling → charging → shot-in-flight → loose-ball → holding`

Moves temporarily interrupt holding/dribbling and return to possession. A made shot is a one-time event during free flight, followed by a loose ball. Any active state can exit to inactive. Keep shot resolution separate from possession so recall, cleanup, and rebounds cannot count attempts or makes twice.

## Delivery sequence

1. Extract shared court descriptors and validate that targets align with every existing hoop.
2. Implement automatic activation, exit rules, possession, a visible ball, movement, and contextual controls.
3. Add charge/release shooting, rebounds, scoring, recall, and session statistics.
4. Add character poses and crossover, spin, and step-back moves with collision-safe movement.
5. Add sound, net feedback, camera polish, gamepad/touch controls, and runtime snapshot cleanup.
6. Complete the acceptance checks below in the existing static-server workflow.

## Acceptance checks

- Walking onto a mapped basketball court activates shootaround automatically; other sports courts and vehicle crossings do not.
- Rotated courts, sloped terrain, full courts, and half courts select the correct bounds and rendered hoops.
- Dribbling and all three moves remain responsive and preserve character/world collision.
- Hold/release shooting works with keyboard, controller, and touch. Leaving a menu or refocusing the page never causes an accidental shot.
- A ball visibly follows its shot, rebounds from rim/backboard/surface, and can be retrieved or recalled.
- A downward ball through the opening scores once. An upward pass, miss, or repeated bounce does not create an extra make.
- Normal and low frame rates produce comparable flight, collision, and scoring results; a long frame does not tunnel a ball through the rim or board.
- Standing near a sideline does not repeatedly restart the activity. Stop suppresses reentry until the player leaves and returns.
- Leaving, teleporting, resetting, changing travel mode, and enabling split screen all restore normal movement and remove basketball UI and ball state.
- Map, menus, muted audio, existing golf/fishing, and vehicle interactions continue to work. Global shortcuts do not fire alongside basketball actions.
- Runtime reload restores a valid session or exits safely, with no duplicate input listeners, HUD, ball, or scoring events.
- The feature works from `python3 -m http.server 8000 --bind 127.0.0.1 --directory Web` without Lamp, new network services, or a build step.

Add focused automated tests for rotated court bounds, target transforms, shot integration, downward scoring crossings, one-score-per-shot behavior, and state cleanup. Verify animation, camera, input feel, touch layout, and performance in-browser on the existing quality tiers.
