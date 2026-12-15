// Accumulate high-resolution pointer events, then consume them at the frame rate.
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export function queueCameraDrag(camera, dx, dy) {
  camera.pointerMotion ??= { yaw: 0, pitch: 0, zoom: 0 };
  camera.pointerMotion.yaw = clamp(camera.pointerMotion.yaw - dx * 0.0035, -0.65, 0.65);
  camera.pointerMotion.pitch = clamp(camera.pointerMotion.pitch + dy * 0.0028, -0.3, 0.3);
}
export function queueCameraWheel(camera, event, now) {
  camera.pointerMotion ??= { yaw: 0, pitch: 0, zoom: 0 };
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 320 : 1;
  const dx = clamp(event.deltaX * scale, -160, 160), dy = clamp(event.deltaY * scale, -160, 160);
  const coarseWheel = event.deltaMode !== 0 || (!event.deltaX && Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 40);
  // Keep classification stable for the whole scroll gesture, including momentum events.
  if (!camera.wheelGesture || now - camera.wheelGesture.at > 220) camera.wheelGesture = { zoom: coarseWheel, at: now };
  camera.wheelGesture.at = now;
  if (event.ctrlKey || event.metaKey || event.shiftKey || camera.wheelGesture.zoom) {
    const sensitivity = event.ctrlKey ? 0.005 : 0.0018;
    camera.pointerMotion.zoom = clamp(camera.pointerMotion.zoom + dy * sensitivity, -0.45, 0.45);
  } else queueCameraDrag(camera, dx * 0.8, dy * 0.8);
}
export function updateCameraPointer(camera, dt) {
  const pending = camera.pointerMotion;
  if (!pending) return;
  const alpha = 1 - Math.exp(-Math.max(0, Math.min(dt, 0.1)) * 26);
  const yaw = pending.yaw * alpha, pitch = pending.pitch * alpha, zoom = pending.zoom * alpha;
  camera.orbitYawOffset += yaw;
  camera.orbitPitchOffset = clamp(camera.orbitPitchOffset + pitch, -0.32, 0.68);
  camera.zoomMultiplier = clamp(camera.zoomMultiplier * Math.exp(zoom), 0.45, 2.4);
  pending.yaw -= yaw; pending.pitch -= pitch; pending.zoom -= zoom;
  // Never build up hidden motion against a pitch/zoom limit.
  if (camera.orbitPitchOffset === -0.32 || camera.orbitPitchOffset === 0.68) pending.pitch = 0;
  if (camera.zoomMultiplier === 0.45 || camera.zoomMultiplier === 2.4) pending.zoom = 0;
}
export function clearCameraPointer(camera) {
  camera.pointerMotion = { yaw: 0, pitch: 0, zoom: 0 };
  camera.wheelGesture = null;
}
