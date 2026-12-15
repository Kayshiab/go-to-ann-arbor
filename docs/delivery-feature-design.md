# Ann Arbor Food Delivery — Feature Design

Original Hackathon 3 proposal. See [the demo](delivery-demo.md) for the playable feature. Companion: [technical design](delivery-technical-design.md).

## Goal and scope

Give players a reason to explore Ann Arbor by delivering food from one restaurant to destinations around town. This is one quest feature: a complete, repeatable pickup-to-delivery loop using the existing city, vehicles, and map.

The first release has one restaurant, **Joe's Pizza**, five drop-off points, and one active order at a time. Every order starts at Joe's Pizza; destinations rotate without immediately repeating. The destinations are **Downtown Library** (an introductory order), **Michigan Union** (a campus delivery), **Rackham Building** (a study-group order), **Michigan Stadium** (a game-day order), and **Gallup Park** (a picnic order). These are fictional delivery scenarios at existing game locations. Exact pickup/drop-off positions still need checking in the game; use outdoor points near accessible entrances or parking areas.

## Player experience

1. Find the restaurant using its labeled map marker and approach its outdoor pickup point.
2. Stop and choose **Start delivery**. Receive an order naming its destination; the food is represented by an order card, with no inventory management required.
3. Travel by car, bicycle, or on foot. The HUD shows the destination, distance, and elapsed time. A distinct marker appears on the minimap, full map, and at the drop-off in the world.
4. Stop within the destination zone and choose **Deliver order**. Show a completion message and the final elapsed time. Entering the zone alone does not complete the order.
5. Return to the same restaurant to start another delivery. The restaurant becomes the objective marker after completion or cancellation.

Elapsed time is the initial performance result; faster is better. There is no countdown failure, money system, or penalty for crashes. Opening the map does not pause the timer; hiding the browser tab does. All deliveries remain finishable regardless of time taken.

## Connections to the existing game

| Existing behavior | Delivery rule |
|---|---|
| Entering/exiting a nearby car or bicycle normally | The order stays with the player. |
| Vehicle shortcuts | Keep the order for a local car/bike/on-foot change; cancel if the shortcut relocates the player. |
| Teleport menu or map teleport | Cancel the order before moving; keep a result message with the reason visible until dismissed. Browsing or setting a normal map waypoint is allowed. |
| Helicopter, kayak, bus, or other unsupported transport | Cancel with a clear message. |
| Refresh, close, or game reset | End the order; active orders are not restored. |
| Existing activities and controls | Keep their controls working; delivery has its own action button and keyboard shortcut. |

The pickup and drop-offs are outdoor, reachable places beside roads or paths. Interactions require proximity, low total horizontal speed (including reversing and sliding), and the correct ground level so driving past or standing on a nearby roof cannot finish an order. Pickup and delivery are unavailable while the player is typing, viewing the full map or another modal screen, or participating in golf, fishing, or another conflicting activity; this applies to keyboard and button actions alike. These temporary restrictions keep the order active. Manual cancellation and unsupported transport also show a result until dismissed; reset or reload clears the mission and result immediately.

## Success criteria and build order

First prove one pickup and one drop-off end to end. Then add the HUD, markers, cancellation rules, and five validated destinations. Verify two consecutive deliveries, car/bike/on-foot handoffs, rejected distant or moving interactions, teleport cancellation, and a fresh start after reload/reset. Target the primary player in desktop Chrome; split-screen missions, dedicated gamepad controls, restaurant interiors, visible packages, and new routing algorithms are outside this first release.
