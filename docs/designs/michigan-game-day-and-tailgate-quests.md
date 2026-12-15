# Michigan Game Day and Tailgate Quests

## Goal
Add a daily Michigan versus Ohio State football event at Michigan
Stadium, three pregame tailgate quests, an interactive NPC named Ani,
and a permanent maize-and-blue car reward.

## Player Experience
1. Between 9:00 AM and noon Ann Arbor time, the Pioneer tailgate
   appears at the southwest corner of W Stadium Blvd and S Main St;
   the other two appear near U-M Golf Course and Burns Park.
2. Each tailgate has two Michigan-themed canopy tents with chairs,
   a food table, drinks, coolers, naturally dressed fans, a greeter,
   and a reachable checkpoint.
3. Visiting each checkpoint on foot or in a vehicle marks progress
   from 0/3 to 3/3.
4. After visiting all three, the player approaches Ani near the
   Big House on foot and presses E to interact.
5. Ani unlocks a Michigan-blue car with a visible maize accent.
6. Quest progress and the reward persist after reloading.
7. The stadium crowd fills from 10:00 AM to noon. Between noon and
   3:30 PM, Michigan plays Ohio State in front of the full crowd.
8. The game shows ten distinct scripted Michigan touchdown plays,
   alternating with Ohio State possessions that each end in three
   unsuccessful downs. Eleven players per team run varied routes,
   block, defend, throw, catch, and carry a visible football.
9. Michigan scores seven points only after the ball carrier crosses
   the end-zone line, then celebrates each touchdown. The final is
   70-0 at 3:30 PM; Ohio State never scores.
10. Players leave the field by 3:33 PM, and the crowd empties by
    4:00 PM. A clear FINAL 70-0 result remains visible afterward.
11. Large in-world labels identify Ani and all three tailgates.
12. On foot at each tailgate, E starts a replayable activity: three
    cornhole throws at Pioneer, three football target throws at U-M
    Golf Course, and a timed three-item grill challenge at Burns Park.
    A separate in-world Stand Here marker identifies each interaction
    spot; the quest checkpoint remains independent. The HUD keeps its
    timing slider, instructions, score, and feedback. Colored projectile
    trails show the full throw: green hole/through-target (3), yellow
    board/near miss (1), red miss (0). Grill food flashes and bounces
    green for perfect (3), yellow for imperfect (1), red for burned (0).
    The grill sits inside Burns Park away from the parked cars.
    Activity scores do not change quest visits or saved car ownership.

## Time and Testing
Use America/Detroit local time. Every day, Auto follows this schedule:

| Time | Event |
| --- | --- |
| 09:00–12:00 | Tailgates and checkpoints available. |
| 10:00–12:00 | Stadium spectators fill the seating progressively. |
| 12:00–15:30 | Ten Michigan touchdown drives, each preceded by an Ohio State three-and-out. Score advances only at the goal line. |
| 15:30–15:33 | Players exit the field; FINAL 70-0 is visible. |
| 15:30–16:00 | Spectators leave progressively; the stadium is empty by 16:00. |
| After 16:00 | Field and stands remain empty; FINAL 70-0 remains visible. |

Add a Game Day Preview control with Auto, ALL, pregame, live game,
and final states. Auto follows the daily Ann Arbor schedule. ALL
replays 08:00–17:00 in a six-minute loop at any real hour. The extra
hours before 09:00 and after 16:00 expose the absence of tailgates and
stadium activity. Tailgates remain 09:00–12:00, and the stadium event
still runs 10:00–16:00. The loop resets the event score and scene at
08:00; it does not reset quest visits or the car unlock. This
allows full event testing 24/7 without waiting for clock time.
Individual preview states show their respective phases. Final preview
shows an empty field and stands with FINAL 70-0 visible. Preview must
not change the rest of the game's clock or lighting. Live preview
compresses the ten scoring plays into about 50 seconds.

Only ALL preview shows Reset Quest. It asks for confirmation before
clearing the three Game Day visits and the permanent car unlock flag.
If the current car still has the Michigan reward look, reset restores
its default maize sports paint and saves that look. Other cars and all
unrelated progress stay untouched. A player standing in a checkpoint
must leave and re-enter it before that visit counts again.

Keep completed tailgate visits across days. The car reward stays
unlocked permanently. The football event repeats daily.

