import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
const THREE = await import('three/webgpu');
const { deliveryHighlightGeometry, deliverySpotGeometry, deliveryZoneGeometry, FoodDeliveryHighlight } = await import('../Web/js/food-delivery-highlight.js');
const { deliveryBuildingDistance } = await import('../Web/js/food-delivery-buildings.js');

test('highlight vertices match the world footprint and elevation without an origin or axis offset', () => {
  const building = { bottom: 145, top: 165, polygon: { outer: [
    { x: 1240, z: -870 }, { x: 1260, z: -850 }, { x: 1255, z: -845 }, { x: 1235, z: -865 }], holes: [] } };
  const geometry = deliveryHighlightGeometry(building); geometry.computeBoundingBox();
  assert.deepEqual(geometry.boundingBox.min.toArray(), [1235, 145, -870]);
  assert.deepEqual(geometry.boundingBox.max.toArray(), [1260, 165, -845]);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    assert.ok(building.polygon.outer.some((p) => p.x === positions.getX(i) && p.z === positions.getZ(i)));
    assert.ok([145,165].includes(positions.getY(i)));
  }
  geometry.dispose();
});

test('closed courtyard rings produce roof triangles outside the courtyard', () => {
  const outer=[{x:0,z:0},{x:20,z:0},{x:20,z:20},{x:0,z:20},{x:0,z:0}];
  const hole=[{x:5,z:5},{x:15,z:5},{x:15,z:15},{x:5,z:15},{x:5,z:5}];
  const geometry=deliveryHighlightGeometry({bottom:0,top:10,polygon:{outer,holes:[hole]}});
  const p=geometry.attributes.position;
  assert.ok(p.array.every(Number.isFinite));
  for(let i=0;i<p.count;i+=3){
    if([i,i+1,i+2].every(j=>p.getY(j)===10)){
      const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3;
      const z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;
      assert.equal(x>5 && x<15 && z>5 && z<15,false);
    }
  }
  geometry.dispose();
});

test('shop ownership beats a nearer unrelated building and overlays switch and clean up', () => {
  const polygon={outer:[{x:100,z:100},{x:120,z:100},{x:120,z:120},{x:100,z:120}],holes:[]};
  const wrong={polygon:{outer:polygon.outer.map(p=>({x:p.x-30,z:p.z})),holes:[]},minX:70,maxX:90,minZ:100,maxZ:120,minY:0,maxY:10};
  const scene=new THREE.Scene();
  const highlight=new FoodDeliveryHighlight({scene,colliders:[wrong],groundHeight:()=>20,
    shopBays:[{sign:7,own:true,polygon,record:{ground:20,height:15,cx:110,cz:110}}]});
  const status={state:'active',stage:'to-pickup',carrying:false,stop:{x:92,z:110,sign:7}};
  highlight.update(status);
  const mesh=highlight.group.children[0]; mesh.geometry.computeBoundingBox();
  assert.equal(mesh.geometry.boundingBox.min.x,100); assert.equal(mesh.position.length(),0);
  assert.equal(mesh.geometry.boundingBox.min.y,20);
  assert.equal(highlight.group.children.length,3);
  const spot=highlight.group.children[2];
  assert.equal(spot.position.length(),0);assert.equal(spot.material.depthTest,true);
  assert.ok(Math.abs(spot.geometry.boundingBox.min.x-(92-3.3))<0.001);
  const geometry=mesh.geometry; highlight.update(status); assert.equal(highlight.group.children[0].geometry,geometry);
  highlight.update({...status,stage:'to-drop-off',carrying:true,stop:{x:75,z:110}});
  assert.equal(highlight.fill.color.getHex(),0x66ffc4);
  highlight.update({state:'active',stop:null}); assert.equal(highlight.group.visible,false);
  highlight.update({...status,stop:{x:1000,z:1000}}); assert.equal(highlight.group.children.length,1);
  highlight.dispose(); assert.equal(scene.children.length,0);
});

test('pickup and delivery circles use exact world anchors and follow terrain at every vertex', () => {
  const ground=(x,z)=>140+x*0.12-z*0.08;
  for(const stop of [{x:1240,z:-870},{x:-2130,z:1785}]){
    const ring=deliverySpotGeometry(stop,ground),p=ring.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),radius=Math.hypot(x-stop.x,z-stop.z);
      assert.ok(Math.abs(radius-2.5)<0.001 || Math.abs(radius-3.3)<0.001);
      assert.ok(Math.abs(p.getY(i)-(ground(x,z)+0.2))<0.0001);
    }
    assert.ok(Math.abs((ring.boundingBox.min.x+ring.boundingBox.max.x)/2-stop.x)<0.001);
    assert.ok(Math.abs((ring.boundingBox.min.z+ring.boundingBox.max.z)/2-stop.z)<0.001);
    ring.dispose();
  }
});

