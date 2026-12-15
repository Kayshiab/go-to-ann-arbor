# ELEPHANT: quests

feature: quests
design_doc_path: docs/designs/quests.md
date_opened: 2026-12-10
current_step: 6
last_update: 2026-12-10
human_review_gate: passed
next_step: ready for implementation; user approved the final post-review edits

## Context loaded

- `AGENTS.md`: This repository is a static browser game; design docs should capture student choices, then proceed through Elephant and Goldfish before implementation.
- `CLAUDE.md`: No project-specific design document path is configured.
- `README.md`: The game is a browser experience served from `Web/` with no build step.
- `Web/index.html`: The HUD has a toolbar, map, and a teleport popover with many named Ann Arbor destinations.
- `Web/js/main.js`: The game entrypoint is preloaded and imported as its browser module.
- `Web/js/landmarks.js`: The game builds modeled Ann Arbor landmarks that quests can point players toward.
- `Web/js/cameras.js`: The game has multiple camera modes, so any screenshot quest needs to consider the active game view.

## Interview decisions

- 2026-12-10: User wants a quest button, location/photo tasks, evaluation when feasible, a self-mark-done option when verification is unavailable, and skipping to replace a quest. New quests are offered after completion.
- 2026-12-10: Recommended authored, browser-local quests anchored to existing game locations and detectable player proximity. User chose in-game screenshots for photo quests.
- 2026-12-10: User wants the in-game screenshot to count toward the quest only; it is not saved or downloaded. Photo verification checks camera framing, not image pixels.

## Section status

- Section 1 (Problem): approved 2026-12-10. Browser quests give players optional destination/activity goals and allow self-report when the game cannot verify completion.
- Section 2 (Technical Plan): approved 2026-12-10. Quests use in-game state checks; photo shutter checks framing then discards capture, with no image recognition or saved image.
- Section 3 (Alternatives): approved 2026-12-10. Device-camera/desktop capture, image-recognition verification, and unrestricted generated prompts were rejected for this browser-only game.
- Section 4 (Detailed Implementation): approved 2026-12-10. Scope is limited to the HUD, styles, a quest module, and game-state integration.

## Pre-handoff check

- Problem is three plain-English sentences and names players as affected.
- Technical Plan components map to `Web/index.html`, `Web/css/style.css`, `Web/js/quests.js`, and `Web/js/main.js`.
- Detailed Implementation enumerates each changed or new file.
- Alternatives state why each rejected approach does not fit.
- No code was written during design.
