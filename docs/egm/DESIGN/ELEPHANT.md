# Elephant · NPC Rock, Paper, Scissor

feature: DESIGN
design_doc_path: DESIGN.md
date_opened: 2026-12-10
current_step: 6
last_update: 2026-12-10
human_review_gate: pending
next_step: /goldfish DESIGN.md

The state directory matches the basename of the requested root-level `DESIGN.md`.

## Context loaded

- `Web/js/main.js` updates existing minigames, projects world-space overlays, and owns game reset.
- `Web/js/traffic.js` exposes live pedestrian records.
- `Web/js/pedestrian-system.js` owns route movement and crowd nudges.
- `Web/js/controllers.js` owns the on-foot update and already supports stationary minigame modes.
- `Web/index.html` and `Web/css/style.css` define the bottom controls and HUD layout.

## Interview decisions

- The project targets the on-foot player. Each NPC independently stops and shows a prompt within 1 m, then resumes walking when the player leaves.
- The round lasts five seconds. The latest move counts, the NPC picks randomly, a tie reads “tie,” and timing out is a loss. Movement is locked during play only.
- The result lasts two seconds. Prompts stay visible and Start Game clicks are ignored during play and the result display. Restart requires a fresh click.
- The user selected one game-loop controller over a standalone round engine and adapters to fit the 90-minute window. Exit follows the prototype. The cue text is optional. Early resolution and hiding other prompts are deferred.

## Section status

The existing design discussion supplies the requirements and the architecture decision.

- Problem drafted on 2026-12-10 from the agreed player goal.
- Technical Plan drafted on 2026-12-10 from the confirmed prototype behavior.
- Alternatives drafted on 2026-12-10 from the user's selection of Option 1.
- Detailed Implementation drafted on 2026-12-10 with planned file changes and acceptance checks. Human review is pending.
