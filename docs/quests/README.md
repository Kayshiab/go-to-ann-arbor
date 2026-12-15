# Quests: High-Level Design

## Goal

Give players a reason to go somewhere specific in Ann Arbor. Today the city is a free-roam sandbox: you can go
anywhere, but nothing asks you to. Quests point the player at a real place, give them something to do when they get
there, and end with a clear result.

A pilot succeeds if a new player can pick a quest, follow it to its start, finish it (win or lose), and pick the
next one, all without reading instructions.

## Scope

Three quest types, one pilot quest each:

| Type | Pilot quest | Where | New mechanics needed | Doc |
| --- | --- | --- | --- | --- |
| Exploration | Grab coffee at Comet Coffee | Nickels Arcade, off State St | Order-and-wait interaction, fact card | [exploration.md](exploration.md) |
| Combat | Break up a fight on the Diag | The Diag | Fist combat: attack, timed parry, health | [combat.md](combat.md) |
| Racing | North Campus race | Pierpont Commons to Central Campus | Time trial with medal times, glowing gates, police held off once started | [racing.md](racing.md) |

**Quest type labels.** Wherever a quest's name appears (the HUD card and the Quests panel), its type is shown
under it as a small uppercase label with a dot, in the type's colour. Map markers and the world beacon use the same
colour, so the type reads at a glance:

| Type | Label | Colour |
| --- | --- | --- |
| Exploration | EXPLORATION | Green `#4cd18a` |
| Combat | COMBAT | Red `#ff5d5d` |
| Racing | RACING | Orange `#ff9d3a` |

None of these is maize (`#ffcb05`), which the map already uses for the GPS route.

