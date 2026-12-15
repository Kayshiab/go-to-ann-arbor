# Exploration Quests

## Purpose

Exploration quests send the player to a real landmark or local spot. They do a short, low-stakes interaction there,
then get a fact about the place. They can't be lost, so they're the gentle on-ramp to quests.

## Pilot: Grab coffee at Comet Coffee

Comet Coffee sits in Nickels Arcade, between State St and Maynard, a block from the Diag. It's already a named
business in the game's shop data (`city-geodata.js`), and shop-interiors.js draws a lit room with people behind its
glass, so no new art is needed. It also sits close to the combat quest's start, which makes the two easy to play
back to back.

### Flow

1. **Go there.** HUD objective: *Walk to Comet Coffee · 240 m*. Map marker and beacon at the shopfront door.
2. **Arrive.** Within about 3 m of the door, on foot, the hint reads *Order coffee*. In a vehicle, the objective
   changes to *Get out and walk in*.
3. **Order.** Pressing interact opens a small menu card of 3 to 4 drinks (for example drip, latte, cappuccino and
   tea). Choosing one closes the card.
4. **Wait.** HUD objective: *Waiting for your latte*, with a countdown bar of about 8 to 10 s. The player stands at
   the door; walking more than 10 m away cancels the wait, with a notice to come back.
5. **Grab.** At the end, a notice reads *Your latte is ready* and the hint reads *Grab coffee*. Pressing it completes
   the quest.
6. **Fact card.** A card with the place's name, one or two lines about it (Nickels Arcade opened in 1918) and a
   *Close* button. Status becomes *Won*.

### Data

```js
{ id: 'comet-coffee', type: 'explore', name: 'Grab coffee at Comet Coffee',
  shop: 'Comet Coffee',            // looked up in the shop data for its door position
  radius: 3, waitSecs: 9,
  menu: ['Drip coffee', 'Latte', 'Cappuccino', 'Tea'],
  fact: 'Nickels Arcade, opened in 1918, is one of the few covered arcades in the Midwest.' }
```

The door position comes from the shop's bay in the existing shop data (`shopBays`, `bayDoorLeft` in shop-types.js),
so another cafe or landmark becomes a quest by adding one data entry.

## Rules

- On foot only for the order and grab steps.
- No failure state. Cancelling (walking away, or switching quests) resets to step 1.
- Replayable once won.

## Open questions

- The fact text needs checking before it ships.
- Should the player character visibly hold a cup afterwards? That would be nice, but it's out of scope for the pilot.
