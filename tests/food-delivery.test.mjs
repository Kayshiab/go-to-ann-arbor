import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { FoodDelivery, DeliveryAddressIndex, deliveryRestaurants, loadDeliveryAddresses } from '../Web/js/food-delivery.js';
import { GEO } from '../Web/js/city-geodata.js';
import { inTown } from '../Web/js/city-config.js';

const restaurants = [{ name: 'Restaurant A', x: 0, z: 0 }, { name: 'Restaurant B', x: 400, z: 0 }];
const addresses = Array.from({length:12},(_,i)=>({name:`${300+i*100} Main St`,x:300+i*100,z:0}));
function setup(options = {}) {
  let position = {x:0,z:0}, able = true;
  const map = {waypoint:{name:'Original route',x:12,z:20}}, notices=[];
  const activity = new FoodDelivery({restaurants,loadAddresses:async()=>addresses,position:()=>position,
    canInteract:()=>able,map,random:()=>0,notice:text=>notices.push(text),...options});
  return {activity,map,notices,move:p=>{position=p;},able:value=>{able=value;}};
}
function deliver(ctx,id=1){
  const order=ctx.activity.status().orders.find(o=>o.id===id);
  if(order.stage==='offered') assert.equal(ctx.activity.acceptOrder(id),true);
  ctx.activity.selectOrder(id);
  if(ctx.activity.status().stage==='to-pickup'){
    ctx.move(ctx.map.waypoint);assert.equal(ctx.activity.interact(),true);ctx.activity.selectOrder(id);
  }
  ctx.move(ctx.map.waypoint);assert.equal(ctx.activity.interact(),true);
}

test('round starts with one phone offer, quota two, four minutes, and no active destination',async()=>{
  const {activity,map}=setup();await activity.startShift();const s=activity.status();
  assert.equal(s.round,1);assert.equal(s.quota,2);assert.equal(s.roundRemaining,240);
  assert.equal(s.orders.length,1);assert.equal(s.orders[0].stage,'offered');assert.equal(s.rating,3);
  assert.equal(s.stop,null);assert.equal(map.waypoint.name,'Original route');assert.equal(activity.interact(),false);
  assert.equal(JSON.stringify(s).includes('Main St'),false);
});

test('accepting starts the pickup clock; offers have separate decision timers and cannot be picked up',async()=>{
  const ctx=setup(),{activity}=ctx;await activity.startShift();activity.update(10);
  assert.equal(activity.status().orders[0].remaining,120);assert.equal(activity.selectOrder(1),false);
  assert.equal(activity.acceptOrder(1),true);assert.equal(activity.acceptOrder(1),false);
  activity.update(10);assert.equal(activity.status().remaining,110);
  ctx.able(false);assert.equal(activity.interact(),false);ctx.able(true);
  ctx.move({x:16,z:0});assert.equal(activity.interact(),false);ctx.move({x:15,z:0});assert.equal(activity.interact(),true);
  assert.equal(activity.status().remaining,120);assert.equal(activity.status().carried,1);
  assert.equal(activity.status().stop.name,'300 Main St');
  ctx.move({x:305.01,z:0});assert.equal(activity.interact(),false);ctx.move({x:305,z:0});assert.equal(activity.interact(),true);
  assert.equal(activity.status().rating,3.25);
});

test('declining does not affect rating or failures and cannot be reversed',async()=>{
  const {activity,map}=setup();await activity.startShift();assert.equal(activity.declineOrder(1),true);
  assert.equal(activity.declineOrder(1),false);assert.equal(activity.acceptOrder(1),false);
  assert.equal(activity.status().rating,3);assert.equal(activity.status().failed,0);assert.equal(activity.status().declined,1);
  assert.equal(map.waypoint.name,'Original route');activity.update(45);assert.equal(activity.status().offers,1);
});

test('unanswered offers auto-decline at exactly 15 seconds without rating or failure penalties',async()=>{
  const {activity,map}=setup();await activity.startShift();activity.update(14);
  assert.equal(activity.status().orders[0].stage,'offered');assert.equal(activity.status().orders[0].offerRemaining,1);
  activity.update(1);const s=activity.status();
  assert.equal(s.orders[0].stage,'declined');assert.equal(s.orders[0].autoDeclined,true);
  assert.equal(s.declined,1);assert.equal(s.rating,3);assert.equal(s.failed,0);assert.equal(s.state,'active');
  assert.equal(activity.acceptOrder(1),false);assert.equal(activity.interact(),false);
  assert.equal(map.waypoint.name,'Original route');
  activity.update(30);assert.equal(activity.status().orders[1].offerRemaining,15);
});

