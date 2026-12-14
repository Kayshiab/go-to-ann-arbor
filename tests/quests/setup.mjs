// Loaded before the quest tests (node --test --import ./tests/quests/setup.mjs): the page's import map for three.js,
// the Lamp runtime swapped for an in-memory stand-in, and a fake window and document in place before any game
// module loads.
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installWindow, resetDocument } from './dom.mjs';

const WEB = new URL('../../Web/', import.meta.url);
const STUB = new URL('./lamp-game-stub.js', import.meta.url).href;
const MAP = { three: 'three-fork/three.webgpu.js', 'three/webgpu': 'three-fork/three.webgpu.js', 'three/tsl': 'three-fork/three.tsl.js' };

registerHooks({
  resolve(spec, ctx, next) {
    if (MAP[spec]) return { url: new URL(MAP[spec], WEB).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL('three/addons/' + spec.slice(13), WEB).href, shortCircuit: true };
    const r = next(spec, ctx);
    // (the runtime, however it's reached: '../lamp-game.js' from js/, './lamp-game.js' from Web/)
    if (r.url === new URL('lamp-game.js', WEB).href) return { url: STUB, shortCircuit: true };
    return r;
  }
});

installWindow();
resetDocument();
export { fileURLToPath, pathToFileURL };
