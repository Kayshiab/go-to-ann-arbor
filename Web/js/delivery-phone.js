import { OrderState } from './delivery-quest.js';

export function deliveryPhone(quest, controller, touch, gamepad, onAccept) {
  const dialog = document.getElementById('delivery-phone');
  const list = document.getElementById('delivery-list');
  const heading = document.getElementById('delivery-heading');
  const summary = document.getElementById('delivery-summary');
  const toggle = document.getElementById('delivery-toggle');
  const label = document.getElementById('delivery-label');
  const distance = document.getElementById('delivery-distance');
  const events = new AbortController();
  const options = { signal: events.signal };

  function update() {
    const target = quest.destination;
    const position = controller.getActiveEntity().position;
    const step = quest.active?.state === OrderState.PICKING_UP ? 'Pick up' : 'Deliver';
    label.textContent = target ? step + ' · ' + target.name : 'Phone';
    distance.textContent = target ? Math.round(Math.hypot(position.x - target.x, position.z - target.z)) + ' m' : '';
  }

  function show() {
    if (dialog.open) return;
    const active = quest.active;
    const orders = active ? [active] : quest.orders;
    const pickup = active?.state === OrderState.PICKING_UP;
    heading.textContent = active ? (pickup ? 'Picking up' : 'Out for delivery') : 'Deliveries';
    summary.textContent = active
      ? 'Press F on foot at ' + quest.destination.name + '.'
      : orders.length + ' available in Ann Arbor';
    list.replaceChildren();
    for (const order of orders) {
      const item = document.createElement('article');
      const from = document.createElement('b');
      const to = document.createElement('span');
      from.textContent = order.store.name;
      to.textContent = order.customer.name;
      const button = document.createElement('button');
      button.textContent = active ? 'Back to navigation' : 'Accept order';
      if (!active) button.setAttribute('aria-label', 'Accept ' + order.store.name + ' to ' + order.customer.name);
      button.onclick = () => {
        if (!active && quest.accept(order)) onAccept();
        dialog.close();
      };
      item.append(from, to, button);
      list.append(item);
    }
    controller.resetInput();
    controller.keysSuspended = true;
    touch.setEnabled(false);
    gamepad.reset();
    dialog.showModal();
    list.scrollTop = 0;
  }

  toggle.addEventListener('click', show, options);
  dialog.querySelector('header button').addEventListener('click', () => dialog.close(), options);
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.code === 'KeyP' && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) dialog.close();
  }, options);
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    controller.keysSuspended = false;
    touch.setEnabled(true);
    gamepad.reset();
  }, options);

  return {
    show, update,
    get open() { return dialog.open; },
    dispose() {
      events.abort();
      dialog.close();
      list.replaceChildren();
    }
  };
}
