# NPC interactions design

## Goal

Let a player on foot approach a pedestrian, see a small dialogue marker above them, and press an interaction button to talk. Keep the first version lightweight: brief, non-branching dialogue with the pedestrian crowd already in the game. This does not add quests, voice, generated dialogue, or a persistent cast of named characters.

## Player flow

1. While walking, the game selects the nearest talkable pedestrian within a short range (about 3 m), preferably one the player is facing.
2. A small speech icon and an input hint such as **Talk · F** appear above that pedestrian. The hint follows the active input: keyboard, controller, or touch.
3. Pressing the interaction action opens the dialogue panel. The pedestrian pauses and faces the player for the exchange.
4. The player closes the panel with the same action, Escape, or by walking away. The pedestrian resumes their normal route.

Use the existing contextual action for the first version: **F** on keyboard, **X** on controller, and the current touch get-in/get-out button. When a talk target is selected on foot, this action starts the conversation; without one, its existing behavior (such as getting into a vehicle) remains available.

## Code and UI

- **`Web/js/npc-interactions.js`** — Own target selection, interaction state, and choosing a dialogue line. Update it with the player's position/heading, active camera, and pedestrian system. Project the selected pedestrian's world position to screen space to place the marker; show at most one marker at a time.
- **`Web/js/pedestrian-system.js`** — Reuse its existing crowd and add a small public API to pause/face/resume a pedestrian. Keep movement-state changes inside this system rather than having the interaction module edit pedestrian internals.
- **`Web/js/main.js`** — Create and update the interaction system, route the existing contextual action to it when a target is available, and refresh the controls hint. Preserve the current get-in behavior when there is no talk target.
- **`Web/index.html` and `Web/css/style.css`** — Add an initially hidden, accessible dialogue panel and style it to match the HUD. The panel should show the speaker and one short line, with a clear continue/close affordance. Set dialogue text as text, not HTML.
- **Dialogue content** — Keep a small set of generic lines in the module for the prototype. If the content grows, move it to a data file under `Web/data/`; `Assets/Tools/` is only needed if that data must be generated from source material.

## Scope and constraints

The current pedestrians are procedural crowd agents: they already walk, sit, and sometimes converse with each other, but they do not have stable identities. The prototype should therefore offer short ambient exchanges and avoid promises of persistent character state. It should only start conversations while the player is on foot, release the pedestrian cleanly when the panel closes, and avoid interfering with the crowd's existing conversations or route logic. A named, persistent NPC cast can be designed later with authored locations and dialogue data.

## First-version completion check

Approach a pedestrian and confirm the marker and input hint appear; start and close a conversation; confirm the pedestrian resumes walking; then approach a vehicle with no talk target and confirm the existing get-in action still works. Check the same flow with keyboard, controller, and touch input.
