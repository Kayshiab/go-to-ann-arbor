# Food delivery in Go To Ann Arbor

The player starts with a phone. Press **P** to choose from **10 offers**, each with a different store and destination. Accept one, collect the order at the storefront, then take it to the customer. The player can have **one active order** at a time.

## Player experience

| Order state | What the player sees | How the order advances |
|---|---|---|
| `queue` | The phone lists each store, its drop-off location and an **Accept order** button. | Accept an offer. The phone closes and GPS points to the store. |
| `picking_up` | A gold marker identifies the storefront. The HUD shows the store name and distance. | Approach on foot and press **F** at **Pick up order**. |
| `delivery` | The player carries a paper bag on foot. GPS switches directly to the customer, who waits under the marker. | Walk or drive to the destination. On foot, press **F** at **Drop off order**. |
| `delivered` | The customer holds the bag. A delivery confirmation appears and the delivery route and marker disappear. | The active slot clears immediately. Press **P** to choose another offer. |

During either active stage, **P** shows only the accepted trip, the next instruction and **Back to navigation**. Closing the phone leaves the trip intact. The player can use a car without making the car a required stop.

## How the phone stays varied

Ten stores and ten destinations give **100 possible trips**. At the start of a session, the game draws stores and destinations at random without reusing either in the same list. Reopening the phone preserves the list.

Accepting an offer fixes both endpoints of the active trip. The game immediately refreshes the hidden list by pairing the selected store with the destination of one randomly chosen remaining offer, and vice versa. The other eight offers stay unchanged. The player sees the refreshed list after drop-off.

For example, suppose the player accepts Shalimar and the game picks Palio for the swap.

| Before acceptance | Active trip | Next available list |
|---|---|---|
| Shalimar → Ann Arbor District Library | Shalimar → Ann Arbor District Library | Shalimar → Bell Tower Hotel |
| Palio → Bell Tower Hotel | — | Palio → Ann Arbor District Library |

Replacing only the accepted row would leave just one unused store and one unused destination, recreating the same trip. Changing two pairings is the smallest refresh that keeps all ten stores and all ten destinations unique. A past pairing can return on a later refresh.

## Navigation and handoff

The minimap and full map follow the active delivery destination. It takes priority over the player's regular waypoint. The HUD reports straight-line distance. GPS follows streets until the player is within **35 m**, then draws a direct line to the handoff point.

An ordinary waypoint clears within 25 m. A delivery target stays visible until the player presses **F** on foot within **5.5 m** of the correct stop. Driving past, reaching the other stop first or pressing **F** to leave a car cannot complete a handoff.

Pickup points follow the storefront signs, offset toward the sidewalk. Customers stand at fixed outdoor meeting points near the landmarks. The two pools below can be paired freely.

| Pool | Locations |
|---|---|
| Stores | Comet Coffee, Frita Batidos, Northside Grill, Palio, Pita Kabob Grill, Real Seafood Company, Shalimar, Sparrow Market, Tios Mexican Cafe, Totoro Sushi |
| Drop-offs | Ann Arbor District Library, Bell Tower Hotel, Crisler Center, Hill Auditorium, Michigan League, Michigan Theater, Michigan Union, Rackham Building, Tower Plaza, Yost Ice Arena |

## Game integration

[`DeliveryQuest`](Web/js/delivery-quest.js) owns the queued orders and the single active order. Each order holds a store, a customer and one of the four states above. The current state determines the destination, so the phone, map and world agree on the next stop.

~~~mermaid
flowchart TD
    L["delivery-locations.js<br/>Stores and customer stops"] --> Q["DeliveryQuest<br/>Queue and active order"]
    P["delivery-phone.js<br/>Phone and HUD"] -->|Accept order| Q
    G["main.js<br/>Player input and position"] -->|F interaction or reset| Q
    Q -->|Offers and active trip| P
    Q -->|Destination| M["city-map.js<br/>Minimap and full map"]
    Q -->|Order state via main.js| S["delivery-scene.js<br/>Marker, customer and bag"]
~~~

The feature runs locally for one play session. Resetting the game clears the active trip and scene, then draws a fresh list. There is no saved order history, payment system or live dispatch service.

## Verification

Run `node --test --test-reporter=spec tests/delivery-*.test.mjs` from the repository root.

| Check | Evidence |
|---|---|
| [Unit tests](tests/delivery-quest.test.mjs) | 6 passed. Covers acceptance, one active order, proximity, completion, reset and preserving the accepted trip during refresh. |
| [Integration tests](tests/delivery-integration.test.mjs) | 3 passed. Covers the two location pools, ten unique pairings before and after acceptance, storefront placement and the Palio → Ann Arbor District Library state transitions. |
| In-game check | Confirmed ten distinct offers, active-trip lock, Shalimar pickup, visible bag and GPS switching to Ann Arbor District Library in Chrome. The player confirmed the feature works. The 100 possible routes have not been individually playtested. |

**Repeatable playtest.** Open the phone twice and compare the offers. Accept one, reopen the phone and check that no second offer is available. Drive to the store, get out and pick up the order. Confirm that both maps now point to the customer. Drive there, exit and hand over the bag. Reopen the phone and compare it with the first list. Expect ten distinct stores, ten distinct destinations, eight unchanged pairs and no immediate repeat of the trip just completed.
