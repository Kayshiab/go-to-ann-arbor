# M-Den Michigan Outerwear

**Status:** Implemented; toggle and Crisler sign preview-verified
**Scope:** Hackathon feature; toggle and sign placement need a preview pass

## Summary

Let the player pick up and wear a maize-and-blue striped sweatshirt-style top by visiting one M-Den location in Ann Arbor. The first version adds a procedural stripe style to the player's existing clothing shape rather than adding a new garment model or a clothing screen.

## Player experience

1. The player approaches the M-Den Team Shop at Crisler Center.
2. While on foot and within **300 ft (about 91 m)** of the M-Den pickup point, a visible HUD toggle appears. Its label is **“Wear Michigan gear”** when the player is in their normal outfit and **“Return to normal outfit”** when they are wearing the striped gear.
3. Clicking the toggle switches between the normal outfit and the maize-and-blue striped style. The existing F/controller interaction remains available within **3 m** of the shop-side pickup point as a close-range alternative.
4. The toggle is only available while the player is in the 300 ft vicinity. If the player leaves the area wearing the gear, it stays on; they can use the toggle to remove it after returning.
5. The selected outfit persists after a page reload.

The item is free and remains in the selected outfit state after a page reload. There is no purchase flow, inventory, or full equipment menu. The contextual toggle is available only in the stadium vicinity.

## Location

Use the M-Den Team Shop listed at Crisler Center, 333 E Stadium Blvd. The game already has a Crisler Center landmark and teleport destination, so this location fits the existing map.

**Pickup point:** `(145, 1688)`, approximately 3 m south of the mapped south edge of Crisler Center, beside a visible south-side doorway. Use a 3 m radius for the existing F/controller interaction.

**HUD toggle vicinity:** Use a 300 ft (about 91 m) horizontal radius around the pickup point. This makes the toggle available around the stadium and includes the Crisler teleport arrival at `(165, 1708)`. Check the actual approach in-game and tune the radius if the toggle appears too early, too late, or through a wall.

The exterior is rendered generically in game and does not identify a particular M-Den door. Add a clear, small **“M-DEN / MICHIGAN GEAR”** sign above the chosen south-side interaction point so players can recognize the destination while approaching. The sign supplements the interaction hint; no store interior is needed.

The official store listing is at <https://mdenshop.com/pages/michigan-retail-locations>.

## Appearance

Use the player's existing clothing shape and add a procedural **striped sweatshirt style**:

- Four broad, horizontal bands alternate maize and Michigan blue.
- Bands wrap around the torso and continue across both sleeves.
- Use solid Michigan blue at the neckline and sleeve cuffs where needed to keep the edges clean.
- Suppress the existing outerwear's zipper detail for this style so it reads as a sweatshirt.
- Do not add a block-M logo, a new hood, a texture, or new garment geometry.

Unlike the existing `MAIZE_BLUE` style, which chooses one outerwear color from the player's appearance seed, this style must show both colors in a stable, intentional pattern.

## Scope boundaries

Included:

- One M-Den interaction point at Crisler Center, at `(145, 1688)` in the game's world coordinates.
- A maize-and-blue “M-DEN / MICHIGAN GEAR” sign mounted near the south-side hotspot.
- A visible, accessible outfit toggle while on foot within 300 ft (about 91 m) of the pickup point.
- The existing F/controller interaction within 3 m as an alternate activation path.
- Applying the new procedural maize-and-blue stripe style to the player's existing clothing shape.
- Allowing the player to return to their normal outfit through the toggle.
- Keeping the selected outfit after leaving the toggle vicinity and after reload.

Not included:

- Additional M-Den locations.
- Entering or modelling the store interior.
- Money, prices, purchase confirmation, or inventory.
- A hat, logo, new garment mesh, texture, or clothing selection UI.
- Changes to pedestrians or other players' appearance.

## Implementation notes

- Player appearance is built from `PersonRig` in `Web/js/controllers.js` and rendered through the character crowd path.
- `Web/js/pedestrians.js` exports `PERSON_STYLE`; `PersonRig.setStyle()` writes style flags used by the procedural clothing material. Add a distinct striped style flag and set it only on the player so pedestrians keep their current clothing. The material already separates torso and sleeve shading and exposes local garment coordinates that can drive the stripe pattern.
- Nearby interactions and the F-key action are coordinated in `Web/js/main.js` alongside golf, fishing, transit, and vehicle interactions. Keep the 3 m F/controller action available only while on foot so it does not override nearby vehicle interactions at the wider button radius.
- Add a separate contextual HUD toggle, shown only while the player is on foot and within the 300 ft vicinity. Place it beside the existing on-foot interaction hint/control area and give it an accessible name that changes with the outfit state.
- Have the button and the close-range F/controller action call the same toggle routine. Applying the striped style uses `PERSON_STYLE.STRIPED`; returning to normal clears the player-only style flags.
- Keep toggle visibility derived from proximity and active mode. Hide it when the player leaves the radius or changes out of on-foot mode; do not automatically change the outfit when it hides.
- Persist the selected state with the existing `save()` / `load()` helpers under `mdenOuterwear`. Keep `true` as equipped, and treat `false` or a missing key as the normal outfit so existing saves remain compatible.
- Check the M-Den hotspot before normal vehicle entry in the F-interaction priority, but only while the player is on foot and within 3 m. Outside that radius, existing F interactions keep their current behavior.
- Apply the style to the on-foot player rig only. Vehicle rider representations and other players remain unchanged in the MVP.

## Acceptance criteria

- The toggle appears on foot within 300 ft of the M-Den pickup point and disappears outside that radius.
- The toggle label correctly reflects whether the player is wearing the striped gear or the normal outfit.
- Clicking the toggle switches between the two outfits and persists the selected outfit after reload.
- If the player walks outside the 300 ft vicinity while wearing the gear, the gear stays on; the player can remove it after returning.
- The player can identify the gear pickup location from the sign while approaching Crisler Center.
- Within 3 m of the pickup point, the existing F and mapped controller interaction also switches the outfit state.
- The 3 m F/controller interaction still works as an alternate way to switch outfits near the pickup point and does not override vehicle interactions across the wider vicinity.
- The player's top visibly shows alternating horizontal maize-and-blue stripes around the torso and across the sleeves; pedestrians remain unchanged.
- The appearance remains equipped after the player walks away and after reloading the game.
- The gear interaction does not prevent normal nearby interactions from working elsewhere.

## Verification notes

- The running preview was opened at Crisler Center. The arrival is in the parking area; the south-side doorway is the intended pickup point. The chosen `(145, 1688)` point is based on the mapped footprint and visual approach; tune it if collision or sidewalk placement requires it.
- The Crisler exterior is generic. The added sign and the contextual button identify the merchandise location.
- In the local preview, the toggle appeared at the Crisler teleport arrival, changed its label while applying and removing the stripes, and the selected striped outfit remained on after reload outside the toggle vicinity.
- The “MICHIGAN GEAR” sign is visible from the Crisler parking approach. Still verify the exact 300 ft boundary and close-range F/controller behavior; inspect stripe continuity and confirm pedestrians remain unchanged during that pass.

## Risks / constraints

- The striped sweatshirt is a procedural appearance over the existing clothing shape, not a new sweatshirt asset. It will not have a hood or Michigan logo.
- The player can be rendered through a separate rider rig on some vehicles. The MVP is explicitly on-foot; matching the outfit on vehicle riders can be added later if needed.
