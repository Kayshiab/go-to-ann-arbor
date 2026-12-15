## Critique

### Core behavior is not specified enough to implement

- **“One active quest” conflicts with the lifecycle language.** The doc says the pool draws quests, skip draws a replacement, completion asks whether to draw again, and completed or skipped states are tracked. It does not say whether completed and skipped quests are kept as history, whether they can be drawn again, or whether the pool is a finite rotation or an indefinitely repeatable set. “Another draw” could return the same quest immediately.
- **There is no initial state or first-run flow.** The Quest button “opens one active quest,” but the doc does not say whether a quest is assigned automatically on load, whether the button opens an empty panel with a draw control, or what the player sees before the first draw.
- **Completion semantics are unclear.** The doc says a player can “Mark done” without verification, but does not establish whether this is a separate override, the only completion action, or available for every quest type. It also leaves unclear whether a verified quest completes automatically or requires confirmation.
- **“After completion, the panel asks whether to draw again” is underspecified.** It does not say what happens if the player declines, closes the panel, reloads, or later reopens the Quest button. It does not say whether completion ends the active quest or leaves it displayed.
- **“Skip” has no defined cost or state effect.** It could mean discard, archive, count as a failed quest, or merely hide the active quest. The doc says skipped states are tracked but does not say why, where, or for how long.
- **The active quest persistence scope is ambiguous.** “Keep the active quest in browser storage” does not specify a storage key, schema, versioning or migration behavior, whether completed/skipped history is persisted, or what happens when storage contains malformed or stale data. “Fall back to in-memory state if storage is unavailable” leaves the reload behavior in that case undefined.
- **It does not say how quest state interacts with the game’s existing saved state.** The referenced `main.js` has a versioned snapshot/restore flow. The design does not say whether quest persistence is independent of that snapshot, whether a game reset clears quests, or how state behaves across tabs, browser profiles, or concurrent game instances.

### Verification rules contain major gaps

- **“Known location falls within the camera view” is not an implementable framing rule.** No camera-space projection method, viewport bounds, margin, target tolerance, or minimum visible fraction is specified. It is unclear whether the target is a point or a bounding volume, and how portrait or resized viewports affect the check.
- **The doc acknowledges occlusion is not checked but does not establish what counts as a successful photo.** A target can be behind another building or outside the rendered scene while its location projects into the frame. The design says this cannot guarantee an unobstructed or recognizable target, but does not explain whether the resulting check still counts as completion or only offers a best-effort hint.
- **Camera and renderer state are underspecified.** The design says to supply camera state and provide the renderer canvas, but does not define which camera to use when split screen is active, whether the second player can take the photo, or what to do when the full map or another overlay covers the game view. `main.js` has split-screen rendering and more than one camera, so “the camera” is not always unique.
- **“Pressing the in-game shutter” has no corresponding control or integration detail.** The UI list includes a “take-photo” control, but the doc does not say whether that is the shutter, where it appears, whether existing photo/video controls are reused, or how a keyboard/touch/gamepad player triggers it.
- **The capture/discard requirement is vague about the operation.** It says to provide the renderer canvas for the photo action and discard the transient capture, but does not say whether a canvas image is actually generated, what resolution or format is used, or whether the check can operate on camera and target state alone. It also does not address capture failure, unavailable renderer/context, or the browser’s GPU/device-loss path.
- **Visit checks lack timing and geometry rules.** No radius, height handling, update cadence, or dwell requirement is specified. It is unclear whether entering and leaving the radius between checks counts, whether any active vehicle qualifies, and how flying high above a landmark or being below terrain is treated.
- **The source of “active player position” is ambiguous in the existing game.** The referenced `main.js` supports several travel modes, a second player, and player transitions. The design does not establish whether visits use the active entity, the person entity, either split-screen player, or a position after a mode switch/teleport.
- **Target identity and location validity are not defined.** The plan mentions landmark IDs and examples, but does not state how to handle missing IDs, renamed landmarks, multiple landmarks sharing a location, or targets without usable coordinates. The referenced game dynamically adds landmarks for fishing spots, making it especially important to define whether the quest pool is fixed at startup or sees later mutations.

### Quest content and selection are incomplete

