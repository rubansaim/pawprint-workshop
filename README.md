# Pawprint Workshop
A small, fictional pet shop with working code, made for learning Claude Code **skills**, **subagents** and **plugins**. Everything in it is made up.

No dependencies; needs Node 22.13 or newer.

## Try the workshop
Start Claude Code in this folder. It asks whether you trust the folder first, because the project contains hooks: small scripts that run by themselves. They're in `.claude/skills/price-freeze/scripts/`, `.claude/hooks/` and `plugins/pawprint-desk/hooks/`, and short enough to read.

| Type this | What it shows |
| :- | :- |
| `/price-check 20` | A skill with live numbers in it before Claude starts reading |
| `/sale-preflight 20` | A skill that cancels itself when the shop isn't ready |
| `/stockroom leash repair kit` | A skill that searches a long list without loading it. Compare it with the version at tag `01-skills` |
| `/price-freeze` | A guard that exists only after you switch it on |
| `Use the log-detective agent on logs/shop-2026-12-29.log. What went wrong that day?` | A subagent that reads 24,000 lines so your chat doesn't have to |
| `/price-audit` | An auditor that must prove each finding, then three voters who don't know its reasoning |
| `claude --agent tech-lead` | A lead that can't write code, with a builder and a tester. Try: "Build docs/specs/bundles.md" |
| `claude --plugin-dir plugins/pawprint-desk` | The same tools as a plugin, with a hold on live price changes |

Each chapter is a tag, so you can start where you like: `00-start` (no tools yet), `01-skills`, `01-skills-fixed`, `02-subagents`, `03-packed`, `04-plugin`, `05-starters`.

Not a coder? [`examples/`](examples/) has a starter for seven different jobs.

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
