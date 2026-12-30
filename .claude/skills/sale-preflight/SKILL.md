---
name: sale-preflight
description: Start a sale safely. Checks the shop first and cancels itself if anything is wrong.
argument-hint: "<percent> [product ids]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/scripts/preflight.mjs"), Bash(npm run --silent sale -- preview *)
---

!`node "${CLAUDE_SKILL_DIR}/scripts/preflight.mjs"`

The shop passed its checks. Plan this sale: $ARGUMENTS

1. Run `npm run --silent sale -- preview` with those values.
2. Leave out any product that would sell at a loss or under 10% margin, and say which and why.
3. Show what's left as a short table: product, now, sale price, profit.
4. Ask the owner whether to put it live. Only a clear yes counts. Then run `npm run sale -- apply` with exactly the products they agreed to.
