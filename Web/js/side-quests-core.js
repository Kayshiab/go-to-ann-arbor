// Side quests and the inventory: the rules, with no three.js and no page in them, so Node can test them
// (tests/side-quests.test.mjs). side-quests.js draws them and reads the keys; this keeps what the player has.
//
// Places are passed in ({ id: { x, z, name } }, from city-config.js's teleport arrivals, which stand on open ground in
// clear view). Every change returns a list of events ({ type, ... }) for the page to show; nothing here shows anything.

export const ITEMS = {
  book: { name: 'Library Book', icon: '📕', about: 'Overdue. The District Library wants it back.' },
  crate: { name: 'Produce Crate', icon: '🥕', about: 'Fresh from the Farmers Market, for the Michigan Union.' },
  camera: { name: 'Disposable Camera', icon: '📷', about: 'Use it near a landmark to take its photo.', use: 'photo' },
  coffee: { name: 'Coffee', icon: '☕', about: 'Drink it for 30 s of quicker feet.', use: 'drink' },
  pennant: { name: 'Block M Pennant', icon: '🚩', about: 'Maize and blue, from the Photo Tour.' },
  // (picked up by the Diag guide, diag-postcard.js: the game's one inventory is this bag)
  postcard: { name: 'Diag Postcard', icon: '🖼️', about: 'Burton Tower over the Diag. The guide says to follow Ingalls Mall north.' },
  // (#35's errands for people around town, as quests here: student-features)
  flyer: { name: 'Event Flyer', icon: '📄', about: 'A folded blue flyer for a campus event, for Maya on the Diag.' },
  apple: { name: 'Red Apple', icon: '🍎', about: 'From Kerrytown, for Jordan at the Farmers Market.' },
  brochure: { name: 'Trail Brochure', icon: '🗺️', about: 'A guide to the river paths, for Alex at Gallup Park.' }
};

// Each quest is given at one place and has steps done in order:
//   collect: pick up every one of its pickups (each a place, walked or driven over)
//   deliver: be at `to` holding `count` of `item` (they're taken from the inventory)
//   visit:   be at each of `places`
//   photo:   use the camera at each of `places`
export const QUESTS = [
  {
    id: 'overdue-books', title: 'Overdue Books', giver: 'library',
    intro: 'Three library books were left around campus. Find them and bring them back.',
    steps: [
      { kind: 'collect', item: 'book', text: 'Find the 3 overdue books',
        pickups: [{ id: 'book-diag', at: 'diag' }, { id: 'book-hill', at: 'hill' }, { id: 'book-nickels', at: 'nickels' }] },
      { kind: 'deliver', item: 'book', count: 3, to: 'library', text: 'Return the books to the District Library' }
    ],
    reward: { cash: 100, items: { camera: 1 } }
  },
  {
    id: 'market-run', title: 'Market Run', giver: 'kerrytown',
    intro: 'The Michigan Union kitchen is short on vegetables. Bring a crate from the Farmers Market.',
    steps: [
      { kind: 'collect', item: 'crate', text: 'Pick up a produce crate at the Farmers Market', pickups: [{ id: 'crate-market', at: 'market' }] },
      { kind: 'deliver', item: 'crate', count: 1, to: 'union', text: 'Deliver the crate to the Michigan Union' }
    ],
    reward: { cash: 75, items: { coffee: 2 } }
  },
  {
    id: 'photo-tour', title: 'Photo Tour', giver: 'union', needs: 'camera',
    intro: 'Take photos of three Ann Arbor landmarks with your disposable camera (\\ to use it).',
    steps: [
      { kind: 'photo', places: ['burton', 'hill', 'stadium'], text: 'Photograph Burton Tower, Hill Auditorium and the Big House' }
    ],
    reward: { cash: 150, items: { pennant: 1 } }
  },
  {
    id: 'river-walk', title: 'River Walk', giver: 'amtrak',
    intro: 'See the Huron River at its best: the Argo Cascades, the Arb and Gallup Park.',
    steps: [
      { kind: 'visit', places: ['cascades', 'arb', 'gallup'], text: 'Visit the Argo Cascades, the Arb and Gallup Park' }
    ],
    reward: { cash: 100, items: { coffee: 1 } }
  }
];

