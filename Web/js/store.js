// The store (student-features, after #8's Store): what the wallet's cash (money.js) is for. The Garage's cars and the
// Character menu's outfits and hats each have a price; one bought is the player's for good (saved as 'storeOwned') and
// picked as before. The cash comes from quests (side-quests.js), A2 Eats deliveries (food-delivery.js), shifts at a
// job (jobs.js) and the bank (bank-robbery.js). The maize car, everyday clothes and no hat are free.
import { save, load } from '../lamp-game.js';

export const PRICES = {
  car: { aventador: 600, gt3rs: 450, r8spyder: 350 },
  outfit: { blockM: 60, sweatshirt: 90, jersey: 120 },
  hat: { cap: 35, beanie: 30 }
};
const SAVE_KEY = 'storeOwned';

export function createStore({ money, notice }) {
  const owned = new Set(Array.isArray(load(SAVE_KEY)) ? load(SAVE_KEY) : []);
  const key = (kind, id) => `${kind}:${id}`;
  const price = (kind, id) => PRICES[kind]?.[id] ?? 0;
  const has = (kind, id) => !price(kind, id) || owned.has(key(kind, id));
  return {
    price, has,
    // the item `id` of `kind` ('car', 'outfit', 'hat'), bought if it isn't the player's yet: true once it is theirs
    buy(kind, id, name) {
      if (has(kind, id)) return true;
      const cost = price(kind, id), cash = money()?.wallet ?? 0;
      if (cash < cost) {
        notice(`${name} costs $${cost}: $${cost - cash} more to go. Quests, A2 Eats deliveries and job shifts pay.`, 3.5);
        return false;
      }
      money().pay(-cost, `bought the ${name}`);
      owned.add(key(kind, id));
      save(SAVE_KEY, [...owned]);
      notice(`Bought: ${name} · −$${cost}`, 2.5);
      return true;
    },
    // each priced button's tag: its price until it's bought
    label(button, kind, id) {
      let tag = button.querySelector('.pop-price');
      if (!price(kind, id)) { tag?.remove(); return; }
      if (!tag) { tag = document.createElement('span'); tag.className = 'pop-price'; button.appendChild(tag); }
      const text = has(kind, id) ? 'Owned' : `$${price(kind, id)}`;
      if (tag.textContent !== text) tag.textContent = text;
      tag.classList.toggle('owned', has(kind, id));
    },
    reset() { owned.clear(); save(SAVE_KEY, []); }
  };
}
