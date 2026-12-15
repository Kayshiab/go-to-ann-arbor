NOT-READY

1. Under Technical Plan and Detailed Implementation steps 2 and 7, what happens to active attempts, provisional cash, completed balances, and cooldowns when Lamp restores a live-change snapshot without a page reload? `Web/js/main.js` restores the session through `snapshot()` and `startFrom()`, and step 2 moves indoor players to the street in the snapshot. The design needs to say how that relocation affects a pending attempt.