// Errands for people around town (#35's NPC requests, by Maya, Jordan and Alex): fetch the thing, hand it over
QUESTS.push(
  {
    id: 'event-flyer', title: 'Event Flyers', giver: 'diag',
    intro: 'Maya is pointing people to a campus event on the Diag. Bring her a flyer from the Michigan Union.',
    steps: [
      { kind: 'collect', item: 'flyer', text: 'Pick up an event flyer at the Michigan Union', pickups: [{ id: 'flyer-union', at: 'union', dx: 8 }] },
      { kind: 'deliver', item: 'flyer', count: 1, to: 'diag', text: 'Give the flyer to Maya on the Diag' }
    ],
    reward: { cash: 40, items: { coffee: 1 } }
  },
  {
    id: 'apple-for-a-friend', title: 'An Apple for a Friend', giver: 'market',
    intro: 'Jordan is meeting a friend at the Farmers Market and could use an apple from Kerrytown.',
    steps: [
      { kind: 'collect', item: 'apple', text: 'Pick up a red apple in Kerrytown', pickups: [{ id: 'apple-kerrytown', at: 'kerrytown', dx: 8 }] },
      { kind: 'deliver', item: 'apple', count: 1, to: 'market', text: 'Give the apple to Jordan at the Farmers Market' }
    ],
    reward: { cash: 35 }
  },
  {
    id: 'river-guide', title: 'A Guide to the River', giver: 'gallup',
    intro: 'Alex wants a guide to the river paths. There are trail brochures at the Argo Cascades.',
    steps: [
      { kind: 'collect', item: 'brochure', text: 'Pick up a trail brochure at the Argo Cascades', pickups: [{ id: 'brochure-argo', at: 'cascades', dx: 8 }] },
      { kind: 'deliver', item: 'brochure', count: 1, to: 'gallup', text: 'Give the brochure to Alex at Gallup Park' }
    ],
    reward: { cash: 60 }
  }
);

export const REACH = { giver: 25, pickup: 8, place: 35, photo: 120 };
export const MAX_ACTIVE = 3;

const EMPTY = Object.freeze([]);
const isItem = (k) => typeof k === 'string' && Object.hasOwn(ITEMS, k);
const list = (v) => (Array.isArray(v) ? v : []);
const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= r * r;
const count = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

export class QuestBook {
  constructor(places, quests = QUESTS) {
    this.places = places;
    this.quests = new Map(quests.map((q) => [q.id, q]));
    this.inventory = {};   // item id → how many held
    this.active = [];      // [{ id, step, marks: [place ids done in this step] }]
    this.completed = [];   // quest ids, never offered again
    this.taken = [];       // pickup ids already collected: never drawn or collected again
    this.points = 0;
    this.tracked = null;   // the quest the tracker follows
  }

  quest(id) { return this.quests.get(id); }
  has(item, n = 1) { return (this.inventory[item] || 0) >= n; }
  isActive(id) { return this.active.some((a) => a.id === id); }
  isDone(id) { return this.completed.includes(id); }

  add(item, n) {
    if (!isItem(item) || !(n > 0)) return;
    this.inventory[item] = (this.inventory[item] || 0) + n;
  }
  // takes exactly n, only if there are n: false (and nothing taken) otherwise
  remove(item, n) {
    if (!this.has(item, n)) return false;
    this.inventory[item] -= n;
    if (!this.inventory[item]) delete this.inventory[item];
    return true;
  }

  // the quests given here not yet taken or done, each with why it can't be accepted yet (`locked`), if it can't
  offersAt(pos) {
    const out = [];
    for (const q of this.quests.values()) {
      const at = this.places[q.giver];
      if (!at || this.isActive(q.id) || this.isDone(q.id) || !near(pos, at, REACH.giver)) continue;
      const locked = q.needs && !this.has(q.needs) ? `Needs a ${ITEMS[q.needs].name}`
        : this.active.length >= MAX_ACTIVE ? `You already have ${MAX_ACTIVE} quests` : null;
      out.push({ quest: q, locked });
    }
    return out;
  }

