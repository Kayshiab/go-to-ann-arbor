import * as THREE from 'three/webgpu';
import { PersonCrowd, PersonRig } from './pedestrians.js';
import { groundHeight } from './terrain.js';
import { OrderState } from './delivery-quest.js';

export function buildDeliveryScene(scene) {
  const group = new THREE.Group();
  const customer = new PersonRig({ seed: 27, scale: 1, hair: 0.6, girth: 1 });
  const crowd = new PersonCrowd(1, { farDistance: Infinity });
  const marker = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.85, 8),
    new THREE.MeshBasicMaterial({ color: 0xffcb05 })
  );
  marker.rotation.x = Math.PI;
  const bag = new THREE.Group();
  const paper = new THREE.MeshStandardMaterial({ color: 0xd89e55 });
  const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.17), paper);
  parcel.position.y = -0.23;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 14), paper);
  handle.position.y = -0.06;
  bag.add(handle, parcel);
  group.add(marker, bag, ...crowd.meshes);
  group.visible = false;
  scene.add(group);

  const floor = (_, x, z) => groundHeight(x, z);
  function show(order) {
    group.visible = !!order;
    if (!order) return;
    const pickup = order.state === OrderState.PICKING_UP;
    const stop = pickup ? order.store : order.customer;
    marker.visible = order.state !== OrderState.DELIVERED;
    marker.position.set(stop.x, groundHeight(stop.x, stop.z) + 3, stop.z);
    for (const mesh of crowd.meshes) mesh.visible = !pickup;
    if (!pickup) {
      customer.reset(stop.x, stop.z, stop.heading, floor);
      customer.update(0.016, stop.x, stop.z, stop.heading, floor);
      crowd.begin();
      crowd.add(customer);
      crowd.end();
    }
    bag.visible = order.state === OrderState.DELIVERED;
    if (bag.visible) customer.handAt(1, bag.position);
  }

  function carry(controller) {
    const person = controller.entities.person;
    bag.visible = controller.activeMode === 'person' && !person.riding && !person.onBus;
    if (bag.visible) person.rig.handAt(1, bag.position);
  }

  function dispose() {
    group.removeFromParent();
    marker.geometry.dispose();
    marker.material.dispose();
    parcel.geometry.dispose();
    handle.geometry.dispose();
    paper.dispose();
    // PersonCrowd shares the cached pedestrian geometry across the city.
    for (const mesh of crowd.meshes) mesh.material.dispose();
  }
  return { group, show, carry, dispose };
}
