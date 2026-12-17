# Campus Skills acceptance record

Baseline at 5e93bc6, Chrome 158.0.8127.108, 1280 × 800, isolated profile at http://127.0.0.1:8498.

| Check | Status | Expected | Observed |
| --- | --- | --- | --- |
| Starter scene and vehicle | Pass | Scene loads and F exits car | Loading screen cleared, F changed CAR to PEDESTRIAN with Get in prompt on S Main St. |
| Physics baseline | Pass | 8.2 m/s, 800 N, 1.4 m/s cap | Starter controllers.js uses these forward target, push force and cap values. |
| Chase minimap source | Pass | One nearest pursuer | Single pursuer slot and one flashing police marker in city-map.js. |
| Route and fishing baseline | Pass | Vehicle exit, route clears on arrival and fishing opens | F exited the car. A waypoint 140 m away produced a seven-point route. Arrival cleared it. F at Bandemer Park started fishing. |

## Integrated results

Tests used Chrome 158.0.8127.108 at 1280 × 800, with a new browser context per run. The continuous run used the existing server at http://localhost:8000 and the phone rendering tier. This tier was also used for the focused browser fixtures. The starter and integrated regression fixtures used the default tier.

| Check | Result | Expected | Observed |
| --- | --- | --- | --- |
| Accounting and unavailable storage | Pass | Start at 0/0/0, one first completion pays 1 to its branch, spending costs 1 and a second purchase fails | Fitness moved 0 → 1 → 0. Academics and Social stayed at 0. Repeat completion and purchase without funds returned false. The same transitions worked when storage reads and writes threw. |
| On-foot eligibility | Pass | Prompt and action at 4.9 m horizontal / 1.9 m vertical, neither at 5.1 m or 2.1 m | Actual F prompt and dialog-open pairs were true/true, false/false, false/false. The ground reference was the sidewalk surface. Airborne and vehicle eligibility returned false. |
| Existing interaction priority | Pass | Vehicle in reach at a stop wins | At IMSB the hint read Get in, F entered the car, and the activity dialog stayed closed. |
| Workout presses and first completion | Pass | Held input counts once, two presses earn 0, third earns 1 | Holding Enter through two repeat events showed 1/3. The next press showed 2/3 and 0 points. The third showed 3/3 and 1 point. |
| Purchase orders and replay | Pass | Either order buys both perks, third completion pays 0 | Two fresh saves purchased Speed then Strength and Strength then Speed. Replay paid 0 in both runs. |
| Running | Pass | 8.2 → 9.02 m/s within ±0.1, reverse and swim unchanged | Browser fixed-step level segment measured 8.200 → 9.020 m/s. Reverse measured −5.330 and swimming 2.600 m/s in both cases. |
| Pushing and collision | Pass | 800 → 1,000 N at equal mass/input, cap 1.4 m/s, car moves, wall blocks | At 2,400 kg and full input the force measured 800.0 → 1,000.0 N. Both capped at 1.400 m/s. Car moved 0.0232 m next tick. A wall at z=1120 stopped the player at z=1119.52, with zero travel in the following second. |
| East Hall and City Scanner | Pass | Fixed route, marker, escape, retry, cancel, timing and purchase fixtures | See the [individual expected and observed results](academics-results.md). Both pursuit simulations ended on tick 41. |
| Nightlife hours | Pass | Both venues closed/open/open/open/closed at 20:59/21:00/23:00/02:59/03:00 | Both followed that sequence. Closed panels displayed the hours and Night preset. Night admitted the player in the continuous run. The starter toolbar labeled Night as 23:00 while town-clock used 00:15. The game clock now matches the label. |
| Openers and Connections | Pass | Either opener pays 1 on fresh saves, alternate replay pays 0, party hidden and inaccessible before purchase | Distinct replies, +1 on each fresh save and +0 on replay. Direct arrival before purchase left the dialog closed. The map search index lacked the party before purchase and included it immediately after. Visit and admission worked after purchase. |
| DJ playback and mistake | Pass | Ignore input during playback, 1–3–2 advances to four notes, 1–2 ends at 0 | Premature inputs had no effect. Copying 1–3–2 started round two with four notes. The incorrect second pad ended at 0. |
| DJ streaks and retry | Pass | Best 3 persists after scoring 1, round six ends at 6, retry starts at three notes | Reload reported 3 after the shorter run. Six completed rounds displayed 6 and Retry. Retry replayed three notes. |
| Input and sound | Pass | One round through keyboard, touch and gamepad input with visual cues | Keyboard, browser-emulated touchscreen and simulated gamepad D-pad/A presses each completed the muted 1–3–2 fixture and recorded best 1. |
| Physical devices | Blocked | Complete a round on a physical touchscreen and controller | No physical touchscreen was available. The browser reported zero connected gamepads. |
| Continuous journey, cancel, reload and reset | Pass | Complete all three branches on one fresh save, preserve perks and DJ record | Canceled IMSB at 1 rep and reopened at 0. Bought Speed and Strength, completed East Hall and bought City Scanner, visited Rick’s at Night and bought Connections, then copied the three visible beats at the party. The final run copied 3–3–1. All four purchases and best 1/6 survived a full reload and the normal vehicle reset. Reloading during a 1/3 set restarted it at 0/3. |
| Existing interactions after integration | Pass | Match starter vehicle, map arrival and fishing | F exited the car, the 140 m waypoint produced seven route points and cleared on arrival, and F started fishing at Bandemer Park. |
| Syntax and whitespace | Pass | All changed JavaScript parses and Git reports clean whitespace | All 19 JavaScript files and the inline Social fixture module passed node --check. git diff --check passed against the starter. |

### Manual playthrough

The player confirmed the fresh Skills panel, both IMSB sets, Speed and Strength purchases, and a zero-point replay. The Rick’s conversation unlocked the party, the DJ round advanced, and reload and vehicle reset preserved the reported progress. The player also confirmed that the East Hall route cleared on arrival and vehicle entry and exit worked. The physical controller check remains blocked because the player has no controller available.

### Sidewalk positions

| Stop | Final (x, z) in metres | Observation |
| --- | --- | --- |
| IMSB, Hoover Avenue | (488, 1119) | Exact grounded landing, both workouts accessible. |
| East Hall, Church Street | (1128, 433) | Exact on-foot sidewalk landing. |
| Rick’s | (1146, 572) | Initial (1146, 577) gave the parked-car prompt. Five metres north the workout-to-nightlife browser journey reached Rick’s and the openers worked. |
| Hill Street house party | (1169, 847) | Unlocked wristband admitted the player and the DJ round started here. |

### Reproduction

Serve Web as the site root. The Node browser scripts use Playwright with installed Chrome. Set PLAYWRIGHT_MODULE to an existing Playwright package path if needed. Use an isolated browser context for every fresh save, as the scripts do.

```sh
node Assets/Tools/check-campus-progress.mjs
node Assets/Tools/check-campus-baseline.cjs http://localhost:8000/
node Assets/Tools/check-campus-fitness.cjs 'http://localhost:8000/?tier=phone'
TEST_ORIGIN=http://localhost:8000 node Assets/Tools/check-campus-academics.cjs
node Assets/Tools/check-campus-input.cjs
node Assets/Tools/check-campus-interactions.cjs
node Assets/Tools/check-campus-path.cjs
```

Serve the checkout root on a separate local port and open Assets/Tools/check-campus-social.html for all 47 Social fixture assertions. Each row shows expected and observed values. To reproduce the starter comparison, point the baseline script at a Web server serving 5e93bc6.