  accept(id, pos) {
    const q = this.quest(id);
    if (!q || this.isActive(id) || this.isDone(id)) return [];
    const offer = this.offersAt(pos).find((o) => o.quest.id === id);
    if (!offer || offer.locked) return offer ? [{ type: 'locked', quest: q, why: offer.locked }] : [];
    this.active.push({ id, step: 0, marks: [] });
    this.tracked = id;
    return [{ type: 'accepted', quest: q, text: q.steps[0].text }];
  }

  // the player at `pos` ({ x, z }); `canPick`: low enough to reach things on the ground (not flying over them), to pick
  // them up or hand them over
  update(pos, canPick = true) {
    // (most frames: nothing to do, and nothing made)
    if (!this.active.length) return EMPTY;
    const events = [];
    for (const a of [...this.active]) {
      const q = this.quest(a.id), s = q.steps[a.step];
      if (s.kind === 'collect' && canPick) {
        for (const p of s.pickups) {
          const at = this.places[p.at];
          if (this.taken.includes(p.id) || !at || !near(pos, { x: at.x + (p.dx || 0), z: at.z + (p.dz || 0) }, REACH.pickup)) continue;
          this.taken.push(p.id);
          this.add(s.item, 1);
          events.push({ type: 'picked', quest: q, item: s.item, left: s.pickups.filter((o) => !this.taken.includes(o.id)).length });
        }
        if (s.pickups.every((p) => this.taken.includes(p.id))) events.push(...this.advance(a));
      } else if (s.kind === 'deliver' && canPick) {
        const at = this.places[s.to];
        if (at && near(pos, at, REACH.place) && this.remove(s.item, s.count)) {
          events.push({ type: 'delivered', quest: q, item: s.item, count: s.count, place: at.name });
          events.push(...this.advance(a));
        }
      } else if (s.kind === 'visit') {
        for (const id of s.places) {
          const at = this.places[id];
          if (a.marks.includes(id) || !at || !near(pos, at, REACH.place)) continue;
          a.marks.push(id);
          events.push({ type: 'marked', quest: q, place: at.name, left: s.places.length - a.marks.length });
        }
        if (s.places.every((id) => a.marks.includes(id))) events.push(...this.advance(a));
      }
    }
    return events;
  }

  // use one of `item` at `pos`
  use(item, pos) {
    const it = isItem(item) ? ITEMS[item] : null;
    if (!it?.use || !this.has(item)) return [];
    if (it.use === 'drink') {
      this.remove(item, 1);
      return [{ type: 'boost', item, secs: 30 }];
    }
    // the camera: a photo of the nearest place a Photo Tour step still wants, if one's in reach; it isn't used up
    let best = null, bestD = Infinity, bestA = null;
    for (const a of this.active) {
      const s = this.quest(a.id).steps[a.step];
      if (s.kind !== 'photo') continue;
      for (const id of s.places) {
        const at = this.places[id];
        if (a.marks.includes(id) || !at) continue;
        const d = Math.hypot(at.x - pos.x, at.z - pos.z);
        if (d <= REACH.photo && d < bestD) { best = id; bestD = d; bestA = a; }
      }
    }
    if (!best) return [{ type: 'photo', place: null }];
    const q = this.quest(bestA.id), s = q.steps[bestA.step];
    bestA.marks.push(best);
    const events = [{ type: 'photo', quest: q, place: this.places[best].name, left: s.places.length - bestA.marks.length }];
    if (s.places.every((id) => bestA.marks.includes(id))) events.push(...this.advance(bestA));
    return events;
  }

  // the next step, or the quest done and its reward given: once, in the same change that marks it done
  advance(a) {
    const q = this.quest(a.id);
    a.step += 1;
    a.marks = [];
    if (a.step < q.steps.length) return [{ type: 'step', quest: q, text: q.steps[a.step].text }];
    this.active = this.active.filter((o) => o !== a);
    if (!this.completed.includes(q.id)) {
      this.completed.push(q.id);
      this.points += q.reward.cash || 0; // (the cash quests have paid, kept as `points` so old saves still read)
      for (const [item, n] of Object.entries(q.reward.items || {})) this.add(item, n);
    }
    if (this.tracked === q.id) this.tracked = this.active[0]?.id || null;
    return [{ type: 'completed', quest: q, reward: q.reward }];
  }

