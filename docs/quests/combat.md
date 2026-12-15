# Combat Quests

## Purpose

Combat quests put the player in a hand-to-hand fight at a real place. They add the game's first fist mechanics
(`quest-fight.js`), which later quests can reuse.

## Fist mechanics

**Two controls:**

| Action | Keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Attack | J or F | X | Punch button |
| Parry | K | B | Parry button |

During a fight, F and the controller's X (normally get in / interact) punch, and B (normally the horn) parries. The
touch buttons only show on touch screens, and only while a fight is active. The mouse is left for the camera.

**Attack.** A punch hits the nearest enemy in front of the player within about 1.8 m. Each hit does 1 damage.
There's a short recovery of about 0.35 s after each punch, so mashing is slower than timing.

**Enemy telegraph.** Before an enemy attacks, a red warning appears on screen over their head: a red circle with
an exclamation mark that fills as the punch winds up (0.5 s in the first wave, quicker later). If the attacker is
off screen or behind the camera, the warning sits at the screen's edge and points toward them. It flashes as the
punch lands.

**Parry.** Parry is timed against the telegraph:

- **Parry while the red indicator is showing:** the attack is blocked. The enemy staggers for about 1 s and takes
  double damage from the player's next punch.
- **Parry too early or with no indicator:** the player whiffs and is open for about 0.5 s.
- **No parry:** the player takes 1 damage.

**Player health.** The player survives 5 punches: a health bar of 5 segments, at the bottom centre of the screen
just above the control hints (clear of the toolbar at the top), shown only
during a fight. Each punch that lands takes one segment, and the screen's edges flash red. At 0 the player is
knocked down (the existing ragdoll, `knockDown`) and the fight is lost.

**Enemy health.** A small bar over each attacker's head, shown once they've turned hostile.

**Feel.** Every punch should land hard:

- **Sound:** a synthesized punch, a low thump with a slap on top, louder on a double-damage hit. A parried punch
  makes a sharp block sound, and a swing that hits nothing makes a quiet whoosh.
- **Smoke:** a puff of dust or smoke bursts at the point of impact and fades in about half a second. A parry makes
  a smaller, paler puff.
- **Animation:** punches snap out in about 0.07 s. The puncher lunges a step forward and twists their chest into
  the punch, then pulls back. Whoever is hit snaps their head and shoulders back and is knocked back.
- **Camera:** a short shake on every hit, given or taken, as the car already has on a crash, a little stronger than
  a crash's. It's left out when the system asks for reduced motion.

**Difficulty.** Enemies punch often: up to 3 attack at once, and each attacker swings again 0.35 to 0.75 s after
recovering. Waves have 3, 3, then 6 health, with telegraphs of 0.5, 0.45 and 0.38 s.

**Knockdown.** An enemy at 0 health goes limp through the existing pedestrian ragdoll (`startRagdoll` in
pedestrians.js). Unlike today's ragdolls, they stay down until the fight ends.

**Enemies** are pedestrians from the existing crowd (`PersonRig`) with a fight brain: approach, circle, telegraph,
punch. No more than three attack at once; the rest circle and wait.

## Pilot: Break up a fight on the Diag

### Flow

1. **Go there.** HUD objective: *Head to the Diag*. Marker at the block M.
2. **Arrive.** Within about 25 m, two students are shoving each other by the M, with a crowd ring standing around
   them. The hint reads *Break it up*.
3. **Wave 1.** Pressing the hint turns both brawlers on the player.
4. **Wave 2.** When both are down, the quest log reads *Their friends jumped in*, and 2 more arrive from the crowd.
5. **Wave 3.** One last brawler, tougher at 6 health with a shorter 0.38 s telegraph.
6. **Win.** When everyone is down, the quest log reads *Fight broken up* and the status becomes *Won*. The crowd
   disperses and the downed brawlers get up and leave.
7. **Lose.** With an empty health bar the quest log reads *You got knocked out* and the status becomes *Lost*. The quest can be
   retried from the panel.

### Data

```js
{ id: 'diag-fight', type: 'fight', name: 'Break up a fight on the Diag',
  at: 'diag',                                  // city-config.js view
  playerHealth: 5,
  waves: [ { count: 2, health: 3, telegraph: 0.5 },
           { count: 2, health: 3, telegraph: 0.45 },
           { count: 1, health: 6, telegraph: 0.38 } ] }
```

## Rules

- On foot only. Getting in a vehicle or leaving a 40 m arena around the M counts as a loss.
- Passers-by aren't enemies. Punching a bystander does nothing for the pilot.
- Police don't respond to the fight in the pilot.

## Open questions

- Animations: `PersonRig` now takes a procedural fist pose (guard, punch, block). It needs a look in play to judge it.
- Tuning: the telegraph length and the damage numbers need a playtest.