**Interactables glow.** Anything in the world the player can use for a quest (a shop door to order at, a person to
talk to, a race's start) glows in one colour of its own: cyan `#35e0ff`. That colour is used for nothing else, and
it's the same for every quest type. The glow sits on the object itself and is kept subtle: a thin, softly pulsing
outline and a faint wash over the object, with a faint strip on the ground where the player stands to use it. A shop
door is part of the storefront shader rather than a mesh, so its glow is fitted over the painted door using the
shop's bay record. Nothing floats in the air. It shows from about 40 m away.

**Interact prompt.** When the interact key will work, the action appears front and centre on screen, below the
middle: the interact key (F, or the controller's button) and what it does, such as *F  Order coffee*. It appears at
full size the moment it's available, with a quick fade and no growing or popping, and disappears as soon as it isn't.
On a touch screen, tapping the prompt does the action. The usual hint at the bottom of the screen stays too.

**Quest log.** A quest's messages (*Ordered a latte*, *Their friends jumped in*, *Fight broken up*) don't use the
game's big centre-screen notice. They go into a small log under the quest card at the top left: each new line types
itself in at the bottom, at most four lines show, and each fades out after about six seconds. The log stays up after
a quest ends, so its last line (won or lost) can still be read.

**Celebration.** When a quest is won, a celebration plays in the centre of the screen for about 3 seconds:
*QUEST COMPLETE* in large letters over the quest's name and its colour-coded type label (and for a race, the
medal won and the time, in the medal's colour), a burst of confetti in
maize, blue and the type's colour, and a short rising chime (silent when the game's sound is off). It doesn't take
input and fades on its own. Anything the quest shows afterwards, like the exploration fact card, waits until it's
done. A lost quest gets no celebration, only its line in the quest log. Under reduced motion, the confetti is left
out and the banner just fades in and out.

**Non-goals for the pilot:** rewards, currency, or unlocks; quest chains; more than one active quest at a time;
saving progress partway through a quest; a quest editor. Split screen only needs to not break: the quest belongs to
player one.

## Player experience

1. **Pick.** A new **Quests** button in the top-right toolbar (beside Teleport and Map) opens a panel. It lists every
   quest with its name, its colour-coded type label under it, its place and status (*Not started*, *Active*, *Won*, *Lost*). Choosing one makes it the active
   quest. Choosing a different one switches to it and drops the old one's progress. The world keeps running while the
   panel is open: there is no pause.
2. **Track.** The active quest shows on the HUD as a small card under the place name (top left): the quest name, its type label and
   its current objective, such as *Walk to Comet Coffee · 240 m*. A marker appears on the minimap and the full map,
   plus a world-space beacon at the start point.
3. **Start.** At the quest's spot the action prompt appears (*Order coffee*, *Break it up*, *Start race*), and the
   interact key (F, or the controller's X) starts the quest's own play.
4. **Finish.** The result goes into the quest log (*Fight broken up*, *Gold · 1:52.3*, *You left the route · Quest
   failed*), a win gets the celebration, and the quest's status updates in the panel. Won quests can be replayed. A
   race, won or lost, can't be run again, as the racing spec requires; lost combat and exploration quests can.

## System design

The game already runs self-contained activities the same way: `GolfPlay` (golf-play.js) and `FishingPlay`
(fishing-play.js) are built in `main.js` with the scene, controller manager and camera system, and take over input
and hints while active. Quests follow that pattern.

```
main.js
 └─ QuestSystem (quests.js)    the quest list (QUESTS), the followed quest, panel, HUD card, quest log, prompt,
     │                         beacon, map marks, celebration and save; runs exploration quests itself
     ├─ FightPlay (quest-fight.js)   a combat quest's fight: attackers, fist mechanics, warnings, health, effects
     └─ RacePlay  (quest-race.js)    a racing quest's time trial: route, gates, countdown, medals, police hold
```

**Quest states:** each quest's saved status is `available`, `won` or `lost`. The one followed also has a step of its
own (`go`, then for coffee `menu`, `wait`, `ready`; for the fight `fight`; for the race `race`). Switching quests in
the panel drops the current one's progress (mid-race, that counts as a loss). `FightPlay` and `RacePlay` are set out
near their spot, started with `begin()`, stepped with `update(dt)`, and call back `onWin()` / `onLose(reason)`;
what they set out stays a few seconds after the result to wind down.

**Hooks into the existing code:**

- **HUD:** a `#hud-quest` card and `#hud-quest-log` beneath `#hud-location`, and the `#quest-prompt`,
  `#quest-dialog` and `#quest-fight-pad` elements, in index.html; styles in style.css.
- **Toolbar:** a `#btn-quests` button in `#hud-toolbar`; the panel reuses the Teleport menu's popover styling.
- **Map:** in city-map.js, the quest's marker and a race's route line on the minimap and full map; the GPS route
  (`waypoint`) to the quest's spot; `findRoute` exported for the race.
- **Quest log:** a quest's messages go to its own log, not the game's `showNotice`.
- **Interact key:** `getInOrOut` and `getInNow` in main.js ask the quest first (on foot, and in a car for the race);
  in a fight, the controller's B (the horn) parries.
- **Person rig:** a `fist` pose (guard, punch, block, twist, flinch) added to `PersonRig.solve` in pedestrians.js.
- **Camera:** shake on foot during a fight (`fightShake`, cameras.js).
- **Police:** a race holds off `wanted.js` stars and cruiser pursuit only from GO to the result (`setPoliceHold`
  in traffic.js), and can't be started while the player is wanted (see racing.md), so following the race quest is
  no way out of a chase.
- **Persistence:** quest statuses, race medals and the quest followed go in Lamp's local save (`save('quests')`).
- **Tests:** `tests/quests/`, five per quest type on Node's own test runner (see its README).

## Risks and open questions

- **Fist poses.** The game had no melee animation; the punches, blocks and flinches are a procedural pose on the
  person rig, judged by eye in play.
- **Race times.** The medal times are set from a simulated run of the route, not from play, and need a playtest.
- **Gamepad and touch.** Attack and parry are bound on keyboard, controller and touch (combat.md); the coffee menu
  can be ordered from with a controller, but not moved through.
- **Ondo Cafe and Bakery** isn't in the game's shop data. The pilot uses Comet Coffee, which is. Adding Ondo later
  means adding it to the shop data.
