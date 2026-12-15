// Lamp: robbing people on the street with the gun (gun.js, DESIGN.md). Aimed at someone within HOLD_R, they stop dead,
// put their hands up and turn to face it, shouting (pedestrian-system.js holdUp); kept on them HAND_OVER seconds,
// they hand over their cash, the bills flying into the player's hand (money.js receive), and then they run. Each
// pays once. Someone shot drops what they had too. Robbery goes to the police (wanted.js robbery).

const HOLD_R = 4, HOLD_COS = Math.cos(0.45), HAND_OVER = 1.2;
const rand = (a, b) => Math.round(a + Math.random() * (b - a));

function createRobPedestrian({ cm, traffic, gun, money, resume, notice }) {
  const robbed = new WeakSet();
  let victim = null, t = 0;
  const chest = (q) => ({ x: q.x, y: (q.rig?.pelvisY ?? 1) + 0.35, z: q.z });

  gun.onHit((q) => {
    resume.crime('assault');
    if (robbed.has(q)) return;
    robbed.add(q);
    money.receive(rand(10, 40), chest(q), 'dropped', 2);
  });

  function update(dt) {
    const p = cm.entities.person;
    if (!gun.out) { victim = null; return; }
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    let near = null, nd = HOLD_R;
    for (const q of traffic.peds) {
      if (!q.placed || q.ragdoll || q.seat || robbed.has(q)) continue;
      const dx = q.x - p.position.x, dz = q.z - p.position.z, d = Math.hypot(dx, dz);
      if (d < nd && d > 0.1 && (dx * fx + dz * fz) / d > HOLD_COS) { near = q; nd = d; }
    }
    if (near !== victim) {
      victim = near; t = 0;
      if (near) notice('Hands up!', 1.2);
    }
    if (!victim) return;
    // (held as long as the gun's on them, a moment more after)
    if (!traffic.holdUp?.(victim, p.position.x, p.position.z, 1.5)) { victim = null; return; }
    t += dt;
    if (t < HAND_OVER) return;
    robbed.add(victim);
    money.receive(rand(5, 60), chest(victim), 'hold-up');
    traffic.offence('robbery');
    resume.crime('robbery');
    traffic.holdUp(victim, p.position.x, p.position.z, 0.7);
    victim = null;
  }

  return { update };
}

export { createRobPedestrian };
