export const OrderState = Object.freeze({
  QUEUE: 'queue',
  PICKING_UP: 'picking_up',
  DELIVERY: 'delivery',
  DELIVERED: 'delivered'
});

export class DeliveryQuest {
  active = null;

  constructor(stores, customers) {
    this.stores = stores;
    this.customers = customers;
    this.reset();
  }

  reset() {
    this.active = null;
    const stores = this.stores.slice();
    const customers = this.customers.slice();
    this.orders = [];
    while (stores.length && customers.length) {
      const [store] = stores.splice(Math.floor(Math.random() * stores.length), 1);
      const [customer] = customers.splice(Math.floor(Math.random() * customers.length), 1);
      this.orders.push({ store, customer, state: OrderState.QUEUE });
    }
  }

  get destination() {
    if (!this.active) return null;
    return this.active.state === OrderState.PICKING_UP ? this.active.store : this.active.customer;
  }

  accept(order) {
    const index = this.orders.indexOf(order);
    if (this.active || index < 0 || order.state !== OrderState.QUEUE) return false;
    order.state = OrderState.PICKING_UP;
    this.active = order;
    this.orders.splice(index, 1);
    // A single replacement would repeat the accepted pair. Swap destinations with
    // one random offer to keep each restaurant and customer on the list once.
    if (this.orders.length) {
      const partner = Math.floor(Math.random() * this.orders.length);
      const other = this.orders[partner];
      this.orders[partner] = { store: other.store, customer: order.customer, state: OrderState.QUEUE };
      this.orders.push({ store: order.store, customer: other.customer, state: OrderState.QUEUE });
    }
    return true;
  }

  actionNear(position) {
    const target = this.destination;
    if (!target || Math.hypot(position.x - target.x, position.z - target.z) > 5.5) return '';
    return this.active.state === OrderState.PICKING_UP ? 'Pick up order' : 'Drop off order';
  }

  interact(position) {
    if (!this.actionNear(position)) return null;
    const order = this.active;
    if (order.state === OrderState.PICKING_UP) {
      order.state = OrderState.DELIVERY;
    } else {
      order.state = OrderState.DELIVERED;
      this.active = null;
    }
    return order.state;
  }
}