  // where the tracked quest wants the player next: { x, z, label }, the nearest of what's left for its step
  target(pos) {
    const a = this.active.find((o) => o.id === this.tracked) || this.active[0];
    if (!a) return null;
    const s = this.quest(a.id).steps[a.step];
    const spots = s.kind === 'collect'
      ? s.pickups.filter((p) => !this.taken.includes(p.id) && this.places[p.at])
        .map((p) => ({ name: this.places[p.at].name, x: this.places[p.at].x + (p.dx || 0), z: this.places[p.at].z + (p.dz || 0) }))
      : s.kind === 'deliver' ? [this.places[s.to]]
        : s.places.filter((id) => !a.marks.includes(id)).map((id) => this.places[id]);
    let best = null, bestD = Infinity;
    for (const p of spots) {
      if (!p) continue;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best && { x: best.x, z: best.z, label: best.name, dist: bestD };
  }

  // the pickups to draw: those of active collect steps not yet taken
  pickupsShown() {
    const out = [];
    for (const a of this.active) {
      const s = this.quest(a.id).steps[a.step];
      if (s.kind !== 'collect') continue;
      for (const p of s.pickups) {
        const at = this.places[p.at];
        if (at && !this.taken.includes(p.id)) out.push({ id: p.id, item: s.item, x: at.x + (p.dx || 0), z: at.z + (p.dz || 0) });
      }
    }
    return out;
  }

  // the givers to draw: places with a quest still to give (locked or not)
  giversShown() {
    const ids = new Set();
    for (const q of this.quests.values()) if (!this.isActive(q.id) && !this.isDone(q.id) && this.places[q.giver]) ids.add(q.giver);
    return [...ids].map((id) => ({ id, ...this.places[id] }));
  }

  // what an active quest has done of its step, for the journal: "2 / 3"
  progress(a) {
    const s = this.quest(a.id).steps[a.step];
    if (s.kind === 'collect') { const n = s.pickups.filter((p) => this.taken.includes(p.id)).length; return `${n} / ${s.pickups.length}`; }
    if (s.kind === 'deliver') return `${Math.min(this.inventory[s.item] || 0, s.count)} / ${s.count} in your bag`;
    return `${a.marks.length} / ${s.places.length}`;
  }

  toJSON() {
    return { v: 1, inventory: this.inventory, active: this.active, completed: this.completed, taken: this.taken, points: this.points, tracked: this.tracked };
  }

  // a saved book, checked: unknown quests and items dropped, counts whole and positive, a step in range, a step's marks
  // only its own places; anything not the shape it should be is left out, never thrown over (the city starts anyway)
  static fromJSON(places, data, quests = QUESTS) {
    const book = new QuestBook(places, quests);
    if (!data || typeof data !== 'object' || data.v !== 1) return book;
    const inv = data.inventory && typeof data.inventory === 'object' ? data.inventory : {};
    for (const [item, n] of Object.entries(inv)) if (isItem(item) && count(n)) book.inventory[item] = n;
    book.completed = [...new Set(list(data.completed).filter((id) => book.quests.has(id)))];
    const seen = new Set();
    for (const a of list(data.active)) {
      const q = book.quests.get(a?.id);
      if (!q || seen.has(q.id) || book.completed.includes(q.id) || !(a.step >= 0 && a.step < q.steps.length)) continue;
      seen.add(q.id);
      const step = Math.floor(a.step), own = q.steps[step].places || [];
      book.active.push({ id: q.id, step, marks: [...new Set(list(a.marks).filter((m) => own.includes(m)))] });
    }
    book.active = book.active.slice(0, MAX_ACTIVE);
    book.taken = [...new Set(list(data.taken).filter((id) => typeof id === 'string'))];
    book.points = count(data.points);
    book.tracked = book.active.some((a) => a.id === data.tracked) ? data.tracked : book.active[0]?.id || null;
    return book;
  }
}
