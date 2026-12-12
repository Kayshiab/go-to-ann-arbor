// The yardage book and radar use the same north-up or tee-to-pin map projection.
const LAYERS = [['fairways', '#518455'], ['tees', '#73a664'], ['greens', '#8fbd70'],
  ['bunkers', '#e6c98e'], ['water', '#498eae']];
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

class GolfHoleMap {
  constructor(canvas, hole, terrain, holeUp = false) {
    this.canvas = canvas;
    this.hole = hole;
    this.width = canvas.width;
    this.height = canvas.height;
    const [tx, tz] = hole.tee;
    const dx = hole.pin[0] - tx, dz = hole.pin[1] - tz;
    const length = Math.hypot(dx, dz);
    const fx = holeUp && length ? dx / length : 0;
    const fz = holeUp && length ? dz / length : -1;
    this.project = (x, z) => [-(x - tx) * fz + (z - tz) * fx, -(x - tx) * fx - (z - tz) * fz];
    const xs = [], ys = [];
    for (let i = 0; i < hole.line.length; i += 2) {
      const [x, y] = this.project(hole.line[i], hole.line[i + 1]);
      xs.push(x); ys.push(y);
    }
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    this.home = [(left + right) / 2, (top + bottom) / 2];
    this.fitScale = Math.min(this.width / (right - left + 48), this.height / (bottom - top + 48));
    this.layers = LAYERS.map(([key, color]) => {
      const path = new Path2D();
      for (const area of terrain[key]) {
        for (const ring of area.rings) this.trace(path, ring, true);
      }
      return [path, color];
    });
    this.route = new Path2D();
    this.trace(this.route, hole.line);
    this.backdrop = document.createElement('canvas');
    this.backdrop.width = this.width;
    this.backdrop.height = this.height;
    this.fit();
  }

  trace(path, points, close = false) {
    if (points.length < 2) return;
    path.moveTo(...this.project(points[0], points[1]));
    for (let i = 2; i < points.length; i += 2) path.lineTo(...this.project(points[i], points[i + 1]));
    if (close) path.closePath();
  }

  fit() {
    this.zoom = 1;
    this.center = [...this.home];
    this.dirty = true;
  }

  centerOn(x, z) {
    this.center = this.project(x, z);
    this.dirty = true;
  }

  get scale() { return this.fitScale * this.zoom; }

  pan(dx, dy) {
    if (!dx && !dy) return;
    this.center[0] -= dx / this.scale;
    this.center[1] -= dy / this.scale;
    this.dirty = true;
  }

  zoomAt(factor, x = this.width / 2, y = this.height / 2) {
    const next = clamp(this.zoom * factor, 1, 8);
    if (next === this.zoom) return;
    const delta = 1 / this.scale - 1 / (this.fitScale * next);
    this.center[0] += (x - this.width / 2) * delta;
    this.center[1] += (y - this.height / 2) * delta;
    this.zoom = next;
    this.dirty = true;
  }

  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return [(event.clientX - rect.left) * this.width / rect.width,
      (event.clientY - rect.top) * this.height / rect.height];
  }

  drawBackdrop() {
    if (!this.dirty) return;
    const ctx = this.backdrop.getContext('2d'), scale = this.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#223b2e';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.setTransform(scale, 0, 0, scale, this.width / 2 - this.center[0] * scale, this.height / 2 - this.center[1] * scale);
    for (const [path, color] of this.layers) {
      ctx.fillStyle = color;
      ctx.fill(path, 'evenodd');
    }
    ctx.strokeStyle = '#f2f9df80';
    ctx.lineWidth = 1 / scale;
    ctx.setLineDash([4 / scale, 4 / scale]);
    ctx.stroke(this.route);
    this.dirty = false;
  }

  draw(ball, shot = null) {
    this.drawBackdrop();
    const ctx = this.canvas.getContext('2d'), scale = this.scale;
    const map = (x, z) => {
      const [u, v] = this.project(x, z);
      return [this.width / 2 + (u - this.center[0]) * scale, this.height / 2 + (v - this.center[1]) * scale];
    };
    ctx.drawImage(this.backdrop, 0, 0);
    ctx.font = 'bold 12px system-ui';
    const marker = ([x, z], color, label) => {
      const [px, py] = map(x, z);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, shot ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (label) ctx.fillText(label, Math.min(this.width - ctx.measureText(label).width, px + 6), py - 4);
    };
    if (shot) {
      const [x, y] = map(ball.x, ball.z);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(...map(ball.x + Math.cos(shot.aim) * shot.reach, ball.z + Math.sin(shot.aim) * shot.reach));
      ctx.strokeStyle = '#ffffff78';
      ctx.lineWidth = 1;
      ctx.stroke();
      const { preview, putt } = shot;
      if (preview?.rollout.length) {
        ctx.beginPath();
        for (const [i, [x, , z]] of preview.rollout.entries()) {
          if (i === 0) ctx.moveTo(...map(x, z));
          else ctx.lineTo(...map(x, z));
        }
        ctx.strokeStyle = '#ffdc75';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      if (preview && !putt) marker([preview.carry[0], preview.carry[2]], '#ffdc75', 'Carry');
      if (preview) marker([preview.end[0], preview.end[2]], '#ffdc75', 'Finish');
    }
    marker(this.hole.tee, '#c6edb5', shot && 'Tee');
    marker(this.hole.pin, '#ff9e92', shot && 'Pin');
    const [px, py] = map(ball.x, ball.z), inset = 8;
    if (shot || (px >= inset && px <= this.width - inset && py >= inset && py <= this.height - inset)) {
      marker([ball.x, ball.z], '#fff', shot && 'Ball');
    } else {
      const dx = px - this.width / 2, dy = py - this.height / 2;
      const t = Math.min((this.width / 2 - inset) / Math.abs(dx), (this.height / 2 - inset) / Math.abs(dy));
      ctx.save();
      ctx.translate(this.width / 2 + dx * t, this.height / 2 + dy * t);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, 4); ctx.lineTo(-4, -4); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  bindNavigation(redraw) {
    const canvas = this.canvas, pointers = new Map();
    const pair = () => {
      const [a, b] = pointers.values();
      return b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])] : [...a, 0];
    };
    canvas.onpointerdown = (event) => {
      if (event.button !== 0 || pointers.size >= 2) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, this.point(event));
      canvas.focus({ preventScroll: true });
    };
    canvas.onpointermove = (event) => {
      if (!pointers.has(event.pointerId)) return;
      const [x, y, distance] = pair();
      pointers.set(event.pointerId, this.point(event));
      const [nextX, nextY, nextDistance] = pair();
      this.pan(nextX - x, nextY - y);
      if (distance > 0 && nextDistance > 0) this.zoomAt(nextDistance / distance, nextX, nextY);
      redraw();
    };
    canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = (event) => pointers.delete(event.pointerId);
    canvas.onwheel = (event) => {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.height : 1);
      this.zoomAt(Math.exp(clamp(-delta * 0.002, -1, 1)), ...this.point(event));
      redraw();
    };
  }
}

export { GolfHoleMap };
