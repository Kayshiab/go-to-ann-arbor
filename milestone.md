# Rock, Paper, Scissor milestones

Use the single-controller approach in [DESIGN.md](DESIGN.md). Serve `Web` with `python3 -m http.server 8000 -d Web` and verify the unchanged game in Chrome at `http://localhost:8000` before implementation. Confirm the design is committed. The suggested timeboxes reserve 10 minutes for setup and 80 minutes for milestones 1–4.

## 1. Play one round with a real NPC · 30 min

- **Files** — `Web/js/rock-paper-scissor.js`, `Web/js/main.js`, `Web/index.html`, `Web/css/style.css`, and `tests/rock-paper-scissor.test.mjs`.
- **Dependencies** — Baseline game, existing pedestrian records and camera, and the frame loop.
- **Functionality** — Show one overhead Start Game prompt within 1 m. Wire it to a five-second round with three move buttons and a random NPC move at expiry.
- **Acceptance** — Click a real NPC’s prompt, choose a move, and see the correct result at the deadline.
- **Verify** — Run `deno test tests/rock-paper-scissor.test.mjs`. In Chrome, approach an NPC on foot and play one round through the HUD.

## 2. Complete the round lifecycle · 15 min

- **Files** — Round controller, `Web/js/main.js`, minigame HUD, and controller tests.
- **Dependencies** — Milestone 1.
- **Functionality** — Use the last move, ignore duplicates, reject late moves, score timeouts as losses, reveal the NPC’s move alongside the result (including on timeout), clear both after two seconds, and enforce both Start Game lockouts.
- **Acceptance** — A round resolves once and shows the NPC’s move with the outcome. After the result clears, a fresh Start Game click starts the next round.
- **Verify** — Use fixed moves and timestamps to check selection changes, repeats, timeouts, and both deadlines. Repeat the round in Chrome and check the NPC move reveal and both lockout phases.

## 3. Stop nearby NPCs and lock player movement · 20 min

- **Files** — `Web/js/traffic.js`, `Web/js/pedestrian-system.js`, `Web/js/controllers.js`, and `Web/js/main.js`.
- **Dependencies** — Milestone 2 and a decision on eligible pedestrian states.
- **Functionality** — Pause each eligible NPC within 1 m, show a prompt for each, and resume each independently as the player leaves. Prevent player movement and crowd nudges during play and restore movement when the result appears.
- **Acceptance** — Either of two stopped NPCs can be selected. Both resume independently. Player movement returns during the result display.
- **Verify** — Approach two NPCs in Chrome, select each in separate rounds, hold a movement key during play, and walk away after each round. Check ordinary pedestrian routing as well.

## 4. Handle interruptions and verify the prototype · 15 min

- **Files** — Round controller, `Web/js/main.js`, and pedestrian and player integrations.
- **Dependencies** — Milestones 1–3 and a decision about which existing actions cancel or are blocked during play.
- **Functionality** — Revalidate the selected NPC on start, recognize stale or recycled pedestrian records, and clear the round and movement lock on reset or opponent removal.
- **Acceptance** — Stale prompts cannot start a round. An interrupted round leaves the player free to move and start a new one.
- **Verify** — Reset during play in Chrome. Test an unavailable opponent at start and an invalidated opponent during play at the controller boundary. Re-run the Chrome smoke test and `git diff --check`.

## 5. Add Exit after prototype acceptance

- **Files** — Round controller, HUD markup and styles, and `Web/js/main.js` click wiring.
- **Dependencies** — Milestone 4.
- **Functionality** — Exit ends play immediately and restores the pre-start interaction state.
- **Acceptance** — Exit clears the controls, releases movement, and allows a fresh challenge to a nearby NPC.
- **Verify** — Exit mid-countdown in Chrome, confirm no result appears, and start a fresh round.

Optional cue text can follow Exit. Early resolution and hiding other nearby prompts are deferred.

## Assignment handoff

The specification calls for a committed one-page design by 3:15 PM, a draft PR to the upstream repo by Dec. 10 at 4:30 PM, and a PR marked ready for review plus the sessions ZIP on Canvas by Dec. 17 at 11:59 PM. Run `python3 collect-sessions.py` from the repo to prepare the ZIP for Canvas and keep it out of the public fork.
