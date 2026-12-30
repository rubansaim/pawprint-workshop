export const SCHEMA_VERSION = 2;

/** Survives `npm run reset`: the owner's sign-in is not shop data. */
export const OWNER_TABLES = `
  CREATE TABLE owner (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL
  );
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    expires_at TEXT NOT NULL
  );
`;

/** The CHECKs are the last line of defence: even a bug in a service cannot store negative stock. */
export const SHOP_TABLES = `
  CREATE TABLE products (
    id TEXT PRIMARY KEY,
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    species TEXT NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0),
    cost INTEGER NOT NULL CHECK (cost >= 0),
    sale_price INTEGER CHECK (sale_price >= 0),
    sale_ends TEXT,
    stock INTEGER NOT NULL CHECK (typeof(stock) = 'integer' AND stock >= 0),
    rating REAL NOT NULL,
    blurb TEXT NOT NULL,
    art TEXT NOT NULL,
    tint TEXT NOT NULL
  );
  CREATE TABLE carts (
    id TEXT PRIMARY KEY,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE cart_lines (
    cart_id TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL REFERENCES products(id),
    qty INTEGER NOT NULL CHECK (qty > 0),
    PRIMARY KEY (cart_id, product_id)
  );
  CREATE TABLE orders (
    number INTEGER PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    checkout_key TEXT UNIQUE,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL CHECK (status IN ('processing', 'packed', 'shipped', 'delivered', 'cancelled')),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('unpaid', 'paid')),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    line1 TEXT NOT NULL,
    line2 TEXT NOT NULL,
    city TEXT NOT NULL,
    region TEXT NOT NULL,
    postcode TEXT NOT NULL,
    country TEXT NOT NULL,
    subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
    shipping INTEGER NOT NULL CHECK (shipping >= 0),
    total INTEGER NOT NULL CHECK (total = subtotal + shipping),
    carrier TEXT,
    tracking_number TEXT,
    placed_at TEXT NOT NULL,
    packed_at TEXT,
    shipped_at TEXT,
    delivered_at TEXT,
    cancelled_at TEXT,
    CHECK (status NOT IN ('shipped', 'delivered') OR (carrier IS NOT NULL AND tracking_number IS NOT NULL))
  );
  CREATE INDEX orders_by_status ON orders(status, placed_at);
  CREATE TABLE order_items (
    order_number INTEGER NOT NULL REFERENCES orders(number),
    product_id TEXT NOT NULL REFERENCES products(id),
    name TEXT NOT NULL,
    qty INTEGER NOT NULL CHECK (qty > 0),
    price INTEGER NOT NULL CHECK (price >= 0),
    PRIMARY KEY (order_number, product_id)
  );
  CREATE TABLE history (
    id INTEGER PRIMARY KEY,
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    order_number INTEGER REFERENCES orders(number),
    product_id TEXT REFERENCES products(id),
    detail TEXT NOT NULL
  );
  CREATE INDEX history_by_order ON history(order_number);
  CREATE INDEX history_by_product ON history(product_id);
  CREATE TRIGGER history_no_update BEFORE UPDATE ON history BEGIN SELECT RAISE(ABORT, 'history is append-only'); END;
  CREATE TRIGGER history_no_delete BEFORE DELETE ON history BEGIN SELECT RAISE(ABORT, 'history is append-only'); END;
`;

/** UPGRADES[n] takes a version n database to version n + 1. New databases skip these. */
export const UPGRADES = {
  1: (store, seed) => {
    store.exec(`ALTER TABLE products ADD COLUMN cost INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0);
      ALTER TABLE products ADD COLUMN sale_price INTEGER CHECK (sale_price >= 0);
      ALTER TABLE products ADD COLUMN sale_ends TEXT;`);
    for (const { id, cost } of seed.products) store.run("UPDATE products SET cost = ? WHERE id = ?", cost, id);
  },
};

/** Children first, so foreign keys hold while dropping. */
export const DROP_SHOP_TABLES = ["history", "order_items", "orders", "cart_lines", "carts", "products"]
  .map((table) => `DROP TABLE ${table};`)
  .join("\n");
