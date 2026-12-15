import * as THREE from 'three/webgpu';

// Camera-space geometry. The stock and forearm enter from the lower right, while the
// muzzle sits farther forward and closer to the line of sight.
export const BLASTER_MUZZLE = new THREE.Vector3(0.137, -0.143, -1.12);
const stock = new THREE.Vector3(0.32, -0.31, -0.52);
const forward = BLASTER_MUZZLE.clone().sub(stock);
const barrelRotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), forward.clone().normalize());
const light = new THREE.Vector3(-0.55, 0.8, 0.65).normalize();

function blasterFaces() {
  const faces = [];
  const add = (geometry, color, matrix) => {
    const positions = geometry.attributes.position;
    const index = geometry.index;
    const count = index?.count ?? positions.count;
    const base = new THREE.Color(color);
    for (let i = 0; i < count; i += 3) {
      const corners = [i, i + 1, i + 2].map((j) => new THREE.Vector3()
        .fromBufferAttribute(positions, index ? index.getX(j) : j).applyMatrix4(matrix));
      const normal = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0])).normalize();
      const center = corners[0].clone().add(corners[1]).add(corners[2]).divideScalar(3);
      const shade = base.clone().multiplyScalar(0.52 + 0.48 * Math.max(0, normal.dot(light))).getStyle();
      faces.push({ corners, normal, center, shade });
    }
    geometry.dispose();
  };
  const local = (geometry, color, x, y, z) => {
    const pos = new THREE.Vector3(x, y, z).applyQuaternion(barrelRotation).add(stock);
    add(geometry, color, new THREE.Matrix4().compose(pos, barrelRotation, new THREE.Vector3(1, 1, 1)));
  };
  const tube = (r, length) => new THREE.CylinderGeometry(r, r, length, 11).rotateX(Math.PI / 2);
  const section = (a, b, top, bottom, color) => {
    const delta = b.clone().sub(a);
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize());
    const matrix = new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), rotation, new THREE.Vector3(1, 1, 1));
    add(new THREE.CylinderGeometry(top, bottom, delta.length(), 9), color, matrix);
  };

  local(new THREE.BoxGeometry(0.105, 0.115, 0.26), '#2369cc', 0, 0, -0.16);
  local(tube(0.033, 0.29), '#2e5294', 0, 0, -0.45);
  local(tube(0.048, 0.115), '#fa9b26', 0, 0, -0.32);
  local(tube(0.065, 0.078), '#ff8c29', 0, 0, -forward.length() + 0.039);
  local(tube(0.055, 0.006), '#352a38', 0, 0, -forward.length() - 0.001);
  local(new THREE.BoxGeometry(0.059, 0.13, 0.079).rotateX(-0.26), '#213b66', 0, -0.086, -0.11);
  local(new THREE.CylinderGeometry(0.031, 0.031, 0.057, 10), '#ffc351', 0, 0.09, -0.21);
  local(new THREE.SphereGeometry(1, 12, 8).scale(0.071, 0.050, 0.104), '#3d8bf0', 0, 0.157, -0.21);
  local(new THREE.SphereGeometry(1, 9, 5).scale(0.046, 0.011, 0.061), '#fbc249', 0, 0.218, -0.215);

  const palm = new THREE.Vector3(0.297, -0.397, -0.57);
  const wrist = new THREE.Vector3(0.371, -0.445, -0.54);
  section(wrist, new THREE.Vector3(0.53, -0.63, -0.43), 0.089, 0.056, '#55665a');
  section(palm, wrist, 0.045, 0.05, '#343d32');
  local(new THREE.SphereGeometry(1, 9, 6).scale(0.048, 0.052, 0.044), '#3d4837', 0.031, -0.097, -0.105);
  return faces;
}

export class FoamBlasterView {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext?.('2d');
    this.faces = blasterFaces();
    this.size = new THREE.Vector2();
    this.projection = new THREE.Matrix4();
    this.lastPose = '';
  }

  fit(rect) {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const { width, height } = rect;
    // Only the lower-right view is painted. The lens still uses the whole viewport.
    const left = width * 0.49, top = height * 0.48;
    Object.assign(this.canvas.style, {
      left: `${rect.left + left}px`, top: `${rect.top + top}px`,
      width: `${width - left}px`, height: `${height - top}px`,
    });
    this.canvas.width = Math.max(1, Math.round((width - left) * ratio));
    this.canvas.height = Math.max(1, Math.round((height - top) * ratio));
    this.size.set(width, height);
    this.crop = { left, top, ratio };
    this.lastPose = '';
  }

  draw(projection, recoil, reload) {
    if (!this.context || !this.crop) return;
    const pose = `${Math.round(recoil * 20)},${Math.round(reload * 20)}`;
    if (pose === this.lastPose && this.projection.equals(projection)) return;
    this.lastPose = pose;
    this.projection.copy(projection);
    const shift = new THREE.Vector3(0.025 * reload, -0.15 * reload, 0.048 * recoil);
    const ctx = this.context;
    const { left, top, ratio } = this.crop;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width / ratio, this.canvas.height / ratio);
    const visible = this.faces.filter(({ normal, center }) => normal.dot(center) + normal.dot(shift) < 0);
    visible.sort((a, b) => a.center.z - b.center.z);
    const point = new THREE.Vector3();
    for (const { corners, shade } of visible) {
      ctx.beginPath();
      corners.forEach((corner, i) => {
        point.copy(corner).add(shift).applyMatrix4(projection);
        const x = (point.x + 1) * this.size.x / 2 - left;
        const y = (1 - point.y) * this.size.y / 2 - top;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = shade;
      ctx.lineWidth = 0.5;
      ctx.fill();
      ctx.stroke();
    }
  }
}
