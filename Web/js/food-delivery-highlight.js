import * as THREE from 'three/webgpu';
import { deliveryBuildingTargets, deliveryShopBuildings, deliveryBuildingDistance, findDeliveryBuilding } from './food-delivery-buildings.js';
import { LIFT } from './ground-lifts.js';
export function deliverySpotGeometry(stop, groundHeight, radius = 3.3) {
  const ring = new THREE.RingGeometry(radius - 0.8, radius, 40).rotateX(-Math.PI / 2);
  const positions = ring.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = stop.x + positions.getX(i), z = stop.z + positions.getZ(i);
    positions.setXYZ(i, x, groundHeight(x, z) + LIFT.lawn + 0.02, z);
  }
  ring.computeVertexNormals(); ring.computeBoundingBox(); ring.computeBoundingSphere();
  return ring;
}

export function deliveryZoneGeometry(building, radius, groundHeight) {
  // Clip a shared ground mesh to the interaction distance; triangles never overlap at wall/corner joins.
  const ring = building.polygon.outer;
  const minX = Math.min(...ring.map((p) => p.x)) - radius, maxX = Math.max(...ring.map((p) => p.x)) + radius;
  const minZ = Math.min(...ring.map((p) => p.z)) - radius, maxZ = Math.max(...ring.map((p) => p.z)) + radius;
  const step = Math.max(1, (maxX - minX) / 160, (maxZ - minZ) / 160);
  const cols = Math.ceil((maxX - minX) / step), rows = Math.ceil((maxZ - minZ) / step);
  const points = [], vertices = [], indices = [], intersections = new Map(), midpoints = new Map();
  for (let z = 0; z <= rows; z++) {
    for (let x = 0; x <= cols; x++) {
      const p = { x: minX + (maxX - minX) * x / cols, z: minZ + (maxZ - minZ) * z / rows,
        id: points.length, index: -1 };
      p.distance = deliveryBuildingDistance(building, p); points.push(p);
    }
  }
  let nextId = points.length;
  const midpoint = (a, b) => {
    const key = a.id < b.id ? `${a.id},${b.id}` : `${b.id},${a.id}`;
    if (!midpoints.has(key)) {
      const p = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, id: nextId++, index: -1 };
      p.distance = deliveryBuildingDistance(building, p); midpoints.set(key, p);
    }
    return midpoints.get(key);
  };
  const vertex = (p) => {
    if (p.index < 0) {
      p.index = vertices.length / 3;
      vertices.push(p.x, groundHeight(p.x, p.z) + LIFT.lawn + 0.02, p.z);
    }
    return p.index;
  };
  const intersect = (a, b) => {
    if (a.distance === radius) return a;
    if (b.distance === radius) return b;
    const key = a.id < b.id ? `${a.id},${b.id}` : `${b.id},${a.id}`;
    if (intersections.has(key)) return intersections.get(key);
    let inside = a.distance <= radius ? a : b, outside = a.distance > radius ? a : b;
    for (let i = 0; i < 18; i++) {
      const p = { x: (inside.x + outside.x) / 2, z: (inside.z + outside.z) / 2 };
      p.distance = deliveryBuildingDistance(building, p);
      if (p.distance <= radius) inside = p; else outside = p;
    }
    const point = { x: inside.x, z: inside.z, distance: inside.distance, index: -1 };
    intersections.set(key, point); return point;
  };
  const clip = (triangle, depth = 0) => {
    // Building interiors are already hidden by the building model; omit their needless ground fill.
    if (triangle.every((p) => p.distance === 0) || triangle.every((p) => p.distance > radius)) return;
    const polygon = [];
    for (let i = 0; i < triangle.length; i++) {
      const a = triangle[i], b = triangle[(i + 1) % triangle.length];
      const inA = a.distance <= radius, inB = b.distance <= radius;
      if (inA) polygon.push(a);
      if (inA !== inB) polygon.push(intersect(a, b));
    }
    const faces = [];
    for (let i = 1; i + 1 < polygon.length; i++) {
      const a = polygon[0], b = polygon[i], c = polygon[i + 1];
      if (Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) > 1e-8) {
        faces.push([a, b, c]);
      }
    }
    const outside = ([a, b, c]) => [
      { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, { x: (b.x + c.x) / 2, z: (b.z + c.z) / 2 },
      { x: (c.x + a.x) / 2, z: (c.z + a.z) / 2 }, { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 }
    ].some((p) => deliveryBuildingDistance(building, p) > radius + 0.005);
    // A triangle can bridge two valid walls across an invalid courtyard corner. Refine those joins.
    const checked = faces.map((face) => ({ face, outside: outside(face) }));
    if (checked.some((entry) => entry.outside) && depth < 8) {
      const [a, b, c] = triangle, ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
      for (const face of [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]) clip(face, depth + 1);
      return;
    }
    for (const entry of checked) if (!entry.outside) indices.push(...entry.face.map(vertex));
  };
  for (let z = 0; z < rows; z++) {
    for (let x = 0; x < cols; x++) {
      const a = points[z * (cols + 1) + x], b = points[z * (cols + 1) + x + 1];
      const c = points[(z + 1) * (cols + 1) + x + 1], d = points[(z + 1) * (cols + 1) + x];
      clip([a, b, c]); clip([a, c, d]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); geometry.setIndex(indices);
  geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}

export function deliveryHighlightGeometry(building) {
  // The city's building meshes use world coordinates. Build the overlay in that same frame directly.
  const vertices = [], rings = [building.polygon.outer, ...building.polygon.holes];
  const bottom = building.bottom, top = building.top;
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      vertices.push(a.x, bottom, a.z, b.x, bottom, b.z, b.x, top, b.z,
        a.x, bottom, a.z, b.x, top, b.z, a.x, top, a.z);
    }
  }
  const contour = rings[0].map((p) => new THREE.Vector2(p.x, p.z));
  const holes = rings.slice(1).map((ring) => ring.map((p) => new THREE.Vector2(p.x, p.z)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holes);
  const points = contour.concat(...holes);
  for (const face of faces) {
    for (const i of face) vertices.push(points[i].x, top, points[i].y);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// A small overlay independent of the GPS waypoint, which players can clear themselves.
export class FoodDeliveryHighlight {
  constructor({ scene, colliders, shopBays = [], groundHeight }) {
    this.groundHeight = groundHeight;
    this.buildings = deliveryBuildingTargets(colliders, groundHeight);
    this.shopBuildings = deliveryShopBuildings(shopBays, groundHeight);
    this.group = new THREE.Group(); this.group.name = 'FoodDeliveryHighlight';
    this.group.visible = false; scene.add(this.group);
    this.fill = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.13,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.outline = new THREE.LineBasicNodeMaterial({ transparent: true, opacity: 0.85,
      depthTest: false, depthWrite: false, fog: false });
    this.spot = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.9,
      depthTest: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.zone = new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.2,
      depthTest: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  }

  deliveryArea(stop) { return findDeliveryBuilding(this.buildings, stop); }

  _clear() {
    for (const child of [...this.group.children]) { child.geometry.dispose(); this.group.remove(child); }
    this.group.visible = false;
  }

  _mesh(geometry, material, position) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position); mesh.renderOrder = 1000;
    this.group.add(mesh); return mesh;
  }

  update(status) {
    const stop = status.state === 'active' ? status.stop : null;
    const key = stop ? `${status.stage}|${stop.x}|${stop.z}|${stop.sign ?? ''}|${status.radius ?? 5}` : '';
    if (key === this.key) return;
    this.key = key; this._clear();
    if (!stop) return;
    const color = status.carrying ? 0x66ffc4 : 0xffd24a;
    for (const material of [this.fill, this.outline, this.spot, this.zone]) material.color.setHex(color);
    const building = status.building || this.shopBuildings.get(stop.sign) || findDeliveryBuilding(this.buildings, stop);
    if (building) {
      const geometry = deliveryHighlightGeometry(building);
      this._mesh(geometry, this.fill, new THREE.Vector3());
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), this.outline);
      edges.renderOrder = 1001; this.group.add(edges);
    }
    const radius = status.radius ?? 5;
    const zone = status.carrying && building;
    this._mesh(zone ? deliveryZoneGeometry(building, radius, this.groundHeight)
      : deliverySpotGeometry(stop, this.groundHeight, status.carrying ? radius : 3.3),
      zone ? this.zone : this.spot, new THREE.Vector3());
    this.group.visible = true;
  }

  dispose() {
    this._clear(); this.group.removeFromParent();
    this.fill.dispose(); this.outline.dispose(); this.spot.dispose(); this.zone.dispose();
  }
}
