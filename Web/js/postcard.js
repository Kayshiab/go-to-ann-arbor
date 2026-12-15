import { load, save } from '../lamp-game.js';

// Camera pose of the Graffiti Alley reference, photographed in first person.
const reference = {
  x: 487.458, y: 39.702, z: 15.053,
  yaw: Math.atan2(-0.11963, -0.99210), pitch: Math.asin(0.03780),
  halfHeightAtUnitDistance: 0.59956
};
const collectionKey = 'postcard-graffiti-alley';

function shotHint(camera) {
  const basis = camera.matrixWorld.elements;
  const yaw = Math.atan2(-basis[8], -basis[10]);
  const dx = reference.x - camera.position.x, dz = reference.z - camera.position.z;
  const distance = Math.hypot(dx, dz);
  if (distance > 30) return 'Find Graffiti Alley off E Liberty, or choose Visit alley.';
  if (distance > 1.5) {
    const forward = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    const right = -dx * Math.cos(yaw) + dz * Math.sin(yaw);
    if (Math.abs(right) > Math.abs(forward)) return right > 0 ? 'Move a little to your right.' : 'Move a little to your left.';
    return forward > 0 ? 'Step forward a little.' : 'Step back a little.';
  }
  if (Math.abs(camera.position.y - reference.y) > 1.2) return 'Take the shot from eye level on the alley floor.';
  const turn = reference.yaw - yaw;
  const yawError = Math.atan2(Math.sin(turn), Math.cos(turn));
  const tolerance = 7 * Math.PI / 180;
  if (Math.abs(yawError) > tolerance) return yawError > 0 ? 'Turn a little left.' : 'Turn a little right.';
  const pitchError = reference.pitch - Math.asin(Math.max(-1, Math.min(1, -basis[9])));
  if (Math.abs(pitchError) > tolerance) return pitchError > 0 ? 'Aim a little higher.' : 'Aim a little lower.';
  return '';
}

// Read only the rendered city, immediately after its frame, before WebGL clears the drawing buffer.
// A fixed angular crop keeps the two photos comparable as the window shape or camera FOV changes.
function photograph(source, camera, split) {
  const image = document.createElement('canvas');
  image.width = 480;
  image.height = 360;
  const ctx = image.getContext('2d');
  const viewWidth = split ? source.width / 2 : source.width;
  const height = source.height * reference.halfHeightAtUnitDistance * camera.projectionMatrix.elements[5];
  const width = height * image.width / image.height;
  const sw = Math.min(viewWidth, width), sh = Math.min(source.height, height);
  const dw = image.width * sw / width, dh = image.height * sh / height;
  ctx.fillStyle = '#161616';
  ctx.fillRect(0, 0, image.width, image.height);
  ctx.drawImage(source, (viewWidth - sw) / 2, (source.height - sh) / 2, sw, sh,
    (image.width - dw) / 2, (image.height - dh) / 2, dw, dh);
  return image.toDataURL('image/jpeg', 0.86);
}

export class PostcardChallenge {
  constructor(visitAlley) {
    const panel = document.getElementById('postcard-panel');
    const open = document.getElementById('open-postcard');
    this.feedback = document.getElementById('postcard-feedback');
    this.attempt = document.getElementById('postcard-attempt');
    this.photo = document.getElementById('postcard-photo');
    this.caption = document.getElementById('postcard-caption');
    this.pending = false;
    this.collected = load(collectionKey);
    open.onclick = () => {
      panel.hidden = false;
      open.setAttribute('aria-expanded', 'true');
      this.attempt.hidden = !this.collected;
      if (this.collected) {
        this.photo.src = this.collected;
        this.caption.textContent = 'Your postcard';
      }
      this.feedback.textContent = this.collected ? 'Graffiti Alley collected. You can take another shot.' : 'Match the reference on foot. Visit alley starts you at the entrance in first person.';
      document.getElementById('postcard-visit').focus();
    };
    document.getElementById('close-postcard').onclick = () => {
      this.pending = false;
      panel.hidden = true;
      open.setAttribute('aria-expanded', 'false');
      open.focus();
    };
    document.getElementById('postcard-visit').onclick = () => {
      visitAlley();
      this.feedback.textContent = 'Frame the painted can on the left and the dark doorway at the back.';
    };
    document.getElementById('postcard-shutter').onclick = () => { this.pending = true; };
  }

  capture(source, camera, split, onFoot) {
    this.pending = false;
    if (!onFoot) {
      this.feedback.textContent = 'Take your photo on foot. Visit alley starts you there.';
      return;
    }
    try {
      this.photo.src = photograph(source, camera, split);
    } catch {
      this.feedback.textContent = 'The camera could not capture this frame. Try again.';
      return;
    }
    this.attempt.hidden = false;
    const hint = shotHint(camera);
    this.caption.textContent = hint ? 'Your shot' : 'Your postcard';
    if (hint) {
      this.feedback.textContent = hint;
      return;
    }
    this.collected = this.photo.src;
    this.feedback.textContent = save(collectionKey, this.collected)
      ? 'Postcard matched! Your photo is saved in this browser.'
      : 'Postcard matched! Your photo is available for this session.';
  }
}