## Technical Plan
- Add a self-contained Web/js/michigan-game-day.js module.
- Integrate it into Web/js/main.js with initialization, updates,
  and cleanup.
- Use Web/index.html and Web/css/style.css for a compact HUD.
- Reuse city-config.js and golf-course data for locations.
- Reuse stadium-shape.js and landmarks.js for Michigan Stadium.
- Use town-clock.js for local event scheduling.
- Derive Auto and ALL visuals from one event timeline. ALL maps the
  nine hours from 08:00 to 17:00 to 360 seconds and loops; phase boundaries,
  score, crowd occupancy, and player positions come from that time.
- Pass A: Make the football visible and animate throws, catches, runs,
  blocking, defensive pursuit, goal-line crossing, and touchdown
  celebrations. Score only after the carrier enters the end zone.
- Pass B: Give all ten Michigan touchdowns distinct routes and ball
  paths. Script three failed Ohio State downs before every Michigan
  drive; show possession and down in the HUD and stadium boards.
- Pass C: Change ALL to the six-minute 08:00–17:00 loop while retaining
  Auto's America/Detroit clock, quests, saves, and Reset Quest behavior.
- After play, animate players off the
  field by 15:33 and drain spectators by 16:00.
- Use existing car restyle logic for the reward.
- Use Lamp save() and load() for persistent quest state.
- Favor instanced or low-poly geometry for spectators and players.
- Reuse the town's PersonRig and PersonCrowd for Ani, tailgate fans and
  greeters, stadium spectators, and players. Give players team colors
  through style flags, keep stadium spectators in the far-detail mesh,
  and batch static furniture and food. Skip stadium animation when
  the player is far away.
- Fill the stadium with dense, instanced low-poly NPC silhouettes
  (head, torso, arms, legs) while retaining detailed NPCs near the
  seats and the field. All crowd
  layers use the same 10:00–16:00 occupancy curve.
- Use small canvas sprites for readable world labels, simple reusable
  geometry for activities, and real-time E interactions that work only
  on foot during the tailgate window. Keep activity state separate
  from the persistent quest save.
- Place tents and NPCs on accessible ground, avoiding roads,
  buildings, and active golf surfaces.
- Avoid breaking existing travel modes, golf, fishing, or maps.

## Implementation Slices
1. Tailgate locations, time phases, preview, quest progress and HUD.
2. Ani NPC interaction, two-tone car reward, and persistence.
3. Refine stadium action in passes A (ball and player animation), B
   (ten Michigan touchdowns and ten Ohio State three-and-outs), and C
   (six-minute 08:00–17:00 ALL loop). Keep the empty Final preview.
4. Browser testing, syntax checks, performance and bug fixes.

## Acceptance Criteria
- All three tailgates appear from 09:00 to 12:00 in Auto.
- All three locations can be visited and tracked reliably.
- Ani is visible and can be interacted with on foot.
- The reward visibly uses both Michigan blue and maize.
- The reward persists after refresh.
- The crowd fills from 10:00 to noon; 22 scripted players appear for
  the game and leave the field by 15:33.
- Ten distinct Michigan plays visibly cross the goal line before
  scoring and celebrate. Each Ohio State possession has three failed
  downs. The score is exactly Michigan 70, Ohio State 0 at 15:30.
- The crowd is gone by 16:00; Final preview has no crowd or players
  and keeps FINAL 70-0 visible.
- ALL completes and repeats 08:00–17:00 every six minutes, exposing
  quiet hours on both ends, without resetting quest progress or car ownership.
- Auto mode still follows the daily Ann Arbor schedule after preview.
- Reset Quest appears only in ALL, confirms first, clears Game Day
  visits and the unlock flag, and restores default paint only on the
  Michigan reward car.
- Syntax, timing, scoring, and integration checks pass. The game
  remains playable without major performance regression.
- Existing movement, vehicles, map, golf and fishing keep working.
- World labels remain readable; the stadium looks full by noon, then
  empties by 16:00. All three activities accept E, show score and
  feedback, and can be replayed without changing quest progress.

## Scope Limits
Use deterministic scripted routes and possessions rather than a full
football engine or intelligent opponents. The stadium crowd stays
instanced rather than simulating individual spectators.

## Submission
Commit this design before implementation. Open a draft PR titled
"Michigan Game Day and Tailgate Quests". Complete and test the
feature, mark the PR Ready for review, and upload the session ZIP
created by collect-sessions.py to Canvas.