test('accepting just before the decision deadline starts a full pickup timer and prevents auto-decline',async()=>{
  const {activity}=setup();await activity.startShift();activity.update(14.9);
  assert.equal(activity.acceptOrder(1),true);assert.equal(activity.status().remaining,120);
  activity.update(10);assert.equal(activity.status().orders[0].stage,'to-pickup');
  assert.equal(activity.status().remaining,110);assert.equal(activity.status().declined,0);
});

test('large updates assign and auto-decline later offers at their own deadlines',async()=>{
  const a=setup().activity,b=setup().activity;await a.startShift();await b.startShift();
  a.update(100);for(let i=0;i<100;i++)b.update(1);
  assert.deepEqual(a.status(),b.status());
  const s=a.status();assert.equal(s.issued,3);assert.equal(s.declined,2);
  assert.equal(s.orders[2].stage,'offered');assert.equal(s.orders[2].offerRemaining,5);
});

test('offers keep arriving every 45 seconds until the deadline even after meeting quota',async()=>{
  const ctx=setup(),{activity}=ctx;await activity.startShift();deliver(ctx,1);
  activity.update(45);deliver(ctx,2);assert.equal(activity.status().delivered,2);
  activity.update(179);assert.equal(activity.status().state,'active');assert.equal(activity.status().issued,5);
  activity.update(1);assert.equal(activity.status().issued,6);assert.equal(activity.status().roundRemaining,15);
  activity.update(15);assert.equal(activity.status().state,'round-clear');assert.equal(activity.status().issued,6);
  activity.update(500);assert.equal(activity.status().issued,6);
});

test('meeting quota waits until round end, then next round raises quota and time',async()=>{
  const ctx=setup(),{activity,map}=ctx;await activity.startShift();deliver(ctx,1);activity.update(45);deliver(ctx,2);
  assert.equal(activity.status().state,'active');activity.update(195);
  assert.equal(activity.status().state,'round-clear');assert.equal(activity.status().rating,3.5);
  assert.equal(map.waypoint.name,'Original route');assert.equal(activity.startRound(),true);
  const s=activity.status();assert.equal(s.round,2);assert.equal(s.quota,3);assert.equal(s.roundRemaining,360);
  assert.equal(s.issued,1);assert.equal(s.rating,3.5);assert.equal(s.total,2);assert.equal(s.delivered,0);
});

test('missing quota fails the round even with a healthy rating, and retry resets the round',async()=>{
  const {activity,map}=setup();await activity.startShift();activity.declineOrder(1);activity.update(240);
  const s=activity.status();assert.equal(s.state,'round-failed');assert.equal(s.failureReason,'quota');assert.equal(s.rating,3);
  assert.equal(s.failed,0);assert.equal(map.waypoint.name,'Original route');assert.equal(activity.acceptOrder(2),false);
  activity.startRound();assert.equal(activity.status().round,1);assert.equal(activity.status().roundRemaining,240);
  assert.equal(activity.status().issued,1);assert.equal(activity.status().rating,3);
});

test('completion improves rating and caps it at five',async()=>{
  const ctx=setup();await ctx.activity.startShift();ctx.activity.rating=4.9;deliver(ctx,1);
  assert.equal(ctx.activity.status().rating,5);assert.equal(ctx.activity.status().total,1);
});

test('accepted pickup failure deducts rating but the round and incoming offers continue',async()=>{
  const {activity}=setup();await activity.startShift();activity.acceptOrder(1);activity.update(120);
  const s=activity.status();assert.equal(s.failed,1);assert.equal(s.rating,2.5);assert.equal(s.state,'active');
  assert.equal(s.orders[0].expiredStage,'to-pickup');assert.equal(s.orders[0].stop.name,'Restaurant A');
  assert.equal(activity.acceptOrder(1),false);assert.equal(activity.selectOrder(1),false);
  assert.equal(s.issued,3);assert.equal(s.declined,2);
});

test('rating exactly two remains active; falling below two fails immediately and stops offers',async()=>{
  const {activity,map}=setup();await activity.startShift();activity.acceptOrder(1);
  activity.update(45);activity.acceptOrder(2);activity.update(45);activity.acceptOrder(3);
  activity.update(75);assert.equal(activity.status().rating,2);assert.equal(activity.status().state,'active');
  activity.update(45);assert.equal(activity.status().rating,1.5);assert.equal(activity.status().state,'round-failed');
  assert.equal(activity.status().failureReason,'rating');assert.equal(map.waypoint.name,'Original route');
  const count=activity.status().issued;activity.update(300);assert.equal(activity.status().issued,count);
  activity.startRound();assert.equal(activity.status().rating,3);assert.equal(activity.status().round,1);
});

