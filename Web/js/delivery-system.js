// Mission rules have no browser/renderer dependency. Time is injected in milliseconds.
export function createDeliverySystem({ pickup, destinations, now = () => performance.now(), choose }) {
  if (!destinations.length) throw new Error('Delivery needs a destination');
  let status = 'idle', order = null, result = null, lastDestination = null, sequence = 0;
  let elapsed = 0, sampledAt = now(), visible = true;
  const tick = () => {
    const t = now();
    if (status === 'active' && visible) elapsed += Math.max(0, t - sampledAt) / 1000;
    sampledAt = t;
  };
  const target = () => status === 'active' ? order.destination : pickup;
  function eligibility(player, at = target()) {
    if (!player || ![player.x, player.y, player.z, player.horizontalSpeed, at.y].every(Number.isFinite)) return 'Waiting for a safe position';
    if (player.interactionBlocked) return 'Finish your activity or close the map to interact';
    if (!player.supported) return 'Use a car, bicycle, or walk';
    if (Math.hypot(player.x - at.x, player.z - at.z) > at.radius) return `Approach ${at.name}`;
    if (!player.grounded || Math.abs(player.y - at.y) > 3) return 'Reach the pickup or drop-off at ground level';
    if (player.horizontalSpeed < 0 || player.horizontalSpeed >= 1) return 'Stop before picking up or delivering';
    return '';
  }
  function cancel(reason = 'Delivery canceled') {
    if (status !== 'active') return false;
    tick();
    result = { outcome: 'canceled', destination: order.destination, elapsedSeconds: elapsed, reason };
    status = 'result'; order = null;
    return true;
  }
  return {
    eligibility,
    start(player) {
      if (status !== 'idle' || !visible || eligibility(player, pickup)) return false;
      const options = destinations.filter(d => destinations.length === 1 || d.id !== lastDestination);
      const next = (destinations.findIndex(d => d.id === lastDestination) + 1) % destinations.length;
      const index = choose ? Math.max(0, Math.min(options.length - 1, Math.floor(choose(options.length)) || 0)) : 0;
      const destination = choose ? options[index] : destinations[next]; lastDestination = destination.id;
      order = { id: ++sequence, destination }; result = null;
      elapsed = 0; sampledAt = now(); status = 'active';
      return true;
    },
    deliver(player) {
      if (status !== 'active' || !visible || eligibility(player)) return false;
      tick();
      result = { outcome: 'completed', destination: order.destination, elapsedSeconds: elapsed };
      status = 'result'; order = null;
      return true;
    },
    cancel,
    dismiss() { if (status === 'result') { status = 'idle'; result = null; } },
    reset() { status = 'idle'; order = result = null; elapsed = 0; lastDestination = null; sampledAt = now(); },
    setVisible(value) { tick(); visible = value; },
    update(player) { tick(); if (status === 'active' && !player.supported) cancel('Delivery canceled: unsupported transport'); },
    snapshot() { tick(); return { status, order, result, elapsedSeconds: elapsed, target: target() }; }
  };
}
