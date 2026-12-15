import { shopFrontAt } from './shop-types.js';

// Lamp: holding up a shop (DESIGN.md): with the gun out (gun.js) at a named business's front for ROB_T seconds, the
// till's cash comes flying out of the door into the player's hand (money.js receive). The same shop can't be robbed
// again for ROB_AGAIN seconds. Armed robbery goes to the police (wanted.js storeRobbery).

const ROB_T = 2, ROB_AGAIN = 300;
const rand = (a, b) => Math.round(a + Math.random() * (b - a));

function createRobStore({ cm, traffic, gun, money, resume, notice }) {
  const robbedAt = new Map(); // sign -> when (s)
  let sign = -1, t = 0, checkAt = 0, shop = null;

  function update(dt) {
    const p = cm.entities.person, now = performance.now() / 1000;
    if (!gun.out) { sign = -1; shop = null; return; }
    if (now - checkAt > 0.25) { checkAt = now; shop = shopFrontAt(p.position.x, p.position.z); }
    if (!shop) { sign = -1; return; }
    const last = robbedAt.get(shop.sign);
    if (last != null && now - last < ROB_AGAIN) {
      if (sign !== shop.sign) { sign = shop.sign; notice(`${shop.name} was just robbed`, 1.6); }
      return;
    }
    if (sign !== shop.sign) { sign = shop.sign; t = 0; }
    t += dt;
    notice(`Robbing ${shop.name}… ${Math.min(100, Math.round(t / ROB_T * 100))}%`, 0.4);
    if (t < ROB_T) return;
    robbedAt.set(shop.sign, now);
    const n = rand(150, 600);
    money.receive(n, { x: shop.x, y: p.position.y + 1.1, z: shop.z }, `robbed ${shop.name}`, 6);
    traffic.offence('storeRobbery', shop.name);
    resume.crime('storeRobbery');
    notice(`Took ${money.usd(n)} from ${shop.name}'s till`, 2.5);
  }

  return { update };
}

export { createRobStore };
