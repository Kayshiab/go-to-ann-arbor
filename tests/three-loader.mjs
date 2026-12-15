// Resolve the repository's browser import map for geometry checks in Node; no renderer or GPU required.
const paths = { 'three': '../Web/three-fork/three.webgpu.js', 'three/webgpu': '../Web/three-fork/three.webgpu.js',
  'three/tsl': '../Web/three-fork/three.tsl.js' };
export function resolve(specifier, context, nextResolve) {
  if (paths[specifier]) return { url: new URL(paths[specifier], import.meta.url).href, shortCircuit: true };
  return nextResolve(specifier, context);
}
