# NPC interactions implementation log

Design reference: [NPC-INTERACTIONS-DESIGN.md](./NPC-INTERACTIONS-DESIGN.md)

## 2026-12-10 — First implementation increment

### Completed

- Added `Web/js/npc-interactions.js` with two standalone helpers:
  - `findTalkTarget` selects a nearby eligible pedestrian, favors someone in front of the player, and returns the pedestrian, distance, and score. It skips inactive, seated, crossing, ragdolled, and already-conversing pedestrians. Equal scores keep the first pedestrian in the stable crowd list.
  - `chooseDialogueLine` picks a non-empty line from a supplied pool, avoids repeating the previous line when alternatives exist, and accepts an injected random function for deterministic tests.
- Added a small default pool of generic Ann Arbor dialogue lines.
- Added `Web/js/npc-interactions.test.mjs` with unit tests for invalid input, target distance and eligibility, facing preference, equal-distance tie-breaking, random line selection, and empty or single-line pools.

### Verification

Run from the repository root:

```sh
node --experimental-default-type=module --test Web/js/npc-interactions.test.mjs
```

Result: **8 tests passed, 0 failed.**

JavaScript syntax check:

```sh
sh Assets/Tools/check-js.sh Web/js/npc-interactions.js
```

Result: `checked`.

## 2026-12-10 — Pedestrian conversation API

### Completed

- Added `beginPlayerConversation(ped)` and `endPlayerConversation(ped)` to `pedestrian-system.js`, and exposed them through the existing `trafficSystem` returned by `traffic.js`.
- The API allows one conversation at a time, only with an active, grounded, walking pedestrian who is not crossing, seated, ragdolled, avoiding danger, or already talking to another pedestrian.
- While active, the pedestrian stops without changing route direction and faces the live on-foot player. Ending it resumes the route and delays another ambient pedestrian conversation briefly.
- The walking system releases the interaction if the player changes mode or teleports, the pedestrian is removed/reused, or danger interrupts them.
- `Web/js/npc-interactions.js` was not changed.
- Extracted the conversation state/facing calculations into `Web/js/pedestrian-conversation.js`, which is used directly by the walking system and can be unit-tested without loading Three.js or terrain modules.
- Added `Web/js/pedestrian-conversation.test.mjs` to cover eligibility, zero velocity during conversation, the player-facing heading supplied to `PersonRig.update`, and resuming without changing the pedestrian's route direction.
- Added `createPedestrianConversationApi`, the API controller instantiated by `pedestrian-system.js`, and `Web/js/pedestrian-system.test.mjs` to verify its begin/end behavior, single-active-pedestrian lock, and live player-mode check.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/pedestrian-system.js Web/js/traffic.js Web/js/pedestrian-conversation.js
node --experimental-default-type=module --test Web/js/npc-interactions.test.mjs Web/js/pedestrian-conversation.test.mjs Web/js/pedestrian-system.test.mjs
```

Result: syntax check passed; **16 tests passed, 0 failed**. Unit tests confirm the API state changes and heading value used by the render path; visual confirmation of the rendered turn still needs an in-game check.

## 2026-12-10 — Main input and target integration

### Completed

- `main.js` imports `findTalkTarget` and `chooseDialogueLine` from `npc-interactions.js` and refreshes the target after `trafficSystem.update(...)` each frame.
- The shared get-in/out action now starts a conversation with the selected nearby pedestrian, and the same action ends an active conversation. F, gamepad X, and touch therefore use the same behavior.
- If there is no valid talk target, the action falls through to the pre-existing get-in/out logic unchanged, preserving vehicle, bus, bench, swing, and activity interactions.
- A short randomly selected line is shown in an initially hidden, accessible dialogue panel in `Web/index.html`. The speaker and line are assigned with `textContent`.
- The panel uses the HUD glass surface, maize accent, responsive width, and bottom-centre placement above the controls. It focuses the non-modal dialog for screen-reader announcement and has a Close button.
- The existing interaction action and Escape close the panel; walking away releases the conversation through the runtime update. The button hint also explains the keyboard close action.
- `getInNow()` reports “Talk” or “Stop talking” while appropriate.
- Extracted the state and action-routing glue used by `main.js` into `Web/js/npc-interaction-runtime.js`, allowing the shared-action behavior to be tested without booting the DOM/WebGL game.
- Added `Web/js/npc-interaction-runtime.test.mjs` to cover starting/ending a conversation, letting the legacy action run without a target or when a pedestrian rejects the start, and releasing a conversation after leaving range or changing player state.

### Verification

```sh
sh Assets/Tools/check-js.sh Web/js/main.js Web/js/npc-interaction-runtime.js Web/js/npc-interactions.js Web/js/pedestrian-system.js Web/js/traffic.js Web/js/pedestrian-conversation.js
node --experimental-default-type=module --test Web/js/npc-interaction-runtime.test.mjs Web/js/npc-interactions.test.mjs Web/js/pedestrian-conversation.test.mjs Web/js/pedestrian-system.test.mjs
```

Result: JS syntax check passed, **21 tests passed, 0 failed**, and the HTML parser accepted `Web/index.html`. The runtime tests exercise the controller called by `main.js`, but do not boot the browser game or visually verify the panel; an in-game check is still needed.

### Remaining work

Add the screen-positioned overhead dialogue marker, then verify the finished flow in-game, including the panel's small-screen placement and the existing get-in action when no talk target is available.