test('deadline expires accepted commitments, with rating deducted even when quota is met',async()=>{
  const ctx=setup(),{activity}=ctx;await activity.startShift();deliver(ctx,1);activity.update(45);deliver(ctx,2);
  activity.update(180);activity.acceptOrder(6);activity.update(15);
  assert.equal(activity.status().state,'round-clear');assert.equal(activity.status().failed,1);assert.equal(activity.status().rating,3);
  assert.equal(activity.status().orders.find(o=>o.id===6).stage,'expired');
});

test('multiple accepted meals have separate clocks, and selection does not reset them',async()=>{
  const ctx=setup(),{activity,map}=ctx;await activity.startShift();activity.acceptOrder(1);activity.interact();activity.update(45);
  activity.acceptOrder(2);activity.selectOrder(2);ctx.move(map.waypoint);activity.interact();
  assert.equal(activity.status().carried,2);assert.equal(activity.status().orders[0].remaining,75);
  assert.equal(activity.status().orders[1].remaining,120);activity.selectOrder(1);activity.selectOrder(2);activity.update(10);
  assert.equal(activity.status().orders[0].remaining,65);assert.equal(activity.status().orders[1].remaining,110);
});

test('one action collects all accepted meals at one restaurant but leaves offers uncollected',async()=>{
  const ctx=setup({restaurants:[restaurants[0]]}),{activity}=ctx;await activity.startShift();activity.acceptOrder(1);
  activity.update(45);activity.acceptOrder(2);activity.update(45);
  assert.equal(activity.interactionLabel(),'Pick up 2 orders');activity.interact();assert.equal(activity.status().carried,2);
  assert.equal(activity.status().orders[2].stage,'offered');deliver(ctx,2);deliver(ctx,1);
  assert.equal(activity.status().delivered,2);assert.equal(activity.status().rating,3.5);
});

test('new offers preserve the selected GPS route; accepted nearby unselected meals remain actionable',async()=>{
  const ctx=setup(),{activity,map}=ctx;await activity.startShift();activity.acceptOrder(1);activity.interact();
  const route=map.waypoint;activity.update(45);assert.equal(map.waypoint,route);
  activity.acceptOrder(2);ctx.move(restaurants[1]);assert.equal(activity.interactionLabel(),'Pick up food');activity.interact();
  assert.equal(activity.status().carried,2);
});

test('one large update and smaller frames give the same round, offers, and expirations',async()=>{
  const a=setup().activity,b=setup().activity;await a.startShift();await b.startShift();a.acceptOrder(1);b.acceptOrder(1);
  a.update(200);for(let i=0;i<200;i++)b.update(1);assert.deepEqual(a.status(),b.status());
});

test('manual GPS clearing leaves accepted objectives usable; end restores original route once',async()=>{
  const {activity,map}=setup();await activity.startShift();activity.acceptOrder(1);map.waypoint=null;
  assert.equal(activity.targetStatus().stop.name,'Restaurant A');assert.equal(activity.interact(),true);
  activity.endShift();assert.equal(map.waypoint.name,'Original route');const count=activity.status().issued;
  activity.update(500);assert.equal(activity.status().issued,count);map.waypoint=null;activity.endShift();assert.equal(map.waypoint,null);
});

test('ending during loading cancels startup; load failures permit a fresh start',async()=>{
  let finish;const ctx=setup({loadAddresses:()=>new Promise(resolve=>{finish=resolve;})});
  const pending=ctx.activity.startShift();assert.equal(await ctx.activity.startShift(),false);ctx.activity.endShift();finish(addresses);
  assert.equal(await pending,false);assert.equal(ctx.activity.status().state,'idle');assert.equal(ctx.map.waypoint.name,'Original route');
  let attempts=0;const retry=setup({loadAddresses:async()=>{if(++attempts===1)throw Error('Offline');return addresses;}});
  assert.equal(await retry.activity.startShift(),false);assert.equal(await retry.activity.startShift(),true);
});

test('public phone status is immutable and hides unaccepted and uncollected addresses',async()=>{
  const {activity}=setup();await activity.startShift();const s=activity.status();assert.equal(JSON.stringify(s).includes('Main St'),false);
  assert.ok(Object.isFrozen(s.orders[0].stop));assert.throws(()=>{s.orders[0].remaining=1;},TypeError);
});

