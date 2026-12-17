// Session-only delivery rounds with phone offers. Dependencies are supplied by main.js so the rules can run without the renderer.
import { deliveryBuildingDistance } from './food-delivery-buildings.js';
export const DELIVERY_RULES = Object.freeze({ seconds: 120, pickupRadius: 15, dropOffRadius: 5,
  minDistance: 250, maxDistance: 900, restaurantRadius: 600, arrivalSeconds: 45, acceptanceSeconds: 15, historyLimit: 8, startingRating: 3, maxRating: 5, minimumRating: 2, deliveryRating: 0.25, failureRating: 0.5, hudInterval: 0.1,
  // what a delivery pays into the wallet (money.js, student-features), plus a tip of a dollar a rating star
  pay: 8 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const usable = (p) => Number.isFinite(p.x) && Number.isFinite(p.z);

export function deliveryRestaurants(signs, typeOf, placeOf, inTown) {
  const result = [], seen = new Set();
  const list = signs?.list || [];
  for (let i = 0; i < list.length / 7; i++) {
    if (!['restaurant', 'fast_food'].includes(typeOf(i))) continue;
    const name = signs.names[list[i * 7 + 5]]?.trim();
    const p = placeOf(i) || { x: list[i * 7], z: list[i * 7 + 1] };
    const key = `${name}|${p.x}|${p.z}`;
    if (!name || !usable(p) || !inTown(p.x, p.z) || seen.has(key)) continue;
    seen.add(key);
    result.push({ name, x: p.x, z: p.z, sign: i });
  }
  return result;
}

export async function loadDeliveryAddresses(asset, inTown) {
  const packed = await asset('data/address-search.json.gz');
  if (!packed) throw new Error('Address data could not be loaded.');
  const head = new Uint8Array(packed, 0, Math.min(2, packed.byteLength));
  const bytes = head[0] === 0x1f && head[1] === 0x8b
    ? await new Response(new Response(packed).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : packed;
  const book = JSON.parse(new TextDecoder().decode(bytes)), result = [], seen = new Set();
  for (let i = 0; i < book.a.length; i += 4) {
    const [x, z, number, streetIndex] = book.a.slice(i, i + 4), street = book.streets[streetIndex];
    const name = `${number} ${street}`, key = `${x}|${z}`;
    if (!usable({ x, z }) || !Number.isFinite(number) || number <= 0 || !street || !inTown(x, z)
      || seen.has(name) || seen.has(key)) continue;
    seen.add(name); seen.add(key);
    result.push({ x, z, name });
  }
  return result;
}

const pending = (order) => order.stage === 'to-pickup' || order.stage === 'to-drop-off';
const targetOf = (order) => order.stage === 'to-pickup' ? order.restaurant : order.address;

// Query nearby address cells instead of scanning the whole city on every incoming offer.
export class DeliveryAddressIndex {
  constructor(addresses) {
    this.addresses = addresses; this.cellSize = 300; this.cells = new Map();
    for (const address of addresses) {
      const key = `${Math.floor(address.x / this.cellSize)},${Math.floor(address.z / this.cellSize)}`;
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(address);
    }
  }
  within(origin, min, max, excluded) {
    const found = [], low = min * min, high = max * max, cell = this.cellSize;
    for (let x = Math.floor((origin.x - max) / cell); x <= Math.floor((origin.x + max) / cell); x++) {
      for (let z = Math.floor((origin.z - max) / cell); z <= Math.floor((origin.z + max) / cell); z++) {
        for (const p of this.cells.get(`${x},${z}`) || []) {
          const d = (p.x - origin.x) ** 2 + (p.z - origin.z) ** 2;
          if (d >= low && d <= high && !excluded.has(p.name)) found.push(p);
        }
      }
    }
    return found;
  }
  choose(origin, excluded, random) {
    let candidates = this.within(origin, DELIVERY_RULES.minDistance, DELIVERY_RULES.maxDistance, excluded);
    if (!candidates.length) candidates = this.within(origin, 100, DELIVERY_RULES.maxDistance * 2, excluded);
    if (candidates.length) return candidates[Math.floor(random() * candidates.length)];
    let nearest = null, best = Infinity;
    for (const p of this.addresses) {
      if (excluded.has(p.name)) continue;
      const d = (p.x - origin.x) ** 2 + (p.z - origin.z) ** 2;
      if (d < best) { best = d; nearest = p; }
    }
    return nearest;
  }
}

export class FoodDelivery {
  constructor({ restaurants, loadAddresses, position, canInteract, map, deliveryArea = () => null, confirmTeleport = () => true, notice = () => {}, onChange = () => {}, random = Math.random, pay = () => {} }) {
    Object.assign(this, { restaurants, loadAddresses, position, canInteract, map, deliveryArea, notice, onChange, random, pay });
    this._confirmTeleport = confirmTeleport;
    this.state = 'idle'; this.round = 0; this.delivered = 0; this.failed = 0; this.declined = 0; this.total = 0;
    this.rating = DELIVERY_RULES.startingRating; this.roundRemaining = 0; this.quota = 2; this.failureReason = '';
    this.loading = false; this.revision = 0; this._generation = 0; this._ownsRoute = false;
    this._orders = []; this._selected = null; this._issued = 0; this._nextArrival = DELIVERY_RULES.arrivalSeconds;
  }

  _changed() { this.revision++; this.onChange(); }

  async startShift() {
    if (this.state !== 'idle' || this.loading) return false;
    const generation = ++this._generation;
    this.loading = true; this._changed();
    try {
      if (!this.restaurants.length) throw new Error('No delivery restaurants are available.');
      this._addresses ??= await this.loadAddresses();
      if (generation !== this._generation) return false;
      if (!this._addresses.length) throw new Error('No delivery addresses are available.');
      this._addressIndex ??= new DeliveryAddressIndex(this._addresses);
      this.total = 0; this.rating = DELIVERY_RULES.startingRating; this.round = 1;
      this._beginRound(); return true;
    } catch (error) {
      if (generation === this._generation) {
        this._restoreRoute(); this.state = 'idle'; this._orders = []; this._selected = null;
        this.notice(`Cannot start deliveries: ${error.message}`, 5);
      }
      return false;
    } finally {
      if (generation === this._generation) { this.loading = false; this._changed(); }
    }
  }

  startRound() {
    if (this.state !== 'round-clear' && this.state !== 'round-failed') return false;
    if (this.state === 'round-clear') this.round++;
    else this.rating = this._roundStartRating;
    this._beginRound(); this._changed(); return true;
  }

  _beginRound() {
    this.quota = this.round + 1; this.roundRemaining = this.quota * DELIVERY_RULES.seconds;
    this._roundStartRating = this.rating;
    this.delivered = 0; this.failed = 0; this.declined = 0; this._issued = 0; this.failureReason = '';
    this._orders = []; this._selected = null; this._used = new Set(); this._lastRestaurant = null;
    this._nextArrival = DELIVERY_RULES.arrivalSeconds;
    if (!this._ownsRoute) {
      this._previousWaypoint = this.map.waypoint ? { ...this.map.waypoint } : null; this._ownsRoute = true;
    }
    this.state = 'active'; this._addOffer();
    this.notice(`Round ${this.round}: deliver at least ${this.quota} orders. Accept offers on your phone.`, 5);
  }

  _restoreRoute() {
    if (!this._ownsRoute) return;
    this.map.waypoint = this._previousWaypoint; this._ownsRoute = false;
  }

  _addOffer() {
    const origin = this.position();
    let nearby = this.restaurants.filter((p) => distance(p, origin) <= DELIVERY_RULES.restaurantRadius);
    if (!nearby.length) nearby = this.restaurants.slice().sort((a, b) => distance(a, origin) - distance(b, origin)).slice(0, 3);
    const alternatives = nearby.filter((p) => p !== this._lastRestaurant);
    const choices = alternatives.length ? alternatives : nearby;
    const restaurant = choices[Math.floor(this.random() * choices.length)];
    let address = this._addressIndex.choose(restaurant, this._used, this.random);
    if (!address) {
      // Recycle only resolved destinations if a small address book is exhausted.
      const occupied = new Set(this._orders.filter((o) => pending(o) || o.stage === 'offered').map((o) => o.address.name));
      this._used = occupied; address = this._addressIndex.choose(restaurant, occupied, this.random);
    }
    if (!address) return false;
    this._used.add(address.name); this._lastRestaurant = restaurant;
    this._orders.push({ id: ++this._issued, restaurant, address, stage: 'offered', remaining: DELIVERY_RULES.seconds,
      offerRemaining: DELIVERY_RULES.acceptanceSeconds, autoDeclined: false,
      expiredStage: null, pickupStop: Object.freeze({ ...restaurant }), deliveryStop: Object.freeze({ ...address }),
      dropOffBuilding: this.deliveryArea(address) });
    this._trimHistory(); return true;
  }

  acceptOrder(id) {
    const order = this._orders.find((o) => o.id === id && o.stage === 'offered');
    if (this.state !== 'active' || !order || order.offerRemaining <= 0) return false;
    order.stage = 'to-pickup'; order.remaining = DELIVERY_RULES.seconds;
    if (this._selected === null) this._routeTo(order);
    this.notice(`Order #${id} accepted. Pickup timer: 2:00.`, 3);
    this._changed(); return true;
  }

  declineOrder(id) {
    const order = this._orders.find((o) => o.id === id && o.stage === 'offered');
    if (this.state !== 'active' || !order) return false;
    order.stage = 'declined'; this.declined++; this._trimHistory(); this._changed(); return true;
  }

  _routeTo(order) {
    this._selected = order?.id ?? null;
    this.map.waypoint = order ? { ...(order.stage === 'to-pickup' ? order.pickupStop : order.deliveryStop) } : null;
  }

  selectOrder(id) {
    const order = this._orders.find((o) => o.id === id && pending(o));
    if (this.state !== 'active' || !order) return false;
    this._routeTo(order); this._changed(); return true;
  }

  _nextStop() {
    let carried = null, pickup = null;
    for (const order of this._orders) {
      if (order.stage === 'to-drop-off' && (!carried || order.remaining < carried.remaining)) carried = order;
      if (order.stage === 'to-pickup' && !pickup) pickup = order;
    }
    this._routeTo(carried || pickup);
  }

  _interaction() {
    if (this.state !== 'active' || !this.canInteract()) return null;
    const position = this.position();
    const nearby = this._orders.filter((o) => pending(o) && o.remaining > 0
      && this._stopDistance(o, position) <= (o.stage === 'to-pickup' ? DELIVERY_RULES.pickupRadius : DELIVERY_RULES.dropOffRadius));
    const order = nearby.find((o) => o.id === this._selected)
      || nearby.find((o) => o.stage === 'to-drop-off') || nearby[0];
    if (!order) return null;
    const orders = order.stage === 'to-pickup' ? nearby.filter((o) => o.stage === 'to-pickup'
      && o.restaurant.name === order.restaurant.name && distance(o.restaurant, order.restaurant) < 1) : [order];
    return { pickup: order.stage === 'to-pickup', orders };
  }

  _stopDistance(order, position) {
    return order.stage === 'to-drop-off' && order.dropOffBuilding
      ? deliveryBuildingDistance(order.dropOffBuilding, position) : distance(position, targetOf(order));
  }

  interactionLabel() {
    const action = this._interaction();
    return !action ? '' : !action.pickup ? 'Drop off food'
      : action.orders.length > 1 ? `Pick up ${action.orders.length} orders` : 'Pick up food';
  }

  interact() {
    const action = this._interaction();
    if (!action) return false;
    if (action.pickup) {
      for (const order of action.orders) { order.stage = 'to-drop-off'; order.remaining = DELIVERY_RULES.seconds; }
      this.notice(`Picked up ${action.orders.length} ${action.orders.length === 1 ? 'order' : 'orders'}. Delivery timers start at 2:00.`, 3);
    } else {
      action.orders[0].stage = 'delivered'; this.delivered++; this.total++;
      this.rating = Math.min(DELIVERY_RULES.maxRating, this.rating + DELIVERY_RULES.deliveryRating);
      // (the faster it got there, the bigger the tip, as #42's Delivery Rush scores a quick delivery higher: a dollar for
      // every 20 s left on its two minutes)
      const speedTip = Math.max(0, Math.floor((action.orders[0].remaining || 0) / 20));
      const earned = DELIVERY_RULES.pay + Math.round(this.rating) + speedTip;
      this.pay(earned, 'A2 Eats delivery');
      this.notice(`Delivered! +$${earned}${speedTip ? ` (a $${speedTip} tip for speed)` : ''} · Rating +0.25 · ${this.rating.toFixed(2)}/5`, 3);
    }
    this._trimHistory(); this._nextStop(); this._changed(); return true;
  }

  _trimHistory() {
    const resolved = this._orders.filter((o) => !pending(o) && o.stage !== 'offered');
    const keep = new Set(resolved.slice(-DELIVERY_RULES.historyLimit).map((o) => o.id));
    this._orders = this._orders.filter((o) => pending(o) || o.stage === 'offered' || keep.has(o.id));
  }

  _expire(order) {
    order.expiredStage = order.stage; order.stage = 'expired'; order.remaining = 0;
    this.failed++; this.rating = Math.max(0, this.rating - DELIVERY_RULES.failureRating);
  }

  failForTeleport() {
    if (this.state !== 'active') return false;
    this._finishRound('teleport'); this._changed(); return true;
  }

  confirmTeleport() {
    return this.state !== 'active' || this._confirmTeleport('Teleporting will fail your current delivery round. Do you want to teleport?');
  }

  _finishRound(reason = '') {
    // A round deadline closes outstanding commitments; unanswered offers have no rating penalty.
    if (!reason) {
      for (const order of this._orders) {
        if (pending(order)) this._expire(order);
        else if (order.stage === 'offered') { order.stage = 'declined'; this.declined++; }
      }
    } else {
      for (const order of this._orders) if (pending(order) || order.stage === 'offered') order.stage = 'cancelled';
    }
    this.failureReason = reason || (this.rating < DELIVERY_RULES.minimumRating ? 'rating'
      : this.delivered < this.quota ? 'quota' : '');
    this.state = this.failureReason ? 'round-failed' : 'round-clear'; this._selected = null;
    this._trimHistory(); this._restoreRoute();
    this.notice(this.state === 'round-clear' ? `Round ${this.round} cleared! ${this.delivered}/${this.quota} delivered.`
      : this.failureReason === 'teleport' ? 'Round failed: teleporting is not allowed during deliveries.'
      : this.failureReason === 'rating' ? 'Round failed: rating fell below 2.0.'
      : `Round failed: ${this.delivered}/${this.quota} required deliveries completed.`, 5);
  }

  update(dt) {
    if (this.state !== 'active' || !Number.isFinite(dt) || dt <= 0) return;
    let remaining = dt, changed = false;
    while (remaining > 0 && this.state === 'active') {
      let step = Math.min(remaining, this._nextArrival, this.roundRemaining);
      // Include individual deadlines for deterministic failures and ratings on large frames.
      for (const order of this._orders) {
        if (pending(order)) step = Math.min(step, order.remaining);
        else if (order.stage === 'offered') step = Math.min(step, order.offerRemaining);
      }
      for (const order of this._orders) {
        if (pending(order)) order.remaining = Math.max(0, order.remaining - step);
        else if (order.stage === 'offered') order.offerRemaining = Math.max(0, order.offerRemaining - step);
      }
      this.roundRemaining = Math.max(0, this.roundRemaining - step);
      this._nextArrival = Math.max(0, this._nextArrival - step); remaining = Math.max(0, remaining - step);
      let expired = 0, autoDeclined = 0, selectedExpired = false;
      for (const order of this._orders) if (order.stage === 'offered' && !order.offerRemaining) {
        order.stage = 'declined'; order.autoDeclined = true; this.declined++; autoDeclined++;
      }
      for (const order of this._orders) if (pending(order) && !order.remaining) {
        selectedExpired ||= order.id === this._selected; this._expire(order); expired++;
      }
      if (expired || autoDeclined) { changed = true; this._trimHistory(); }
      if (this.rating < DELIVERY_RULES.minimumRating) { this._finishRound('rating'); changed = true; break; }
      if (!this.roundRemaining) { this._finishRound(); changed = true; break; }
      if (selectedExpired) this._nextStop();
      if (expired) this.notice(`${expired} ${expired === 1 ? 'order expired' : 'orders expired'} · rating ${this.rating.toFixed(2)}/5`, 3);
      else if (autoDeclined) this.notice('Offer automatically declined: acceptance time ran out.', 3);
      if (!this._nextArrival) {
        if (this._addOffer()) { this.notice('New order offer on your phone.', 3); changed = true; }
        this._nextArrival = DELIVERY_RULES.arrivalSeconds;
      }
    }
    if (changed) this._changed();
  }

  endShift() {
    ++this._generation; this.loading = false; this._restoreRoute();
    this.state = 'idle'; this._orders = []; this._selected = null; this._changed();
  }

  targetStatus() {
    const order = this.state === 'active' && this._orders.find((o) => o.id === this._selected && pending(o));
    return { state: this.state, stage: order?.stage || null, carrying: order?.stage === 'to-drop-off',
      stop: order ? order.stage === 'to-pickup' ? order.pickupStop : order.deliveryStop : null,
      building: order?.stage === 'to-drop-off' ? order.dropOffBuilding : null, radius: DELIVERY_RULES.dropOffRadius };
  }

  status() {
    const position = this.position();
    const orders = this._orders.map((o) => {
      const hidden = o.stage === 'offered' || o.stage === 'declined' || o.stage === 'to-pickup'
        || o.expiredStage === 'to-pickup' || o.stage === 'cancelled';
      const stop = hidden ? o.pickupStop : o.deliveryStop;
      return Object.freeze({ id: o.id, stage: o.stage, expiredStage: o.expiredStage, remaining: o.remaining,
        offerRemaining: o.offerRemaining, autoDeclined: o.autoDeclined,
        selected: o.id === this._selected, restaurant: o.restaurant.name, stop,
        distance: o.stage === 'to-drop-off' ? this._stopDistance(o, position) : distance(position, stop) });
    });
    const { building, ...target } = this.targetStatus(), selected = orders.find((o) => o.selected);
    return Object.freeze({ ...target, loading: this.loading, round: this.round, quota: this.quota, roundRemaining: this.roundRemaining,
      failureReason: this.failureReason, rating: this.rating, minimumRating: DELIVERY_RULES.minimumRating,
      delivered: this.delivered, failed: this.failed, declined: this.declined, total: this.total, issued: this._issued,
      nextArrival: Math.min(this._nextArrival, this.roundRemaining), arrivalInterval: DELIVERY_RULES.arrivalSeconds,
      active: this._orders.filter(pending).length, offers: this._orders.filter((o) => o.stage === 'offered').length,
      carried: this._orders.filter((o) => o.stage === 'to-drop-off').length,
      remaining: selected?.remaining ?? null, distance: selected?.distance ?? null, orders: Object.freeze(orders) });
  }
}

const clock = (remaining) => {
  const seconds = Math.ceil(remaining);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export function deliveryHud(activity, root) {
  if (!root) return { update() {}, dispose() {} };
  const find = (name) => root.querySelector(`[data-delivery="${name}"]`);
  const action = find('action'), end = find('end'), details = find('details'), list = find('orders');
  const fitPhone = () => {
    if (!root.getBoundingClientRect || !root.style || typeof window === 'undefined') return;
    const phone = root.getBoundingClientRect();
    const map = root.ownerDocument?.getElementById('minimap-card');
    const mapRect = map?.getBoundingClientRect();
    const height = deliveryPhoneHeight(phone, mapRect, window.innerHeight);
    const value = `${height}px`;
    if (root.style.getPropertyValue('--delivery-phone-height') !== value) root.style.setProperty('--delivery-phone-height', value);
  };
  if (typeof window !== 'undefined') window.addEventListener('resize', fitPhone);
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fitPhone) : null;
  if (root.parentElement) observer?.observe(root.parentElement);
  const minimap = root.ownerDocument?.getElementById('minimap-card');
  if (minimap) observer?.observe(minimap);
  const start = () => activity.state === 'idle' ? void activity.startShift() : activity.startRound();
  const stop = () => activity.endShift();
  const select = (event) => {
    const button = event.target.closest('[data-order-action]');
    if (!button || !list.contains(button)) return;
    const id = Number(button.dataset.orderId);
    if (button.dataset.orderAction === 'accept') activity.acceptOrder(id);
    else if (button.dataset.orderAction === 'decline') activity.declineOrder(id);
    else activity.selectOrder(id);
    update(0, true);
    if (button.hidden) {
      const route = rows.get(id)?.route;
      if (route && !route.disabled) route.focus();
      else ([...rows.values()].find((row) => !row.accept.hidden)?.accept || end).focus();
    }
  };
  const phoneKeys = (event) => {
    if (['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.code)) event.stopPropagation();
  };
  action.addEventListener('click', start); end.addEventListener('click', stop); list.addEventListener('click', select);
  root.addEventListener('keydown', phoneKeys); root.addEventListener('keyup', phoneKeys);
  const rows = new Map();
  let revision = -1, elapsed = 0, previousState = null;
  const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };
  function update(dt = 0, force = false) {
    elapsed += dt;
    if (!force && revision === activity.revision && (activity.state !== 'active' || elapsed < DELIVERY_RULES.hudInterval)) return;
    elapsed = 0; revision = activity.revision;
    const s = activity.status();
    const values = { round: s.state === 'idle' ? 'Delivery shift' : `Round ${s.round} · ${clock(s.roundRemaining)}`,
      progress: `${s.delivered}/${s.quota} quota · ${s.failed} failed`, rating: `★ ${s.rating.toFixed(2)} / 5`,
      arrivals: s.state === 'active' ? `Next offer in ${clock(s.nextArrival)} · every 45s` : 'Round complete',
      carried: `🛍 ${s.carried}`, stage: s.state === 'round-clear' ? 'Round passed'
        : s.state === 'round-failed' ? s.failureReason === 'teleport' ? 'Round failed · Teleported'
          : s.failureReason === 'rating' ? 'Rating too low' : 'Delivery quota missed'
        : s.stop ? s.carrying ? 'Deliver food' : 'Pick up food' : 'Accept an order to start',
      stop: s.stop?.name || (s.state === 'round-failed' ? 'Retry this round or end your shift.' : `${s.offers} offers waiting`),
      distance: s.stop ? s.carrying ? s.distance <= DELIVERY_RULES.dropOffRadius ? 'In delivery area · Use the drop-off action'
        : `${Math.round(s.distance)} m from destination · Deliver within ${DELIVERY_RULES.dropOffRadius} m`
        : `${Math.round(s.distance)} m away · Walk to interact` : 'Accept or decline incoming orders below.',
      total: `${s.total} deliveries this shift` };
    for (const [name, text] of Object.entries(values)) setText(find(name), text);
    const visibleOrders = s.orders.filter((o) => !o.autoDeclined);
    const focused = root.ownerDocument?.activeElement;
    let removedFocus = false;
    for (const [id, row] of rows) if (!visibleOrders.some((o) => o.id === id)) {
      removedFocus ||= Boolean(focused && row.card.contains(focused));
      row.card.remove(); rows.delete(id);
    }
    for (const o of visibleOrders) {
      let row = rows.get(o.id);
      if (!row) {
        const card = document.createElement('article'), route = document.createElement('button');
        const timer = document.createElement('span'), controls = document.createElement('div');
        const accept = document.createElement('button'), decline = document.createElement('button');
        card.className = 'delivery-order'; route.className = 'delivery-order-name'; timer.className = 'delivery-order-timer';
        controls.className = 'delivery-offer-actions'; accept.className = 'delivery-accept'; decline.className = 'delivery-decline';
        for (const [button, kind] of [[route, 'route'], [accept, 'accept'], [decline, 'decline']]) {
          button.type = 'button'; button.dataset.orderId = String(o.id); button.dataset.orderAction = kind;
        }
        accept.textContent = 'Accept'; decline.textContent = 'Decline';
        controls.append(accept, decline); card.append(route, timer, controls); list.append(card);
        row = { card, route, timer, accept, decline, controls }; rows.set(o.id, row);
      }
      const offered = o.stage === 'offered', actionable = pending(o);
      const label = offered ? 'New offer' : o.stage === 'to-pickup' ? 'Pick up' : o.stage === 'to-drop-off' ? 'Deliver'
        : o.stage === 'expired' ? 'Failed' : o.stage === 'declined' ? o.autoDeclined ? 'Auto-declined' : 'Declined' : o.stage === 'cancelled' ? 'Cancelled' : 'Delivered';
      setText(row.route, `#${o.id} · ${label} · ${o.stop.name}`);
      setText(row.timer, actionable ? `${o.stage === 'to-pickup' ? 'Pickup' : 'Deliver'} ${clock(o.remaining)}`
        : offered ? `Accept in ${clock(o.offerRemaining)} · ${s.roundRemaining < DELIVERY_RULES.seconds
          ? `Round ends in ${clock(s.roundRemaining)}` : '2 min pickup + 2 min delivery'}`
          : o.stage === 'delivered' ? '+0.25 ★' : o.stage === 'expired' ? '−0.50 ★' : '');
      row.route.disabled = s.state !== 'active' || !actionable;
      row.route.setAttribute('aria-pressed', String(o.selected));
      row.card.classList.toggle('selected', o.selected); row.card.classList.toggle('offered', offered);
      row.card.classList.toggle('resolved', !offered && !actionable);
      row.controls.hidden = !offered || s.state !== 'active';
      row.accept.hidden = row.decline.hidden = row.controls.hidden;
      row.timer.classList.toggle('delivery-urgent', actionable && o.remaining <= 30);
    }
    if (removedFocus || (focused && list.contains(focused) && (focused.hidden || focused.disabled))) {
      ([...rows.values()].find((row) => !row.accept.hidden)?.accept || end).focus();
    }
    details.hidden = s.state === 'idle'; end.hidden = s.state === 'idle' && !s.loading;
    find('carried').hidden = s.state === 'idle';
    action.hidden = s.state === 'active'; action.disabled = s.loading;
    setText(action, s.loading ? 'Loading orders…' : s.state === 'round-clear' ? 'Next round'
      : s.state === 'round-failed' ? 'Retry round' : 'Start shift');
    find('rating').classList.toggle('delivery-urgent', s.rating < 2.5);
    if (previousState !== s.state) { previousState = s.state; fitPhone(); }
  }
  update(0, true);
  return { update, dispose() {
    action.removeEventListener('click', start); end.removeEventListener('click', stop); list.removeEventListener('click', select);
    root.removeEventListener('keydown', phoneKeys); root.removeEventListener('keyup', phoneKeys);
    if (typeof window !== 'undefined') window.removeEventListener('resize', fitPhone);
    observer?.disconnect();
  } };
}

export function deliveryPhoneHeight(phone, minimap, viewportHeight) {
  let bottom = viewportHeight - 20;
  if (minimap && minimap.width > 0 && minimap.height > 0
    && phone.left < minimap.right && phone.right > minimap.left && minimap.top > phone.top) {
    bottom = Math.min(bottom, minimap.top - 12);
  }
  return Math.max(0, Math.min(420, Math.floor(bottom - phone.top)));
}
