# Go To Ann Arbor · Rock, Paper, Scissor

## 1. Problem

Pedestrians currently walk around the player. The goal is to let an on-foot player stop a nearby NPC and invite them to play. The prototype lets the player complete one timed round and see the outcome.

## 2. Technical Plan

**Functional requirements**

- Each eligible NPC stops independently within 1 m of the player on the ground plane, shows **Start Game** overhead when in view, and resumes walking when the player leaves. Seated NPCs, NPCs on crossing routes, and NPCs recovering from a dive or knockdown keep their existing behavior.
- Start Game selects that NPC, locks movement, and shows **Rock**, **Paper**, and **Scissor** above the existing bottom button with a five-second countdown. The latest choice counts. Clicking the same move again has no effect.
- At expiry, compare the player’s choice with one random NPC move. Show **You win**, **You lose**, or **tie** alongside the NPC’s move. No choice means **You lose**, and the NPC’s move is still shown. Restore movement immediately and clear the result after two seconds.
- Nearby prompts stay visible. Ignore Start Game clicks during the round and result display. Another round requires a fresh click after the result clears.

**Architecture, responsibilities, and data flow.** One minigame controller owns the round in the existing browser game loop. Pedestrians supply proximity and head positions. The HUD renders prompts and forwards clicks. The loop supplies monotonic time. The player controller reads the movement lock, and the HUD reads the countdown and result.

**Data.** One in-memory record holds the phase (`idle`, `playing`, `result`), opponent reference and placement number, latest choice, round deadline, NPC move, result, and result expiry. Proximity comes from live positions. No persistent storage is needed.

## 3. Alternatives

A standalone round engine with world and HUD adapters would make full rounds easier to test in isolation. The single-controller design leaves more of the 90 minutes for verifying NPC behavior, prompt placement, and movement in Chrome.

## 4. Detailed Implementation

| File | Planned change |
| --- | --- |
| `Web/js/rock-paper-scissor.js` | Own phase transitions, deadlines, move rules, and cleanup. |
| `Web/js/main.js` | Wire the controller into frame updates and reset. Project prompts and connect HUD clicks. |
| `Web/js/traffic.js` | Pass interaction state between the game loop and pedestrians. |
| `Web/js/pedestrian-system.js` | Pause and resume nearby walkers and prevent crowd nudges from moving the locked player. |
| `Web/js/controllers.js` | Gate on-foot movement during play. |
| `Web/index.html`, `Web/css/style.css` | Define and place the clickable prompts, move controls, timer, and result. |

**Error handling.** Recheck that the opponent is still the same pedestrian, present, eligible, and in range on start and during play. Reject moves at or after the deadline, even on a delayed frame. Clear the round on reset or teleport. During the countdown, cancel and release movement if the opponent becomes unavailable or the player leaves the on-foot interaction state, such as by switching vehicles or opening the full map.

**Implementation order.** Verify the base game in Chrome. Add NPC proximity and prompts, then wire round logic, movement, and HUD. Test before adding **Exit**, which immediately restores the pre-start interaction state. The “ready, Go” and “Rock, Paper, Scissor” cues are optional. Early resolution and hiding other prompts are deferred.

**Testing and acceptance.** Use fixed moves and timestamps to verify all outcomes, timeout, the latest choice, and both deadlines. In Chrome, verify two NPCs stop and resume independently, player movement locks and returns, the result and NPC move stay visible for two seconds, and a fresh Start Game click is required after both lockouts. Verify reset and opponent removal release the lock.