test('teleporting fails an active round, cancels work, stops timers, restores GPS, and permits retry',async()=>{
  const ctx=setup(),{activity,map,notices}=ctx;await activity.startShift();activity.acceptOrder(1);activity.interact();
  activity.update(45);activity.acceptOrder(2);const before=activity.status();
  assert.equal(activity.failForTeleport(),true);const failed=activity.status();
  assert.equal(failed.state,'round-failed');assert.equal(failed.failureReason,'teleport');
  assert.equal(failed.carried,0);assert.equal(failed.stop,null);assert.equal(failed.active,0);assert.equal(failed.offers,0);
  assert.equal(failed.rating,before.rating);assert.equal(failed.failed,before.failed);
  assert.equal(map.waypoint.name,'Original route');assert.match(notices.at(-1),/teleporting/);
  assert.equal(activity.interact(),false);assert.equal(activity.acceptOrder(2),false);
  activity.update(300);assert.deepEqual(activity.status(),failed);
  assert.equal(activity.failForTeleport(),false);assert.equal(activity.startRound(),true);
  assert.equal(activity.status().round,1);assert.equal(activity.status().state,'active');
  assert.equal(activity.status().roundRemaining,240);assert.equal(activity.status().issued,1);
});

test('teleporting without an active round is harmless; an active round fails even before accepting an offer',async()=>{
  const {activity}=setup();const idle=activity.status();
  assert.equal(activity.failForTeleport(),false);assert.deepEqual(activity.status(),idle);
  await activity.startShift();assert.equal(activity.failForTeleport(),true);assert.equal(activity.status().failureReason,'teleport');
  activity.startRound();activity.update(240);const failed=activity.status();
  assert.equal(activity.failForTeleport(),false);assert.deepEqual(activity.status(),failed);
});

test('declining teleport confirmation preserves the active round, work, rating, and GPS',async()=>{
  const prompts=[];const ctx=setup({confirmTeleport:message=>{prompts.push(message);return false;}});
  const {activity,map}=ctx;await activity.startShift();activity.acceptOrder(1);activity.interact();
  const before=activity.status(),waypoint=map.waypoint;
  assert.equal(activity.confirmTeleport(),false);assert.deepEqual(activity.status(),before);assert.equal(map.waypoint,waypoint);
  assert.equal(prompts.length,1);assert.match(prompts[0],/Teleporting will fail/);
  assert.match(prompts[0],/Do you want to teleport/);
});

test('teleport confirmation allows the explicit failure path and is skipped outside active rounds',async()=>{
  let prompts=0;const {activity}=setup({confirmTeleport:()=>{prompts++;return true;}});
  assert.equal(activity.confirmTeleport(),true);assert.equal(prompts,0);
  await activity.startShift();assert.equal(activity.confirmTeleport(),true);assert.equal(prompts,1);
  assert.equal(activity.state,'active');assert.equal(activity.failForTeleport(),true);
  assert.equal(activity.status().failureReason,'teleport');
  assert.equal(activity.confirmTeleport(),true);assert.equal(prompts,1);
});

test('drop-off accepts any side of the assigned building within 5 metres and still requires pickup and availability',async()=>{
  const building={minX:280,maxX:420,minZ:-20,maxZ:20,bottom:0,top:10,
    polygon:{outer:[{x:280,z:-20},{x:420,z:-20},{x:420,z:20},{x:280,z:20}],holes:[]}};
  const ctx=setup({deliveryArea:address=>address.x===300?building:null}),{activity,map}=ctx;
  await activity.startShift();activity.acceptOrder(1);ctx.move({x:425,z:0});assert.equal(activity.interact(),false);
  ctx.move(map.waypoint);assert.equal(activity.interact(),true);
  assert.equal(activity.targetStatus().building,building);
  ctx.move({x:425.01,z:0});assert.equal(activity.interact(),false);
  ctx.move({x:425,z:0});assert.equal(activity.status().distance,5);
  ctx.able(false);assert.equal(activity.interact(),false);ctx.able(true);
  assert.equal(activity.interactionLabel(),'Drop off food');assert.equal(activity.interact(),true);
  assert.equal(activity.status().delivered,1);assert.equal(activity.status().rating,3.25);
});

test('a neighboring building cannot complete a delivery assigned to a different footprint',async()=>{
  const building={polygon:{outer:[{x:280,z:-20},{x:420,z:-20},{x:420,z:20},{x:280,z:20}],holes:[]}};
  const ctx=setup({deliveryArea:()=>building});await ctx.activity.startShift();ctx.activity.acceptOrder(1);
  ctx.move(ctx.map.waypoint);ctx.activity.interact();ctx.move({x:500,z:0});
  assert.equal(ctx.activity.interact(),false);assert.equal(ctx.activity.status().distance,80);
});

