# Pawprint Workshop
A small, fictional pet shop with working code, made for learning Claude Code **skills**, **subagents** and **plugins**. Everything in it is made up.

No dependencies; needs Node 22.13 or newer.

## Start
```
npm run set-password    # choose the owner password (10+ characters)
npm start               # shop: http://localhost:4173   owner: http://localhost:4173/admin
npm test
```
There is no default password. Running `set-password` again changes it and signs out every browser.

## Data
Everything is in one SQLite file, `data/pawprint.db`, created on first start with sample products and two sample orders.

| Command | What it does |
|---|---|
| `npm run sale -- preview 20` | Works out 20% off everything: price, cost, profit, margin. Changes nothing. |
| `npm run sale -- apply 20 rope-tug` | Puts it live in the shop. `npm run sale -- end` undoes it. |
| `npm run backup` | Saves a copy in `data/backups/`. Safe while the shop is running. |
| `npm run reset -- --yes` | Saves a backup, then restores the demo data. Keeps the owner password. |
| `npm run reset -- --yes --no-sample-orders` | The same, with no orders, for a clean start. |

To restore a backup, stop the shop and copy the backup over `data/pawprint.db`.

## Settings
| Variable | Default | |
|---|---|---|
| `PORT` | `4173` | |
| `DATABASE_FILE` | `data/pawprint.db` | |
| `TRUST_PROXY` | off | Set to `1` only behind a reverse proxy that sets `X-Forwarded-For` and `X-Forwarded-Proto`. Needed there so the sign-in cookie is https-only and wrong-password limits apply per visitor. |

The server only listens on this machine, so real use needs an https reverse proxy in front.
