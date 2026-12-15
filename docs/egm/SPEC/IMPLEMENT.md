# Implementation ledger for SPEC

feature: SPEC
design_doc_path: SPEC.md
goldfish_path: docs/egm/SPEC/GOLDFISH.md
goldfish_round_used: 3
human_review_gate: skipped-solo
start_date: 2026-12-10
status: in-progress
step_1_status: complete
step_2_status: complete
steps_3_through_8_status: complete
step_9_status: partial

This ledger covers all Detailed Implementation steps. For steps 3–9, three subagents implemented lifecycle, police response, and input/HUD support in parallel. The coordinating session wired those changes to the lobby and game frame. The user's solo sign-off is recorded in Goldfish. Step 1 produced the static inventory. Step 2 connects it to playable lobbies and privately scoped views.

## Files touched

| Path | Change | Status |
|---|---|---|
| `Web/data/bank-locations.json` | Permanent branch IDs, sign audit references, and fictional game-world marker and return anchors | done |
| `Web/js/shop-kits-b.js` | Compact lobby dimensions and placements for the door, safe, counter, and guards | done |
| `Web/js/shop-interiors.js` | Independent lobby scene, per-visitor cameras, safe and cash presentation, and guard detection zone | done |
| `Web/js/main.js` | Integrates lobbies, lifecycle, inputs, owner-specific chase and feedback, escape boundary, resets, and hot snapshots | done |
| `Web/js/bank-robbery.js` | Owns the reservation, guard timers, pickup credit, outcomes, cooldowns, and settled snapshot state | done |
| `Web/js/traffic.js` | Runs the owner-scoped robbery response and cruiser and foot capture rules | done |
| `Web/js/wanted.js` | Composes the player-one robbery stars with the existing traffic HUD | done |
| `Web/js/gamepad-controls.js` | Routes shared bank button press, release, and cancellation | done |
| `Web/js/touch-controls.js` | Routes touch bank actions and cancels interrupted pointers | done |
| `Web/js/split-screen.js` | Routes player-two actions, travel gating, and scoped HUD updates | done |
| `Web/css/style.css` | Styles bank objectives, progress, cash, and wanted stars across view sizes | done |

## Drift

The first-pass outward marker for one sign overlaps a neighboring game collider. Two narrow roadside locations need closer or lateral return anchors. The registry uses individually selected coordinates as provided by step 1.

The implementation adopts the round-three recommendations on Lamp restore and lobby re-entry. Lamp live changes settle pending credit as abandonment in the snapshot while preserving completed balances and cooldowns. An owner on an active getaway cannot enter any bank lobby. Opening progress cancels when input is suspended. The full map freezes the robbery clock.

## Verification

- **Step** Audit the saved JSON against the game data.
- **Command** `node /tmp/ann-arbor-bank-audit.mjs` using the temporary local audit script.
- **Result** Pass. All 28 classified sign references matched the saved sign positions and headings exactly. Each resolved to a unique permanent branch ID and distinct game footprint. The entrance, return point, and three samples between them cleared game building footprints and road widths with a 0.55 m margin.
- **Scope** Static game geometry only. In-game marker traversal remains a later integration check once step 2 consumes the registry.

- **Step** Exercise the lobby module with the game's Three.js build and saved registry.
- **Command** `node /tmp/ann-arbor-bank-lobby-test.mjs` using a temporary local harness.
- **Result** Pass. Checked all 28 markers, entrance distance and height, room walls and safe collision, per-player movement and camera isolation, exit proximity, and cleanup.
- **Step** Check changed modules and whitespace.
- **Commands** `node --check Web/js/main.js`, `node --check Web/js/shop-interiors.js`, `node --check Web/js/shop-kits-b.js`, and `git diff --check`.
- **Result** Pass. Browser rendering and the physical controller and touch playthrough were not exercised.


- **Step** Exercise the room geometry and lifecycle together.
- **Command** `node /tmp/ann-arbor-bank-combined-test.mjs`.
- **Result** Pass. Walked through the room using its movement model, collected cash once, and resolved a quiet escape, alerted capture, and an alerted escape without cash.
- **Step** Exercise controls and police in isolation.
- **Commands** `node /tmp/ann-arbor-bank-input-ui-test.mjs` and `node /tmp/test-robbery-traffic.mjs`.
- **Result** Pass. Tests covered shared input consume and cancellation, per-view HUD behavior, foot capture, stopped-car countdown and interruption, blocked-route fallback, and wanted-state independence.
- **Step** Validate all bank placements and changed JavaScript.
- **Commands** `node /tmp/ann-arbor-bank-audit.mjs`, `node --check` on each changed module, and `git diff --check`.
- **Result** Pass.
- **Step** Play the keyboard flow in headless Chrome using a loopback server and a test save near the first bank.
- **Command** `node /tmp/ann-arbor-bank-browser.mjs`.
- **Result** Pass through the start of the getaway. The actual browser displayed the entrance and exit prompts, opened the safe, credited $500 at pickup, and displayed the getaway boundary objective. The completed quiet escape and capture timing were also checked separately in simulation.

- **Step** Play the alerted foot pursuit through capture in headless Chrome.
- **Command** `node /tmp/ann-arbor-bank-browser.mjs --alert`.
- **Result** Pass. The browser displayed the guard alert, handed off to street pursuit, and deducted the $500 pickup on capture.
- **Remaining coverage** Physical controllers and phones, simultaneous local play in the browser, and a browser road-car pursuit and stopped-car capture. Input, per-view state, and stopped-car pursuit behavior passed the targeted harness checks.