test('spatial index matches brute-force distance bands, exclusions, and nearest fallback',()=>{
  const points=Array.from({length:2500},(_,i)=>({x:(i%50)*100-2500,z:Math.floor(i/50)*100-2500,name:String(i)}));
  const index=new DeliveryAddressIndex(points),origin={x:-135,z:75},excluded=new Set(['1025','1125']);
  const actual=index.within(origin,250,900,excluded).map(p=>p.name).sort();
  const expected=points.filter(p=>{const d=Math.hypot(p.x-origin.x,p.z-origin.z);return d>=250&&d<=900&&!excluded.has(p.name);}).map(p=>p.name).sort();
  assert.deepEqual(actual,expected);const far=new DeliveryAddressIndex([{x:5000,z:0,name:'far'},{x:3000,z:0,name:'near'}]);
  assert.equal(far.choose({x:0,z:0},new Set(),()=>0).name,'near');assert.equal(far.choose({x:0,z:0},new Set(['near']),()=>0).name,'far');
});

test('address loading accepts gzip and already decompressed bytes, rejects invalid and duplicate targets', async () => {
  const bytes = Buffer.from(JSON.stringify({ streets: ['Main St'], a: [300, 0, 1, 0, 300, 0, 2, 0,
    400, 0, 1, 0, 500, 0, 3, 0, 600, 0, 4, 9, 700, 0, 0, 0, 9999, 0, 5, 0] }));
  for (const buffer of [bytes, gzipSync(bytes)]) {
    const result = await loadDeliveryAddresses(async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      (x) => x < 1000);
    assert.deepEqual(result, [{ x: 300, z: 0, name: '1 Main St' }, { x: 500, z: 0, name: '3 Main St' }]);
  }
  await assert.rejects(() => loadDeliveryAddresses(async () => null, () => true), /could not be loaded/);
});

test('real city data supplies named food businesses and valid in-town address routes', async () => {
  const types = JSON.parse(await readFile(new URL('../Web/data/shop-types.json', import.meta.url)));
  const candidates = deliveryRestaurants(GEO.signs, (i) => types.types[types.list[i]], () => null, inTown);
  const book = await loadDeliveryAddresses(async () => {
    const b = await readFile(new URL('../Web/data/address-search.json.gz', import.meta.url));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }, inTown);
  assert.ok(candidates.length > 10); assert.ok(book.length > 1000);
  for (const restaurant of candidates) {
    assert.ok(book.some((a) => { const d = Math.hypot(a.x - restaurant.x, a.z - restaurant.z); return d >= 250 && d <= 900; }), restaurant.name);
  }
  const ctx = setup({ restaurants: candidates, loadAddresses: async () => book });
  assert.equal(await ctx.activity.startShift(), true);
  ctx.activity.acceptOrder(1); ctx.move(ctx.map.waypoint); ctx.activity.interact();
  assert.equal(inTown(ctx.map.waypoint.x, ctx.map.waypoint.z), true);
});

test('restaurant extraction pairs names with their placed signs and excludes nonfood or invalid businesses', () => {
  const signs = { names: ['Cafe', 'Burger shop', 'Restaurant', ''], list: [
    1, 2, 0, 1, 0, 0, 0, 3, 4, 0, 1, 0, 1, 0, 5, 6, 0, 1, 0, 2, 0, 7, 8, 0, 1, 0, 3, 0,
    999, 0, 0, 1, 0, 2, 0, NaN, 0, 0, 1, 0, 2, 0 ] };
  const types = ['cafe', 'fast_food', 'restaurant', 'restaurant', 'restaurant', 'restaurant'];
  const result = deliveryRestaurants(signs, (i) => types[i], (i) => i === 1 ? { x: 30, z: 40 } : null, (x) => x < 100);
  assert.deepEqual(result, [{ name: 'Burger shop', x: 30, z: 40, sign: 1 }, { name: 'Restaurant', x: 5, z: 6, sign: 2 }]);
});

test('missing candidates leave the shift idle and preserve a null waypoint', async () => {
  for (const options of [{ restaurants: [] }, { loadAddresses: async () => [] }]) {
    const { activity, map, notices } = setup(options); map.waypoint = null;
    assert.equal(await activity.startShift(), false);
    assert.equal(activity.status().state, 'idle'); assert.equal(map.waypoint, null);
    assert.match(notices[0], /Cannot start deliveries/);
  }
  const ctx = setup(); ctx.map.waypoint = null;
  await ctx.activity.startShift(); ctx.activity.endShift(); assert.equal(ctx.map.waypoint, null);
});
