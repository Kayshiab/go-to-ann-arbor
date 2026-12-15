# Quests: playtest (December 10)

Tested on `feature/quests` at `d78c11e`, in the desktop app's browser. This covers the quest feature only, not the rest of the game.

**How it was tested.** Claude played the game with scripts: a simulated gamepad, simulated key presses and button clicks, and screenshots. Where a test needed a particular state, it set the quest's stop number from the console. A scripted driver is not a person, so a place it could not get to may still be reachable.

**Marks:** ✅ works · ❌ needs a change · ⚠️ partly tested

## Features and components

### Quest list
| Component | Result |
|---|---|
| Toolbar button opens and closes the list | ✅ |
| Key J opens and closes the list | ✅ |
| Three quests, each with its number of stops | ✅ |
| Picking a quest starts it and closes the list | ✅ |
| The active quest shows "In progress", and picking it again does not restart it | ✅ |
| Finished quests keep a check mark, also while replayed | ✅ |

### Quest card
| Component | Result |
|---|---|
| Quest name, stop number, stop name and distance | ✅ |
| Distance updates while moving, in feet or miles | ✅ |
| Hidden when no quest is on | ✅ |
| Quit button clears the quest, card and route, with a notice | ✅ |

### GPS route
| Component | Result |
|---|---|
| Route set to each stop as it begins, on the minimap and full map | ✅ |
| Quest carries on after "Clear route" | ✅ |
| A cleared route can be brought back | ❌ not until the next stop |
| Road route to every stop | ❌ Argo Cascades gets a straight line only |

### Reaching stops
| Component | Result |
|---|---|
| "Reached … Next: …" notice, then the next stop | ✅ |
| "Quest complete" notice | ✅ |
| Stop counts on foot | ✅ |
| Stop counts by car | ✅ |
| Stop counts by bicycle | ✅ (ridden from 73 m away) |
| Stop counts by kayak | ✅ (Argo Cascades, paddled from about 120 m away) |
| Helicopter hovering 80 m over the stop does not count | ✅ |
| Helicopter landing by the stop counts | ✅ |

### The teleport rule
| Component | Result |
|---|---|
| Clicking the full map to teleport cancels the quest | ✅ |
| Teleport menu, travel key 4 and Reset cancel (tested while building) | ✅ |
| Fast driving does not cancel (tested while building) | ✅ |
| Getting out of and back into a car does not cancel | ✅ |
| Bottom travel bar: bicycle, helicopter and kayak | ❌ they teleport to the vehicle, so the quest is cancelled |
| Teleporting first, then starting, gives no free stop | ✅ fixed after this playtest (below) |

### Saving and layout
| Component | Result |
|---|---|
| Reload mid-quest resumes the same stop and route | ✅ |
| Finished quests survive a reload | ✅ |
| Clean view hides the card and the Quests button | ✅ |
| Phone-sized window (375 × 812): card and list fit | ✅ |
| No errors from the quest code in the console | ⚠️ the only error seen is a missing `lamp-build.js`; older messages had been dropped |

## Each stop, by real travel
| Quest | Stop | Result |
|---|---|---|
| Campus Welcome | The Diag | ⚠️ counted at once: the car was already 5 m away |
| | Burton Tower | ✅ car, then on foot |
| | Michigan Union | ✅ on foot |
| Game Day | Michigan Union | ✅ car |
| | Yost Arena | ✅ car |
| | The Big House | ✅ car, then on foot |
| Down the River | Kerrytown | ✅ car |
| | Argo Cascades | ✅ by hand, after this playtest. The scripted driver had stopped about 550 m short from Kerrytown |
| | Gallup Park | ✅ by hand, after this playtest. The scripted driver had run out of time a few hundred metres short |

## Iterations needed, most important first
1. **Free stops after teleporting. Fixed.** The Teleport menu lands inside the radius of The Diag (5 m), Gallup Park (27 m) and Argo Cascades (41 m). A stop now counts only once the player has been outside its radius since it began. Retested at The Diag: teleporting there and starting no longer counts the stop (the panel says "move away and come back"), and walking 50 m out and back does. The cost: a player who walked to the stop before starting has to do the same.
2. **Switching how you travel cancels the quest.** The design says any way of travelling counts, but picking the bicycle, helicopter or kayak when it is far away teleports to it. This is easy to do by accident. Possible fix: ask before switching during a quest, or say in the quest notice that the vehicle has to be nearby.
3. **Argo Cascades has no road route.** The GPS draws a straight line. The stop was reached when played by hand, so it stays where it is.
4. **Gallup Park's road route ends about 110 m from the stop**, whose radius is 50 m. The stop was reached when played by hand, so the radius is unchanged.
5. **A cleared route stays cleared** until the next stop. Possible fix: picking the active quest in the list sets the route again.
6. **The toolbar can cover the quest panel.** Found while retesting, in a window about 850 px wide at a place with no street sign (The Diag). The toolbar overlaps the top of the panel, and the game's own place name above it. Possible fix: move the top-left of the screen below the toolbar at that width.

## Played by hand
After the scripted playtest, the author played to Argo Cascades and Gallup Park and reported that both work.

## Not tested
- A person playing the other features by hand, or with a controller or touch screen.
- The 1, 2, 3 and 5 travel keys during a quest.
- Split screen with a second player.
- Starting a different quest while one is on.
