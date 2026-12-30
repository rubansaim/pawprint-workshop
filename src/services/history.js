const shape = (row) => ({
  id: row.id,
  at: row.at,
  actor: row.actor,
  action: row.action,
  orderId: row.order_number ? `PW-${row.order_number}` : null,
  productId: row.product_id,
  productName: row.product_name,
  detail: JSON.parse(row.detail),
});

const SELECT = "SELECT h.*, p.name AS product_name FROM history h LEFT JOIN products p ON p.id = h.product_id";

export const orderHistory = (store, number) =>
  store.all(`${SELECT} WHERE h.order_number = ? ORDER BY h.id DESC`, number).map(shape);

export const productHistory = (store, productId, limit = 100) =>
  store.all(`${SELECT} WHERE h.product_id = ? ORDER BY h.id DESC LIMIT ?`, productId, limit).map(shape);

export const recentHistory = (store, limit = 12) =>
  store.all(`${SELECT} WHERE h.action NOT IN ('stock.opening', 'order.sample', 'stock.sold', 'stock.returned') ORDER BY h.id DESC LIMIT ?`, limit).map(shape);
