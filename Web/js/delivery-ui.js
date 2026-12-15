import * as THREE from 'three/webgpu';
import { DELIVERY_PICKUP, DELIVERY_DESTINATIONS, deliveryStops } from './delivery-data.js';
import { createDeliverySystem } from './delivery-system.js';

export function createDeliveryUI({ scene, cm, map, groundHeight }) {
  const pickup = { ...DELIVERY_PICKUP, y: groundHeight(DELIVERY_PICKUP.x, DELIVERY_PICKUP.z) };
  const destinations = DELIVERY_DESTINATIONS.map(d => ({ ...d, y: groundHeight(d.x, d.z) }));
  const system = createDeliverySystem({ pickup, destinations });
  const root = document.createElement('section');
  root.id = 'delivery-panel'; root.setAttribute('aria-label', 'Food delivery');
  root.innerHTML = `<div class="delivery-eyebrow">PIZZA DELIVERY</div>
    <h2 class="delivery-objective"></h2>
    <p class="delivery-result" role="status" aria-live="polite"></p>
    <p class="delivery-description"></p><p class="delivery-progress"></p><p class="delivery-hint"></p>
    <div class="delivery-actions"><button type="button" data-delivery="action">Start delivery []]</button>
    <button type="button" data-delivery="cancel" hidden>Cancel</button>
    <button type="button" data-delivery="find">Find pickup on map</button></div>
    <small>Car, bike or foot · Orders end on reload</small>`;
  // (in the top-left column with the other features' cards, student-features)
  (document.querySelector('.hud-top-left') || document.body).appendChild(root);
  const description = root.querySelector('.delivery-description');
  const eyebrow = root.querySelector('.delivery-eyebrow');
  const objective = root.querySelector('.delivery-objective'), progress = root.querySelector('.delivery-progress');
  const hint = root.querySelector('.delivery-hint'), result = root.querySelector('.delivery-result');
  const action = root.querySelector('[data-delivery="action"]'), cancel = root.querySelector('[data-delivery="cancel"]');
  const find = root.querySelector('[data-delivery="find"]');
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.7, 3.2, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.9, depthWrite: false })
  );
  ring.name = 'DeliveryObjective';
  scene.add(ring);
  // Joe's mapped storefront is recessed behind another facade. Mark the outdoor handoff itself.
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const signTexture = new THREE.CanvasTexture(canvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture }));
  sign.name = 'DeliverySign';
  sign.scale.set(3.6, 0.9, 1);
  scene.add(sign);
  function markTarget(at) {
    ctx.fillStyle = '#202630'; ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#ffc857'; ctx.fillRect(0, 0, 10, 128);
    ctx.textAlign = 'center'; ctx.font = 'bold 54px system-ui';
    ctx.fillText(at.name, 256, 62, 470);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 32px system-ui';
    ctx.fillText(at === pickup ? 'CURBSIDE PICKUP' : 'PIZZA DROP-OFF', 256, 106);
    signTexture.needsUpdate = true;
    sign.position.set(at.x, at.y + 2.4, at.z);
    ring.position.set(at.x, at.y, at.z);
    // Follow the slope and raised curb instead of letting the uphill side disappear.
    const vertices = ring.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = at.x + vertices.getX(i), z = at.z + vertices.getZ(i);
      vertices.setY(i, groundHeight(x, z) - at.y + 0.28);
    }
    vertices.needsUpdate = true;
    ring.geometry.computeBoundingSphere();
    // The city disables automatic world-matrix updates. These markers only move on handoff.
    sign.updateMatrixWorld(true);
    ring.updateMatrixWorld(true);
    map.deliveryObjective = at;
    map.deliveryRoute = null;
    if (at !== pickup) map.setDeliveryRoute(deliveryStops(cm.getActiveEntity().position, at));
    map.queueFullMap();
  }

  function player() {
    const e = cm.getActiveEntity(), p = cm.entities.person, mode = cm.activeMode;
    const car = cm.entities.car, kind = cm.carLook?.kind;
    const supported = !p.onBus && (mode === 'person' || mode === 'cyclist' ||
      (mode === 'car' && !car.machine && !car.train && kind !== 'train' && (!car.bike || ['bicycle', 'ebike'].includes(kind))));
    const speed = e.speed;
    const horizontalSpeed = mode === 'car' ? Math.hypot(Math.sin(e.heading) * speed + (e.vx ?? 0), Math.cos(e.heading) * speed + (e.vz ?? 0)) : Math.abs(speed);
    const focused = document.activeElement;
    const typing = focused && (['INPUT', 'TEXTAREA', 'SELECT'].includes(focused.tagName) || focused.isContentEditable);
    const modal = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(el => !el.classList.contains('hidden') && !el.hidden && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length);
    return { x: e.position.x, y: e.position.y, z: e.position.z, horizontalSpeed, supported,
      grounded: !e.airborne && !e.tumble && (mode !== 'person' || e.grounded !== false) && !p.fallen && !p.chute && !e.jumping && !p.swimming && Math.abs(e.position.y - groundHeight(e.position.x, e.position.z)) < 3,
      interactionBlocked: !!(typing || map.isFullMapOpen || modal || document.querySelector('.popover:popover-open') || p.golf || p.fishing || p.sitting || p.swing) };
  }
  const duration = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function render() {
    root.hidden = map.isFullMapOpen;
    const p = player(); system.update(p);
    const s = system.snapshot(), at = s.target, reason = system.eligibility(p);
    const active = s.status === 'active', r = s.result;
    if (map.deliveryObjective !== at) markTarget(at);
    put(eyebrow, active ? 'JOE’S PIZZA · IN TRANSIT' : 'PIZZA DELIVERY');
    const heading = active ? `Deliver to ${at.name}` : "Pick up at Joe's Pizza";
    const details = active ? `${at.order} ${at.directions}` : at.directions;
    const distance = Math.hypot(p.x - at.x, p.z - at.z);
    put(progress, `${Math.round(distance)} m straight-line${active ? ` · ${duration(s.elapsedSeconds)} elapsed` : ''}`);
    const nearby = distance <= at.radius;
    const ready = active ? 'You have arrived. Deliver your order.' : 'Ready for pickup.';
    put(hint, nearby && !r ? reason || ready : '');
    if (r) {
      const completed = r.outcome === 'completed';
      put(objective, completed ? 'Delivery complete' : 'Delivery canceled');
      put(result, completed ? `Delivered to ${r.destination.name} in ${duration(r.elapsedSeconds)}!` : r.reason);
      put(description, 'Return to Joe’s Pizza for the next order.');
    } else {
      put(objective, heading);
      put(description, details);
      put(result, '');
    }
    put(action, r ? 'Dismiss result []]' : active ? 'Deliver order []]' : 'Start delivery []]');
    action.disabled = !r && !!reason;
    cancel.hidden = !active;
    put(find, active ? 'Find destination on map' : 'Find pickup on map');
  }
  function act() {
    const p = player(); system.update(p);
    const s = system.snapshot();
    if (s.status === 'result') system.dismiss();
    else if (s.status === 'active') system.deliver(p);
    else system.start(p);
    render();
  }
  const onCancel = () => { system.cancel('Delivery canceled by you'); render(); };
  const onFind = () => {
    const at = system.snapshot().target;
    map.setDeliveryRoute(deliveryStops(cm.getActiveEntity().position, at));
    map.showDeliveryRoute();
  };
  const onKey = e => {
    if (e.code !== 'BracketRight' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || player().interactionBlocked) return;
    e.preventDefault(); act();
  };
  const onVisibility = () => system.setVisible(!document.hidden);
  action.addEventListener('click', act); cancel.addEventListener('click', onCancel); find.addEventListener('click', onFind);
  window.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onVisibility); onVisibility(); render();
  return {
    update: render,
    cancel(reason) { system.cancel(reason); map.deliveryRoute = null; render(); },
    reset() { system.reset(); map.deliveryRoute = null; render(); },
    dispose() {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      root.remove();
      sign.removeFromParent(); sign.material.dispose(); signTexture.dispose();
      ring.removeFromParent(); ring.geometry.dispose(); ring.material.dispose();
      map.deliveryObjective = null;
      map.deliveryRoute = null;
    }
  };
}
