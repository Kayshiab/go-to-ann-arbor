import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceRouteIndex, nextRouteEdge, resolveStreetLoop } from '../../Web/js/boober-route.js';

const corners = [
  { x: 0, z: 0, streets: ['W Liberty St', 'S Main St'] },
  { x: -100, z: 0, streets: ['W Liberty St', 'S First St'] },
  { x: -100, z: 100, streets: ['S First St', 'W William St'] },
  { x: 0, z: 100, streets: ['W William St', 'S Main St'] }
];
const legs = ['W Liberty St', 'S First St', 'W William St', 'S Main St'];

function graph() {
  const [a, b, c, d] = corners.map(({ x, z }) => ({ x, z, in: [], out: [] }));
  const mid = { x: -50, z: 0, in: [], out: [] };
  const edge = (street, from, to) => {
    const e = { street, from, to, moves: [], lanes: [1.8] };
    from.out.push(e);
    to.in.push(e);
    return e;
  };
  const connect = (from, to, out = [0]) => from.moves.push({ to, out });
  const libertyWest = edge('W Liberty St', a, mid);
  const libertyEast = edge('W Liberty St', mid, b);
  const firstSouth = edge('S First St', b, c);
  const williamEast = edge('W William St', c, d);
  const mainNorth = edge('S Main St', d, a);
  connect(libertyWest, libertyEast);
  connect(libertyEast, firstSouth);
  connect(firstSouth, williamEast);
  connect(williamEast, mainNorth);
  connect(mainNorth, libertyWest);
  return { nodes: [a, b, c, d, mid], edges: [libertyWest, libertyEast, firstSouth, williamEast, mainNorth] };
}

test('resolves the named downtown loop through connected legal traffic links', () => {
  const { nodes, edges } = graph();
  const route = resolveStreetLoop(nodes, corners, legs);
  assert.deepEqual(route, edges);
  assert.equal(route.at(-1).moves[0].to, route[0]);
});

test('rejects a loop when a required street link is closed', () => {
  const { nodes, edges } = graph();
  edges[1].closed = true;
  assert.equal(resolveStreetLoop(nodes, corners, legs), null);
});

test('rejects disconnected or lane-incompatible turns', () => {
  const { nodes, edges } = graph();
  edges[1].moves.length = 0;
  assert.equal(resolveStreetLoop(nodes, corners, legs), null);

  const disconnected = graph();
  disconnected.edges.at(-1).moves[0].out = [-1];
  assert.equal(resolveStreetLoop(disconnected.nodes, corners, legs), null);
});

test('advances scheduled routes linearly and wraps only a circulating route', () => {
  const edges = graph().edges;
  const route = { edges };
  assert.equal(nextRouteEdge(route, 0), edges[1]);
  assert.equal(nextRouteEdge(route, edges.length - 1), null);
  assert.equal(nextRouteEdge(route, edges.length - 1, true), edges[0]);
  assert.equal(advanceRouteIndex(route, 0, edges[1]), 1);
  assert.equal(advanceRouteIndex(route, edges.length - 1, edges[0]), null);
  assert.equal(advanceRouteIndex(route, edges.length - 1, edges[0], true), 0);
  assert.equal(advanceRouteIndex(route, 1, edges[4], true), null);
});
