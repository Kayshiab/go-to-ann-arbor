# IMPLEMENT: quests

feature: quests
design_doc_path: docs/designs/quests.md
goldfish_path: docs/egm/quests/GOLDFISH.md
goldfish_round_used: 5
human_review_gate: passed
start_date: 2026-12-10
status: complete
end_date: 2026-12-10
next_step: /mean-review

Implementation follows the design's file list in dependency order: add the panel markup and styles, implement quest rules in the standalone manager, then connect it to the renderer, controllers, camera, and overlays in `main.js`.

## Files touched

| path | change | status |
|---|---|---|
| `Web/index.html` | Add Quest toolbar button, panel actions, and score display | done |
| `Web/css/style.css` | Style responsive quest panel and score display | done |
| `Web/js/quests.js` | Implement selection, scoring, timing, verification, persistence, and panel behavior | done |
| `Web/js/main.js` | Create/update manager and connect rendering, camera, HUD/map, and reset lifecycle | done |

## Drift

- date: 2026-12-10
- type: wrong-mechanism
- description: The approved design required the quest manager to render a fresh frame itself at shutter time, but `main.js` renders through a full post-processing pipeline and custom split-screen compositor. The manager does not own either renderer path, so direct rendering from the module would bypass the game's actual frame composition.
- proposed resolution: Clarify that `takePhoto()` queues capture and `main.js` calls `captureRenderedFrame(canvas, camera)` directly after the normal full render path; snapshot and encode that completed frame.
- status: resolved: doc edited in place at `docs/designs/quests.md`

- date: 2026-12-10
- type: new-assumption-needed
- description: Gameplay reset must invalidate an in-flight photo capture without closing the panel or clearing the active quest, but the manager API did not expose a capture-only cancellation operation.
- proposed resolution: Add `invalidatePhoto()` to cancel pending capture work only, call it from `resetGame()`, and preserve the rest of quest state.
- status: resolved: doc edited in place at `docs/designs/quests.md`

- date: 2026-12-10
- type: wrong-mechanism
- description: Three.js `Frustum.setFromProjectionMatrix` expects a projection-screen matrix, not the camera's projection matrix alone; a projection-only frustum would interpret world-space landmark coordinates incorrectly.
- proposed resolution: Specify the world-space matrix product `projectionMatrix * matrixWorldInverse` before calling `setFromProjectionMatrix`.
- status: resolved: doc edited in place at `docs/designs/quests.md`

## Score iteration

- date: 2026-12-10
- change: Add a cumulative score with a fixed completion award and elapsed-time bonus; self-reported completions score, skips do not.
- files: `Web/index.html`, `Web/css/style.css`, `Web/js/quests.js`, and `docs/designs/quests.md`
- status: done

## Verification

- step: JavaScript syntax checks and whitespace/error-marker check
- command: `node --check Web/js/quests.js && node --check Web/js/main.js && git diff --check`
- result: pass
- notes: All three commands exited successfully. Browser interaction and visual layout were not exercised in this session.

- step: Quest Score iteration syntax checks and whitespace check
- command: `node --check Web/js/quests.js && git diff --check`
- result: pass
- notes: Score timing, points, persistence migration, and display were not exercised in a browser.

