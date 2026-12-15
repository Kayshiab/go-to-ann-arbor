// Airborne crows. The route sets the part of town they use. It gives each bird a direction
// and a loose flight envelope, while the birds themselves find space and follow nearby birds.
export const CROW_STEP = 1 / 20;
const CELL = 6;
const GRID_SIZE = 128;
const GRID_MASK = GRID_SIZE - 1;
const NEIGHBOR_RADIUS_SQ = CELL * CELL;
const SEPARATION_SQ = 4.2 ** 2;
const TAU = Math.PI * 2;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function smooth(lo, hi, value) {
  const t = clamp((value - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
}

export function crowActivity(preset, now, { rise, set } = {}) {
  if (preset === 'midday') return { day: 1, dusk: 0 };
  if (preset === 'golden') return { day: 1, dusk: 1 };
  if (preset === 'twilight') return { day: 0.25, dusk: 0.76 };
  if (preset === 'midnight') return { day: 0, dusk: 0 };
  if (!Number.isFinite(rise) || !Number.isFinite(set)) return { day: 0, dusk: 0 };
  const morning = (now - rise) / 60000;
  const evening = (now - set) / 60000;
  return {
    day: smooth(-18, 24, morning) * (1 - smooth(-12, 26, evening)),
    dusk: smooth(-65, -12, evening) * (1 - smooth(5, 29, evening))
  };
}

function randomStream(seed) {
  let bits = seed;
  return () => {
    bits ^= bits << 13;
    bits ^= bits >>> 17;
    bits ^= bits << 5;
    return (bits >>> 0) / 4294967296;
  };
}

function route(site, t, out) {
  const phase = site.phase;
  const a = phase + t * 0.108 + 0.31 * Math.sin(t * 0.031 + phase);
  out.x = site.x + Math.cos(a) * site.rx + 24 * Math.sin(t * 0.039 + phase);
  out.z = site.z + Math.sin(a) * site.rz + 19 * Math.sin(t * 0.052 + phase * 1.7);
  out.y = site.y + 6 * Math.sin(t * 0.123 + phase) + 3 * Math.sin(t * 0.269 + phase);
}

function guide() {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fx: 0, fz: 1 };
}

// Each group peels away by a different amount, then shares the same airspace again.
// These are steering influences. No bird has a slot in the formation.
function guidesAt(site, t, out, center, ahead) {
  route(site, t, center);
  route(site, t + 0.15, ahead);
  const vx = (ahead.x - center.x) / 0.15, vz = (ahead.z - center.z) / 0.15;
  const speed = Math.hypot(vx, vz);
  const fx = vx / speed, fz = vz / speed;
  const split = smooth(0.1, 0.88, Math.sin(t * 0.096 - 0.75 + site.phase * 0.15)
    * 0.76 + Math.sin(t * 0.153 + site.phase) * 0.28);
  for (let i = 0; i < out.length; i++) {
    const g = out[i];
    const side = i === 0 ? 0 : (i === 1 ? -1 : 0.84);
    const spread = side * (4 + split * 63);
    const trail = i === 0 ? 3 : -9 - split * (i === 1 ? 14 : 38);
    const flare = side * split * (0.29 + 0.31 * Math.cos(t * 0.096 - 0.75 + site.phase * 0.15));
    g.x = center.x + fx * trail + fz * spread;
    g.z = center.z + fz * trail - fx * spread;
    g.y = center.y + side * (2 + 10 * split);
    g.vx = vx + fz * speed * flare;
    g.vz = vz - fx * speed * flare;
    g.vy = (ahead.y - center.y) / 0.15;
    g.fx = fx;
    g.fz = fz;
  }
}

// Each site is smaller than the 768 m grid. The bitmask gives the grid a cheap repeating world address,
// and the 3D distance check also rejects any distant cells that share an address.
const cellKey = (x, z) => (x & GRID_MASK) * GRID_SIZE + (z & GRID_MASK);

export function createFlockMotion(site, capacity) {
  const birds = [];
  const cells = new Int32Array(GRID_SIZE * GRID_SIZE);
  const guides = [guide(), guide(), guide()];
  const center = guide(), ahead = guide();
  const random = randomStream(site.seed);
  let blend = 0;

  function addBird(settled) {
    const seed = random();
    const cohort = seed < 0.49 ? 0 : seed < 0.77 ? 1 : 2;
    const g = guides[cohort];
    // A random volume on first arrival. Later arrivals feed in behind their own group.
    const direction = random() * TAU, height = random() * 2 - 1;
    const extent = Math.cbrt(random());
    const spread = Math.sqrt(1 - height * height) * extent;
    const side = Math.sin(direction) * spread * (20 + 13 * blend);
    const along = Math.cos(direction) * spread * (32 + 17 * blend) - (settled ? 0 : 26 + random() * 14);
    const x = g.x + g.fx * along + g.fz * side;
    const y = g.y + height * extent * (10 + 7 * blend);
    const z = g.z + g.fz * along - g.fx * side;
    const vx = g.vx + random() * 2 - 1, vz = g.vz + random() * 2 - 1;
    birds.push({
      x, y, z, px: x, py: y, pz: z, vx, vy: g.vy, vz, nx: vx, ny: g.vy, nz: vz,
      pvx: vx, pvy: g.vy, pvz: vz,
      roll: 0, lastRoll: 0, life: settled ? 1 : 0, phase: random(), pace: (random() - 0.5) * 3,
      scale: 0.95 + random() * 0.22, cohort, cellX: 0, cellZ: 0, next: -1
    });
  }

  function reset(time, count, dusk) {
    birds.length = 0;
    blend = dusk;
    guidesAt(site, time, guides, center, ahead);
    for (let i = 0; i < count; i++) addBird(true);
  }

  function step(time, target, dusk) {
    blend += (dusk - blend) * CROW_STEP * 0.55;
    guidesAt(site, time, guides, center, ahead);
    const arrivals = Math.min(target, birds.length + Math.ceil(capacity * CROW_STEP * 0.27));
    while (birds.length < arrivals) addBird(false);

    cells.fill(-1);
    for (let i = 0; i < birds.length; i++) {
      const bird = birds[i];
      bird.cellX = Math.floor(bird.x / CELL);
      bird.cellZ = Math.floor(bird.z / CELL);
      const key = cellKey(bird.cellX, bird.cellZ);
      bird.next = cells[key];
      cells[key] = i;
    }

    const density = clamp(Math.cbrt(birds.length / 600), 0.46, 1.42);
    const ripple = time * 0.49 + site.phase;
    const longRadius = (67 + 12 * Math.sin(time * 0.141 + site.phase)) * density;
    const sideRadius = (34 + 9 * Math.sin(time * 0.187 + site.phase)) * density;
    const highRadius = (13 + 3 * Math.sin(time * 0.17)) * Math.sqrt(density);
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i], g = guides[b.cohort];
      let weight = 0, matchX = 0, matchY = 0, matchZ = 0;
      let gatherX = 0, gatherY = 0, gatherZ = 0, apartX = 0, apartY = 0, apartZ = 0;
      for (let ix = b.cellX - 1; ix <= b.cellX + 1; ix++) {
        for (let iz = b.cellZ - 1; iz <= b.cellZ + 1; iz++) {
          for (let j = cells[cellKey(ix, iz)]; j !== -1; j = birds[j].next) {
            if (j === i) continue;
            const other = birds[j];
            const x = other.x - b.x, y = other.y - b.y, z = other.z - b.z;
            const d2 = x * x + y * y + z * z;
            if (d2 >= NEIGHBOR_RADIUS_SQ) continue;
            const w = 1 - d2 / NEIGHBOR_RADIUS_SQ;
            weight += w;
            matchX += other.vx * w; matchY += other.vy * w; matchZ += other.vz * w;
            gatherX += x * w; gatherY += y * w; gatherZ += z * w;
            if (d2 < SEPARATION_SQ) {
              const away = 1 - d2 / SEPARATION_SQ;
              apartX -= x * away; apartY -= y * away; apartZ -= z * away;
            }
          }
        }
      }

      const offsetX = b.x - g.x, offsetZ = b.z - g.z;
      const along = offsetX * g.fx + offsetZ * g.fz;
      const side = offsetX * g.fz - offsetZ * g.fx;
      const wave = ripple - along * 0.052 + side * 0.054;
      const offsetY = b.y - g.y - Math.sin(wave) * (2 + 4 * blend);
      const stretch = along / longRadius, width = side / sideRadius, depth = offsetY / highRadius;
      const edge = Math.sqrt(stretch * stretch + width * width + depth * depth);
      const contain = clamp((edge - 0.56) * 0.28, 0, 0.67);
      const corkscrew = Math.cos(wave) * (0.65 + 0.6 * blend);
      const leaving = i >= target;
      const pace = b.pace + clamp(stretch, -1, 1) * 1.65 + (leaving ? 2.8 : 0);
      const inv = 1 / Math.max(1, weight);
      const align = weight * inv * 0.45;
      const steerX = g.vx * (1 - align) + (matchX * 0.45 + gatherX * 0.09) * inv
        + g.fx * pace + g.fz * corkscrew - offsetX * contain + clamp(apartX, -6, 6);
      const steerZ = g.vz * (1 - align) + (matchZ * 0.45 + gatherZ * 0.09) * inv
        + g.fz * pace - g.fx * corkscrew - offsetZ * contain + clamp(apartZ, -6, 6);
      const steerY = g.vy * 0.7 + (matchY * 0.29 + gatherY * 0.1) * inv
        - offsetY * (contain + 0.15) + clamp(apartY, -4, 4) + 0.65 * Math.sin(wave + b.phase * 4);

      // Limited turning response and cruise speed, including through a sharp bank of the group.
      b.nx = b.vx + clamp(steerX - b.vx, -6, 6) * CROW_STEP * 1.7;
      b.nz = b.vz + clamp(steerZ - b.vz, -6, 6) * CROW_STEP * 1.7;
      b.ny = b.vy + (clamp(steerY, -5, 5) - b.vy) * CROW_STEP * 2;
      const speed = Math.hypot(b.nx, b.nz);
      if (speed > 17) {
        b.nx *= 17 / speed;
        b.nz *= 17 / speed;
      } else if (speed < 5) {
        // Keep moving through the turn so a bird can recover from opposing steering forces.
        b.nx += g.fx * (5 - speed) * 0.27;
        b.nz += g.fz * (5 - speed) * 0.27;
      }
      b.life = clamp(b.life + CROW_STEP * (leaving ? -0.28 - 0.19 * b.phase : 0.39 + 0.23 * b.phase), 0, 1);
    }

    // Every bird read the same snapshot. Integrate together, preserving the previous state for rendering.
    for (const b of birds) {
      const lateral = (b.vz * b.nx - b.vx * b.nz) / (Math.max(4, Math.hypot(b.vx, b.vz)) * CROW_STEP);
      b.lastRoll = b.roll;
      b.roll += (clamp(-lateral / 9.8, -0.68, 0.68) - b.roll) * 0.24;
      b.px = b.x; b.py = b.y; b.pz = b.z;
      b.pvx = b.vx; b.pvy = b.vy; b.pvz = b.vz;
      b.vx = b.nx; b.vy = b.ny; b.vz = b.nz;
      b.x += b.vx * CROW_STEP;
      b.y += b.vy * CROW_STEP;
      b.z += b.vz * CROW_STEP;
    }
    while (birds.length > target && birds[birds.length - 1].life === 0) birds.pop();
  }

  return { birds, reset, step };
}