- **The authored pool is not actually described.** There are no quest records, examples beyond a few prompts, eligibility rules, weights, minimum pool size, or validation constraints. A fresh implementer cannot tell what constitutes an authored quest or how to add one.
- **“Places and activities already represented in the game” is too broad.** The examples mention visits and photos, but the design does not define supported quest types, what “activity” means, or how an activity quest is verified.
- **Selection behavior is unspecified.** There is no rule for random selection, repeats, avoiding the current quest, excluding completed/skipped quests, invalid targets, an empty or exhausted pool, or making draws reproducible.
- **No fallback is defined for a pool with no usable quests.** The design assumes that the authored pool and landmarks remain compatible but gives no behavior when data is missing or validation leaves no eligible entries.
- **Quest text and controls are not specified for different quest types.** For example, a visit quest might have a “take photo” control that makes no sense. The document does not define which controls are visible and enabled for each type, or what status text appears while a quest is incomplete.

### UI and accessibility details are missing

- **The panel’s open/close behavior is absent.** There is no rule for dismissal, reopening, escape-key behavior, focus handling, or whether the Quest button toggles the panel or always opens it.
- **The “completed states” are not defined beyond a phrase in the implementation list.** The doc does not state what changes visually or which controls remain available.
- **The toolbar location and layout impact are not addressed.** The referenced `index.html` already has a dense HUD toolbar and its CSS has narrow-screen and touch-specific layouts. The design says the feature should fit desktop and touch, but gives no placement, overflow, compact-mode, small-screen, safe-area, or overlap behavior.
- **Accessibility requirements are absent.** There is no mention of accessible names, status announcements, keyboard navigation, focus management, reduced motion, or a non-color-only indication of quest state. A compact panel with dynamic completion state needs these decisions.
- **The doc does not say whether the quest panel is usable when the HUD is hidden or the map is open.** The existing game supports hidden HUD and a full-map view; neither state is discussed.

### Lifecycle and failure cases are not addressed

- **Quest behavior across reloads is only partially covered.** The active quest is kept, but the design does not say whether a quest already completed just before reload remains completed, whether a prompt is repeated, or whether a stale active quest is validated before display.
- **Storage failures are only mentioned generally.** There is no handling for quota errors, private browsing behavior, corrupt JSON, unavailable `localStorage`, or exceptions during read/write. In-memory fallback also cannot preserve the quest across reload, so the player-visible consequence is not defined.
- **No behavior is specified for game startup or module initialization failure.** The plan adds a new module and manager but does not say what the game does if quest initialization fails: whether the game still loads, the button is hidden, or an error is shown.
- **The update loop contract is unclear.** The doc says to supply position and camera state during the game loop and check framing on the shutter. It does not say which checks run every frame, whether the manager is called while paused/covered by map UI, or how listeners and state are cleaned up on game disposal/reinitialization.
- **No concurrency policy exists.** Two tabs can each have a different in-memory quest while writing the same local-storage key. The document does not define last-writer behavior, synchronization, or whether this case is unsupported.
- **No localization, content versioning, or balance consideration is described.** This may be acceptable for a small authored pool, but the document does not say whether quest records are code-only and versioned with the game or whether text/state must survive content changes.

### The referenced files expose integration assumptions the document does not resolve

- The named `Web/js/quests.js` does not exist in the repository’s tracked files, so there is no existing contract to infer for its API or behavior.
- `Web/js/main.js` already owns a large game loop and has multiple controllers/cameras, a split-screen mode, a full-map mode, a hidden HUD state, and game reinitialization/disposal behavior. The design names only a few dependencies and does not explain how the quest manager fits into those states or is disposed.
- The plan says the manager will use `LANDMARKS` and `TELEPORT_LOCATIONS`, but does not define which source is authoritative for quest targets or how the two data sets relate. It also does not specify whether `TELEPORT_LOCATIONS` contains every target or whether a landmark can be visitable without a teleport destination.
- The panel controls listed for `Web/index.html` omit a close control and do not define the empty, active, verified, manually completed, skipped, or no-more-quests states. The CSS task says “completed states” but supplies no state model for styling.

As written, a fresh implementer would have to invent the quest data model, draw and repeat rules, persistence contract, verification thresholds, split-screen ownership, UI state machine, and error behavior. These are product behaviors, not small implementation choices.
