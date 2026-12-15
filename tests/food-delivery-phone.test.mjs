import test from 'node:test';
import assert from 'node:assert/strict';
import { FoodDelivery, deliveryHud, deliveryPhoneHeight } from '../Web/js/food-delivery.js';

// Minimal DOM adapter to exercise phone actions, stable controls, and refresh cadence without a browser.
class Element {
  constructor() {
    this.children = []; this.dataset = {}; this.textContent = ''; this.events = new Map(); this.attributes = {};
    this.hidden = false; this.disabled = false;
    this.classes = new Set(); this.classList = { toggle: (name, on) => on ? this.classes.add(name) : this.classes.delete(name) };
  }
  append(...children) { for (const child of children) { child.parent = this; this.children.push(child); } }
  remove() { this.parent.children = this.parent.children.filter((child) => child !== this); }
  contains(element) { return element === this || this.children.some((child) => child.contains(element)); }
  closest() { return this.dataset.orderAction ? this : this.parent?.closest(); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.events.set(name, callback); }
  removeEventListener(name) { this.events.delete(name); }
  focus() { this.focused = true; }
}
function setup() {
  const fields = Object.fromEntries(['action','end','details','orders','round','progress','rating','arrivals','carried','stage','stop','distance','total']
    .map((name) => [name, new Element()]));
  const root = new Element(); root.append(...Object.values(fields));
  root.querySelector = (selector) => fields[/"(.+)"/.exec(selector)[1]];
  const activity = new FoodDelivery({ restaurants: [{name:'Restaurant',x:0,z:0}],
    loadAddresses: async () => Array.from({length:10},(_,i)=>({name:`${i} Street`,x:300+i*20,z:0})),
    position:()=>({x:0,z:0}),canInteract:()=>true,map:{waypoint:null},random:()=>0 });
  let snapshots = 0; const status = activity.status.bind(activity);
  activity.status = () => { snapshots++; return status(); };
  const hud = deliveryHud(activity,root);
  return {activity,hud,fields,root,snapshots:()=>snapshots};
}

test('phone choices accept and decline offers, preserve controls, and stop handling input after disposal', async () => {
  const previous = globalThis.document; globalThis.document = { createElement: () => new Element() };
  try {
    const {activity,hud,fields,root}=setup();await activity.startShift();hud.update();
    const card=fields.orders.children[0],accept=card.children[2].children[0];
    assert.equal(accept.hidden,false);assert.equal(card.children[0].disabled,true);
    fields.orders.events.get('click')({target:accept});
    assert.equal(activity.status().orders[0].stage,'to-pickup');assert.equal(accept.hidden,true);
    assert.equal(card.children[0].focused,true);const route=card.children[0];
    activity.update(45);hud.update(0.1);assert.equal(fields.orders.children[0].children[0],route);
    const second=fields.orders.children[1],decline=second.children[2].children[1];
    fields.orders.events.get('click')({target:decline});
    assert.equal(activity.status().orders[1].stage,'declined');assert.equal(activity.status().rating,3);
    assert.equal(fields.end.focused,true);
    let stopped=false;root.events.get('keydown')({code:'Space',stopPropagation:()=>{stopped=true;}});assert.equal(stopped,true);
    hud.dispose();assert.equal(fields.orders.events.has('click'),false);assert.equal(root.events.has('keydown'),false);
  } finally { globalThis.document=previous; }
});

test('phone shows late-offer deadlines, quota failure, retry, and the idle shift label', async () => {
  const previous = globalThis.document; globalThis.document = { createElement: () => new Element() };
  try {
    const {activity,hud,fields}=setup();
    assert.equal(fields.round.textContent,'Delivery shift');
    await activity.startShift();activity.update(225);hud.update();
    assert.match(fields.orders.children.at(-1).children[1].textContent,/Round ends in 0:15/);
    activity.update(15);hud.update();
    assert.equal(fields.stage.textContent,'Delivery quota missed');
    assert.equal(fields.action.hidden,false);assert.equal(fields.action.textContent,'Retry round');
    fields.action.events.get('click')();hud.update();
    assert.equal(activity.status().round,1);assert.equal(fields.action.hidden,true);
    assert.equal(fields.round.textContent,'Round 1 · 4:00');
    fields.end.events.get('click')();hud.update();
    assert.equal(fields.round.textContent,'Delivery shift');assert.equal(fields.details.hidden,true);
    hud.dispose();
  } finally { globalThis.document=previous; }
});

test('acceptance countdown auto-declines an offer and hands keyboard focus to End shift', async () => {
  const previous = globalThis.document; globalThis.document = { createElement: () => new Element() };
  try {
    const {activity,hud,fields,root}=setup();await activity.startShift();hud.update();
    const card=fields.orders.children[0],accept=card.children[2].children[0];
    assert.match(card.children[1].textContent,/Accept in 0:15/);
    root.ownerDocument={activeElement:accept};
    activity.update(10);hud.update(.1);assert.match(card.children[1].textContent,/Accept in 0:05/);
    activity.update(5);hud.update(.1);
    assert.equal(fields.orders.children.length,0);
    assert.equal(activity.status().orders[0].autoDeclined,true);
    assert.equal(fields.end.focused,true);assert.equal(activity.status().rating,3);
    hud.dispose();
  } finally { globalThis.document=previous; }
});

test('idle phone performs no repeated snapshots; active phone refreshes at 10 Hz and immediately on changes', async () => {
  const previous = globalThis.document; globalThis.document = { createElement: () => new Element() };
  try {
    const ctx=setup();const initial=ctx.snapshots();
    for(let i=0;i<1000;i++)ctx.hud.update(1/60);assert.equal(ctx.snapshots(),initial);
    await ctx.activity.startShift();ctx.hud.update();const started=ctx.snapshots();
    for(let i=0;i<60;i++)ctx.hud.update(1/60);assert.ok(ctx.snapshots()-started<=10);
    ctx.activity.acceptOrder(1);const before=ctx.snapshots();ctx.hud.update();assert.equal(ctx.snapshots(),before+1);
    assert.match(ctx.fields.orders.children[0].children[1].textContent,/Pickup 2:00/);
    ctx.hud.dispose();
  } finally { globalThis.document=previous; }
});

test('phone height reserves a gap above an overlapping minimap and caps long order lists', () => {
  const phone={top:100,left:20,right:330},map={top:440,left:20,right:308,width:288,height:184};
  const height=deliveryPhoneHeight(phone,map,720);
  assert.equal(height,328);assert.equal(phone.top+height,map.top-12);
  assert.equal(deliveryPhoneHeight(phone,map,900),328);
  assert.equal(deliveryPhoneHeight(phone,{...map,left:900,right:1188},900),420);
  assert.equal(deliveryPhoneHeight(phone,{...map,width:0,height:0},350),230);
  assert.equal(deliveryPhoneHeight({ ...phone,top:890 },null,900),0);
});
