# Pawprint Workshop

A fictional pet-supply store for learning Claude Code skills, subagents and plugins. All data is made up.

## Commands
- `npm start`: http://localhost:4173
- `npm test`: Node's built-in test runner. No dependencies to install. Needs Node 22.13+.
- `npm run sale -- preview 20 [product ids]`: works out a sale without changing anything. `apply` and `end` change live prices.
- `npm run set-password`, `npm run backup`, `npm run reset`: see README.

## Layout
- `src/services/`: business rules (inventory, promos, cart, orders, owner sign-in, history)
- `src/lib/store.js`: SQLite connection and `tx`. `src/lib/schema.js`: tables. Data is in `data/pawprint.db` (not in git)
- `src/routes/api.js`: shopper routes. `src/routes/admin.js`: owner routes, all behind the sign-in check in `src/app.js`
- `public/js/views/`: shopper screens. `public/js/admin/`: owner screens. One module each, no framework, no build step

## Conventions
- Money is integer cents. Prices follow `docs/PRICING.md`.
- No runtime dependencies.
- Anything that changes stock, a price or an order runs inside `store.tx` and calls `store.record`, so a change is complete or not there at all.
- Changing a table means raising `SCHEMA_VERSION` and adding a step to `UPGRADES`.
- Every behaviour change gets a test in `test/`.
- Escape anything user-controlled before putting it in `innerHTML`.
