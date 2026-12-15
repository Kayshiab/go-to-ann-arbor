const ASSETS = new URL('../data/map-imagery/', import.meta.url);
const AERIAL_ZOOM = 0.035;
const AERIAL_FULL_ZOOM = 0.072;
const AERIAL_FEATHER_METRES = 224;
const DETAIL_ZOOM = 0.28;
const CONCURRENT_TILES = 4;

function image(file) {
  return new Promise(resolve => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = new URL(file, ASSETS).href;
  });
}

export async function loadImageryManifest() {
  const response = await fetch(new URL('manifest.json', ASSETS));
  if (!response.ok) throw new Error('Imagery manifest unavailable');
  const manifest = await response.json();
  if (manifest.version !== 1) throw new Error('Unsupported imagery manifest');
  return manifest;
}

export async function loadPhotoLayer(info) {
  if (!info?.file || !Array.isArray(info.bounds) || info.bounds.length !== 4 ||
      !info.bounds.every(Number.isFinite)) return null;
  const [west, north, east, south] = info.bounds;
  if (east <= west || south <= north) return null;
  const photo = await image(info.file);
  return photo?.naturalWidth > 1 && photo.naturalHeight > 1 ? { ...info, photo } : null;
}

function intersects(v, [x0, z0, x1, z1]) {
  return v.minX < x1 && v.maxX > x0 && v.minZ < z1 && v.maxZ > z0;
}

function paint(ctx, img, [x0, z0, x1, z1]) {
  ctx.drawImage(img, x0, z0, x1 - x0, z1 - z0);
}

// Blend into the regional mosaic near the edge of the aerial survey.
function feather(photo, xWidth, yWidth, edges) {
  const canvas = document.createElement('canvas');
  const { naturalWidth: w, naturalHeight: h } = photo;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(photo, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  const strips = [
    [0, 0, xWidth, 0], [w, 0, w - xWidth, 0],
    [0, 0, 0, yWidth], [0, h, 0, h - yWidth]
  ];
  for (const edge of edges) {
    const gradient = ctx.createLinearGradient(...strips[edge]);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(1, 'black');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
  }
  return canvas;
}

export class MapImagery {
  constructor(onChange, { maxTiles = 20 } = {}) {
    this.onChange = onChange;
    this.maxTiles = maxTiles;
    this.state = 'idle';
    this.tiles = new Map();
    this.loading = new Set();
    this.missing = new Set();
    this.wanted = [];
    this.released = false;
  }

  async open() {
    if (this.state !== 'idle') return;
    this.state = 'loading';
    try {
      const manifest = await loadImageryManifest();
      this.manifest = manifest;
      await Promise.all(['satellite', 'aerial'].map(async kind => {
        const layer = await loadPhotoLayer(manifest[kind]);
        if (this.released || !layer) return;
        this[kind] = layer;
        this.state = 'ready';
        this.onChange('base');
      }));
      if (!this.satellite && !this.aerial) throw new Error('Imagery did not load');
      if (this.satellite && this.aerial && !this.released) {
        this.aerial.photo = feather(this.aerial.photo, 28, 28, [0, 1, 2, 3]);
        this.onChange('base');
      }
    } catch {
      this.state = 'unavailable';
      if (!this.released) this.onChange('base');
    }
  }

  release() {
    this.released = true;
    this.wanted.length = 0;
    this.tiles.clear();
    this.satellite = this.aerial = null;
  }

  pause() {
    this.wanted.length = 0;
  }

  drawBase(ctx, v, overview = false) {
    const satellite = this.satellite;
    const aerial = this.aerial;
    const hasSatellite = satellite && intersects(v, satellite.bounds);
    const hasAerial = aerial && intersects(v, aerial.bounds);
    const t = Math.max(0, Math.min(1, (v.s - AERIAL_ZOOM) / (AERIAL_FULL_ZOOM - AERIAL_ZOOM)));
    const alpha = !hasSatellite || overview ? 1 : t * t * (3 - 2 * t);
    const useAerial = hasAerial && alpha > 0;
    const sources = [];
    if (hasSatellite) {
      const [x0, z0, x1, z1] = aerial?.bounds ?? [0, 0, 0, 0];
      const m = AERIAL_FEATHER_METRES;
      const covered = useAerial && alpha === 1 && v.minX >= x0 + m && v.maxX <= x1 - m &&
        v.minZ >= z0 + m && v.maxZ <= z1 - m;
      if (!covered) {
        paint(ctx, satellite.photo, satellite.bounds);
        sources.push(satellite.credit);
      }
    }
    if (useAerial) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      paint(ctx, aerial.photo, aerial.bounds);
      ctx.restore();
      sources.push(aerial.credit);
    }
    return { sources, useAerial };
  }

  draw(ctx, v) {
    const { sources, useAerial } = this.drawBase(ctx, v);
    if (useAerial && v.s * v.dpr >= DETAIL_ZOOM) this.drawDetail(ctx, v);
    else this.pause();
    return sources;
  }

  drawDetail(ctx, v) {
    const { col0, row0, cols, rows, size } = this.manifest.tiles;
    const visible = [];
    const lastCol = Math.min(col0 + cols - 1, Math.ceil(v.maxX / size) - 1);
    const lastRow = Math.min(row0 + rows - 1, Math.ceil(v.maxZ / size) - 1);
    for (let row = Math.max(row0, Math.floor(v.minZ / size)); row <= lastRow; row++) {
      for (let col = Math.max(col0, Math.floor(v.minX / size)); col <= lastCol; col++) {
        const key = `${col}_${row}`;
        const distance = Math.hypot((col + 0.5) * size - v.cx, (row + 0.5) * size - v.cz);
        visible.push({ key, col, row, distance });
      }
    }
    visible.sort((a, b) => a.distance - b.distance);
    const priority = visible.slice(0, this.maxTiles);
    this.wanted = priority.map(tile => tile.key);
    while (this.tiles.size > this.maxTiles) this.tiles.delete(this.tiles.keys().next().value);
    for (const { key, col, row } of priority) {
      const tile = this.tiles.get(key);
      if (!tile) continue;
      this.tiles.delete(key);
      this.tiles.set(key, tile);
      ctx.drawImage(tile, col * size, row * size, size, size);
    }
    this.requestTiles();
  }

  requestTiles() {
    for (const key of this.wanted) {
      if (this.loading.size >= CONCURRENT_TILES) break;
      if (this.tiles.has(key) || this.loading.has(key) || this.missing.has(key)) continue;
      this.loading.add(key);
      image(`naip/${key}.jpg`).then(tile => {
        this.loading.delete(key);
        if (this.released) return;
        if (!tile) this.missing.add(key);
        else if (this.wanted.includes(key)) {
          if (this.tiles.size === this.maxTiles) {
            const unwanted = [...this.tiles.keys()].find(id => !this.wanted.includes(id));
            this.tiles.delete(unwanted ?? this.tiles.keys().next().value);
          }
          const [col, row] = key.split('_').map(Number);
          const { col0, row0, cols, rows } = this.manifest.tiles;
          const edges = [];
          if (col === col0) edges.push(0);
          if (col === col0 + cols - 1) edges.push(1);
          if (row === row0) edges.push(2);
          if (row === row0 + rows - 1) edges.push(3);
          this.tiles.set(key, this.satellite && edges.length ? feather(tile, 150, 150, edges) : tile);
          this.onChange('detail');
        }
        this.requestTiles();
      });
    }
  }
}
