import { getCart, setLine } from "../services/cart.js";
import { listProducts } from "../services/inventory.js";
import { placeOrder, trackByEmail, trackByToken } from "../services/orders.js";

/** Everything a shopper can reach. Order lookups are POSTs so emails and private links stay out of server logs. */
export const routes = [
  ["GET", /^\/api\/products$/, ({ store, query }) => listProducts(store, query)],
  ["GET", /^\/api\/cart\/([\w-]{1,100})$/, ({ store, params }) => getCart(store, params[0])],
  ["PUT", /^\/api\/cart\/([\w-]{1,100})$/, ({ store, params, body }) => setLine(store, params[0], body.productId, body.qty)],
  ["POST", /^\/api\/orders$/, ({ store, body }) => placeOrder(store, body)],
  ["POST", /^\/api\/track$/, track],
];

function track({ store, body, limits, ip }) {
  if (body.token) return trackByToken(store, body.token); // 192 random bits: no need to limit guesses
  limits.lookup.check(ip);
  try {
    return trackByEmail(store, body);
  } catch (error) {
    limits.lookup.add(ip);
    throw error;
  }
}
