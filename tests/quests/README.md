# Quest tests

Tests for the three quest types (`docs/quests/`): five each for exploration, combat and racing. They run on Node's
own test runner, with no packages to install. From the repo's root:

```sh
node --test --import ./tests/quests/setup.mjs "tests/quests/*.test.mjs"
```

For line and branch coverage of the quest modules, add
`--experimental-test-coverage --test-coverage-include="Web/js/quest*.js"`.

## How they run

The real game modules are loaded: `quests.js`, `quest-fight.js`, `quest-race.js` and what they import (three.js
from `Web/three-fork`, the city's street and shop data, the person rig, the map's route finder). Only these are
stood in for:

- `setup.mjs` maps the page's import map for three.js and swaps the Lamp runtime (`Web/lamp-game.js`) for
  `lamp-game-stub.js`, which keeps saves in memory and collects the log.
- `dom.mjs` is a small fake page: the elements `index.html` gives the quests, with classes, styles, events and
  `hidden`.
- `harness.mjs` sets up a `QuestSystem` as `main.js` does, around a fake controller manager (the player on foot and
  their car), the maps, a camera, a sound card that counts what it's asked to play, and the police switch. Tests step
  it frame by frame with `world.step(dt)`, so waits and countdowns take no real time.

| File | Covers |
| --- | --- |
| `exploration.test.mjs` | The panel and type labels, HUD card, map marks and save; the door glow fitted to the painted door; order, wait and grab with the prompt and celebration; cancelling; restoring after a reload and the quest log |
| `combat.test.mjs` | Setting out and stepping in; punches (damage, smoke, sound, shake, misses, recovery); the warning, parries and taking hits; the three waves to a win; losing, retrying, keys and the attacker cap |
| `racing.test.mjs` | The route over real streets, gates and start box; starting (not while wanted), the countdown and police from GO; gates and HUD; a medal win; each way to lose |
