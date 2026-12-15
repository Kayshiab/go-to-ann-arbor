# Critic review

1. Player two can disappear without departing. The View toggle or unplugging a controller can stop updates while keeping the second player object. Define departure, balance, occupancy, and attempt behavior.
2. Lobby position needs separation from street collision, interactions, and traffic. Define simultaneous occupancy, player two's spawn when player one is indoors, forced exit, and both ordinary and Lamp snapshot saves.
3. Supported travel cannot be checked from controller mode alone. Rail can share car mode and bus riders can share person mode. Mode cycling can relocate a distant vehicle. Specify road and foot eligibility, relocation, and indoor mode changes.
4. Define capture for a seated driver and whether stalled, unreachable, or wall-separated responders can prevent escape.
5. Clarify that current traffic chase targets player one. Give each incident exclusive ownership of assigned units and handle a unit losing its route or being taken.
6. Require a viable quiet path through the lobby with opening, pickup, and departure all included in testing.
7. Define alert versus exit on the same update. Audit classified sign records separately from stable branch IDs. Exact thresholds, cooldown, reward, and style are delegated.