test('the visible delivery zone spans the whole building radius and matches the interaction area', () => {
  const building={polygon:{outer:[{x:100,z:100},{x:180,z:100},{x:180,z:180},{x:100,z:180}],holes:[]}};
  const ground=(x,z)=>20+x*.03-z*.02;
  const geometry=deliveryZoneGeometry(building,5,ground),p=geometry.attributes.position;
  assert.equal(geometry.boundingBox.min.x,95);assert.equal(geometry.boundingBox.max.x,185);
  assert.equal(geometry.boundingBox.min.z,95);assert.equal(geometry.boundingBox.max.z,185);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    assert.ok(deliveryBuildingDistance(building,{x,z})<=5.0001);
    assert.ok(Math.abs(p.getY(i)-ground(x,z)-.2)<0.0001);
  }
  const scene=new THREE.Scene(),highlight=new FoodDeliveryHighlight({scene,colliders:[],groundHeight:ground});
  highlight.update({state:'active',stage:'to-drop-off',carrying:true,stop:{x:105,z:105},building,radius:5});
  const zone=highlight.group.children[2];
  assert.equal(zone.material,highlight.zone);assert.equal(zone.material.depthTest,true);
  assert.equal(zone.geometry.boundingBox.max.x,185);
  highlight.dispose();geometry.dispose();
});

function zoneLayers(geometry, x, z) {
  const p=geometry.attributes.position,index=geometry.index;
  const count=index?index.count:p.count;
  const cross=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
  let layers=0;
  for(let i=0;i<count;i+=3){
    const points=[0,1,2].map(j=>{const at=index?index.getX(i+j):i+j;return {x:p.getX(at),z:p.getZ(at)};});
    const [a,b,c]=points;if(Math.abs(cross(a,b,c))<1e-8)continue;
    const d=[cross(a,b,{x,z}),cross(b,c,{x,z}),cross(c,a,{x,z})];
    if(d.every(v=>v>1e-7)||d.every(v=>v< -1e-7))layers++;
  }
  return layers;
}

test('delivery ground fill has one layer at wall and corner joins and none outside the radius', () => {
  const building={polygon:{outer:[{x:100,z:100},{x:180,z:100},{x:180,z:180},{x:100,z:180}],holes:[]}};
  const geometry=deliveryZoneGeometry(building,5,()=>0);
  for(const [x,z] of [[103.2,97.1],[140.2,97.1],[178.2,97.1],[96.7,96.6]])assert.equal(zoneLayers(geometry,x,z),1);
  for(const [x,z] of [[96.2,96.1],[140.2,94.8],[185.2,140.3]])assert.equal(zoneLayers(geometry,x,z),0);
  geometry.dispose();
});

test('delivery zones preserve courtyard gaps and rotated or concave footprints on uneven terrain', () => {
  const buildings=[
    {polygon:{outer:[{x:0,z:0},{x:100,z:0},{x:100,z:100},{x:0,z:100}],
      holes:[[{x:20,z:20},{x:80,z:20},{x:80,z:80},{x:20,z:80}]]}},
    {polygon:{outer:[{x:0,z:20},{x:20,z:0},{x:40,z:20},{x:20,z:40}],holes:[]}},
    {polygon:{outer:[{x:0,z:0},{x:40,z:0},{x:40,z:10},{x:10,z:10},{x:10,z:40},{x:0,z:40}],holes:[]}}
  ];
  const ground=(x,z)=>30+Math.sin(x*.1)*2+Math.cos(z*.15);
  for(const building of buildings){
    const geometry=deliveryZoneGeometry(building,5,ground),p=geometry.attributes.position,index=geometry.index;
    assert.ok(p.array.every(Number.isFinite));
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      assert.ok(deliveryBuildingDistance(building,{x,z})<=5.0001);
      assert.ok(Math.abs(p.getY(i)-ground(x,z)-.2)<.0001);
    }
    for(let i=0;i<index.count;i+=3){
      const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
      const center={x:ids.reduce((sum,j)=>sum+p.getX(j),0)/3,z:ids.reduce((sum,j)=>sum+p.getZ(j),0)/3};
      assert.ok(deliveryBuildingDistance(building,center)<=5.05);
    }
    if(building.polygon.holes.length){
      assert.equal(zoneLayers(geometry,50.2,50.1),0);assert.equal(zoneLayers(geometry,23.2,50.1),1);
      assert.equal(zoneLayers(geometry,74.666,25.333),0);
    }
    geometry.dispose();
  }
});
