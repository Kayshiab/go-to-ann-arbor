# Racing Zones Design

**Status:** Implemented on the feature branch  
**Feature:** Opt-in running and cycling races in Ann Arbor

## Goal

Give players two short, replayable races that make use of the Ann Arbor campus map. Players can race on foot or by bicycle against a visible NPC, choose a difficulty, and compare completed times on personal leaderboards.

## Scope

- Two one-lap loop courses: one on North Campus and one on Central Campus.
- The same route and checkpoints serve both running and cycling.
- A Michigan Stadium course, progression, rewards, and shared online leaderboards are out of scope for this version.
- Races are available on every device that supports the game, at any time of day and in any weather.

## Existing project foundations

- The player already moves on foot and by bicycle through the mode/controller systems in `Web/js/controllers.js`.
- The Border to Border Trail is represented as connected route data in `Web/js/b2b-route.js`; ambient cyclists use a path-following system in `Web/js/b2b-riders.js`.
- The game has a minimap, full map, HUD, sound controls, and device tiers that can support race guidance and platform-specific visual detail.
- The app is static and has no leaderboard service. Personal race records can be stored locally in the browser.

## Courses

Each course is one lap. Both routes use the game's connected road network. Start and checkpoint landmarks are snapped to nearby roads, then joined with connected road segments so the route avoids building footprints. The displayed distance is calculated from the resulting road route.

### North Campus

- Start and finish near Panda Express at Pierpont Commons.
- Stay on roads around North Campus.
- Pass the Bob and Betty Beyster Building (BBB), the EECS Building, and the Duderstadt Center in that order, then return to Pierpont Commons.
- Keep the route short and avoid unnecessary detours.

### Central Campus

- Start and finish at the Michigan Union.
- Make one loop around the Diag on nearby Central Campus roads.
- Use nearby road positions at landmarks along the route as checkpoints.

The routes use the project's metre-based campus coordinates. The North checkpoints are BBB, EECS, and Duderstadt in order. Central checkpoints are the Diag, Ingalls Mall, and Hill Auditorium. All checkpoints are mandatory and the final segment connects to the start line.

## Racing zones and entry

- Mark each course entrance with a highlighted circular area in the world, centered near its start line.
- Entering the circle presents a race invitation. The player chooses a difficulty and whether to start; entering alone never starts the race.
- Show the race name, mode, and approximate course distance in the invitation.
- Running and cycling are eligible modes. If the player is in another mode, explain that they need to switch to running or cycling before the race can start.
- After the player accepts, move both racers to the start line. Use HUD text for a countdown and the start; play a simple starting horn.

## Opponent and difficulty

The opponent is visible and interactable. It uses a runner for foot races and a cyclist for bicycle races, follows the same route, and runs at the selected difficulty pace:

| Difficulty | Running opponent | Cycling opponent |
| --- | ---: | ---: |
| Easy | 12 mph | 18 mph |
| Intermediate | 16 mph | 22 mph |
| Difficult | 20 mph | 26 mph |

The player chooses the difficulty on entering the racing zone. Difficulty does not create separate leaderboard categories.

## Course guidance, boundaries, and traffic

- During a race, show a highlighted route line, checkpoint gates, a minimap route, elapsed time, and the next required checkpoint.
- Every checkpoint is mandatory and must be crossed in order. Crossing the finish without completing them does not finish the race.
- Stationary pedestrians line the course like marathon spectators. The spectator lines mark the course sidelines and visible boundary. Crossing outside the course forfeits the player.
- Remove other ordinary cyclists and runners from the track while a race is active; keep the stationary spectators.
- If the player collides with the rival, freeze the player in place for five seconds while a stylized lightning effect plays. Race time continues during this penalty. Avoid rapid flashing in the effect.

## Race outcomes

- The first racer to pass all required checkpoints and cross the finish wins.
- When one racer validly finishes, the other has 10 seconds to complete the course and cross the finish. Otherwise the trailing racer is marked DNF (Did Not Finish).
- When the NPC reaches a checkpoint the player has not reached, start a 30-second timer for the player to reach that checkpoint. If the player misses that deadline, disqualify the player. Reaching the checkpoint in time lets the race continue.
- Leaving the course, teleporting, or resetting the game forfeits the player.
- A completed result screen shows both racers on a podium with each racer’s total elapsed time below them. Show an appropriate Forfeit, Disqualified, or DNF result when the race ends that way. Play a celebration sound when the player wins.
- Do not add progression rewards or unlocks.

## Race lifecycle and interruptions

- Keep the player in the selected race mode for the race. Prevent switching between running and cycling until the player leaves the race.
- Pausing the game pauses the race timer and stops the rival in place.
- Opening the map does not pause the race. The race also continues while the browser page is out of focus.
- Teleporting or resetting during a race is a forfeit. Crossing the spectator boundary is also a forfeit.
- The player may decline the invitation before being moved to the start line.

## Personal leaderboards

- Store race records locally in the player’s browser; no account or online service is part of this version.
- Keep a separate leaderboard for each course and mode: North Campus running, North Campus cycling, Central Campus running, and Central Campus cycling.
- Add an entry for every completed player run, including runs the NPC wins. Store total elapsed time, including collision penalties, and sort fastest to slowest.
- Combine all difficulty levels on each course-and-mode leaderboard. DNF, disqualification, and forfeits do not produce a completed-time entry.

## Device and accessibility requirements

- Races must remain playable on every device that supports the game, including touch and gamepad input.
- Preserve the race rules and route guidance on lower device tiers. Reduce spectator count or visual effects as needed for performance; do not disable the race.
- Convey countdown, checkpoint, finish, and outcome states with HUD text and clear visuals as well as sound, so sound is not required to understand the race.
- The lightning penalty effect must not rely on rapid flashing.

## Implementation checks

- A player can recognize each circular start zone and decline without being repositioned.
- Each route is a closed one-lap loop, all checkpoint gates are reachable in order, and the start/finish line is unambiguous.
- The rival stays on the selected course at the pace for its mode and difficulty.
- Checkpoint deadlines, the 10-second finish window, collision freeze, and forfeit conditions produce the specified outcomes.
- The four personal leaderboards persist across reloads and sort completed times correctly.
- Races remain available in all weather and times of day, and work on every supported device tier.

## Current implementation notes

- Race state, rival pacing, penalties, checkpoint windows, outcomes, and local leaderboards are handled by `Web/js/racing-zones.js`.
- The race route is overlaid on the minimap. Ambient pedestrians and bicycle traffic are hidden within the active course, while instanced stationary spectators appear along both sidelines.
- The courses use a simple stylized opponent model and a synthesized horn and celebration cue.
