# Racing Quests

## Purpose

Racing quests are timed runs over a fixed route between two real places, against medal times rather than other
drivers. They get the player across town fast, through streets they might not otherwise drive. The code is in
`quest-race.js`.

## Pilot: North Campus race

From Pierpont Commons on North Campus to the Michigan Union on Central Campus. It's one attempt: win or lose, with
no retries.

### Medal times

| Medal | Time to beat |
| --- | --- |
| Gold | 1:55 |
| Silver | 2:10 |
| Bronze | 2:30 |

Finishing inside a medal time wins the quest with that medal. A run still going when the bronze time runs out is
lost then and there. There are no other racers and no 1st, 2nd or 3rd place: it's the player against the clock.

### Setup

- **Start:** Murfin Ave beside Pierpont Commons. The race (gates, start box, route line on the maps) is set out once
  the player is within 250 m.
- **Start box:** the spot to start from is outlined on the road in the interact colour (cyan, see README).
- **Finish:** State St in front of the Michigan Union.
- **Car:** when the race starts, the player's car becomes an orange sports car (`BODY_SPECS.sports`); on foot,
  they're put in it. When it ends, the car turns back into the one they had.
- **Route:** worked out from the real street network by the map's own route finder (`findRoute` in city-map.js),
  one-way streets respected. It's about 3.4 km: Murfin Ave, Bonisteel Blvd, Fuller Rd, Glen Ave, Catherine St and
  E Ann St to N State St, then down State St to the Union. Gates stand every 280 m, 12 in all counting the finish.
- **Maps:** the whole route is drawn on the minimap and full map in the race colour, with the next gate marked.

### Gates

The gates have to be obvious from a long way off, at speed, between buildings:

- Each gate is two thick glowing posts with a glowing banner across the road between them, a faint glowing curtain
  filling the gate, and a bright line across the road at its foot.
- Tall beams of light rise about 40 m from each post, so the next gate shows over roofs and round corners.
- Everything is drawn bright enough to bloom. The next gate pulses at full strength. The one after it shows dimmer
  so the player can see where the route turns. The rest are hidden.
- Gates are the race colour (orange); the finish is maize.

### Flow

1. **Go there.** HUD objective: *Go to Pierpont Commons*.
2. **Arrive.** Within 5 m of the start box, on foot or in a car, the prompt reads *Start race*. If the player is
   wanted by the police, it can't be started: the objective reads *Lose the police to start* and no prompt shows.
3. **Countdown.** The player is put in the race car in the start box. The quest log warns that it's one go with no
   retries. A 3-2-1-GO countdown runs in the centre of the screen with a beep on each count, and the car is held
   until GO.
4. **Race.** The HUD at the bottom centre shows the elapsed time, the gate count (*Gate 4 / 12*) and the next medal
   still in reach with the time left for it (*Gold in 0:42*). Each gate passed beeps and brings up the next.
5. **Finish.** Crossing the finish ends it.
   - Inside a medal time: *Gold · 1:52.3* in the quest log, status *Won*, and the celebration (README) naming the
     medal.
   - Bronze time runs out first: *Out of time for a medal*, status *Lost*.
6. After the result, the police return to normal and the car turns back into the player's own. The gates are
   removed a few seconds later.

### Losing by leaving the route

The race ends at once as a loss if the player:

- gets more than 40 m from the route line for more than 2 s;
- gets out of the car;
- picks another quest, or stops following this one, mid-race;
- runs out of the bronze time.

A flashing *Back on the route* warning shows whenever they're more than 25 m off the line. Gates are passed by
progress along the route, so a gate can't be skipped while staying on it.

### Police

The police are held off only while the race itself is running: from GO until the result. Following the quest,
driving to the start, standing in the start box and the countdown all leave the police as they are, so the race
quest can't be used to escape them.

- A race can't be started while the player has any stars.
- From GO, one flag (`setPoliceHold` on the traffic system, set and cleared only by `RacePlay`) holds them off:
  nothing done goes on the record (`wanted.js`), so no stars are added, and no cruiser comes after the player.
- At the result the flag is cleared at once, whether the race was won or lost.

### Data

```js
{ id: 'north-campus-race', type: 'race', name: 'North Campus race',
  start: { x: 2465.7, z: -1250 }, finish: { x: 630, z: 500 },   // Murfin Ave by Pierpont · State St at the Union
  medals: { gold: 115, silver: 130, bronze: 150 },               // seconds
  radius: 5, car: 'sports', offRouteMeters: 40, offRouteSecs: 2, retry: false }
```

## Rules

- One attempt. Once *Won* or *Lost*, it's greyed out in the panel, which shows the medal won.
- Traffic stays on; pedestrians on the route are still hit as usual.
- Switching quests mid-race counts as a loss.

## Open questions

- The medal times come from a simulated run of the route at about 58 mph average, not from play. They may be too
  easy or too hard with traffic about.
- Should "no retries" be permanent across saves, or reset when the game is reset? For now it's permanent.
