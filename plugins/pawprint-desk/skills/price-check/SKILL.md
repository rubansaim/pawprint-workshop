---
name: price-check
description: Check whether a discount is safe before a sale. Use when someone asks "can we do 20% off", "what would a sale on X look like", or wants a discount, promo or sale price checked.
argument-hint: "<percent> [product ids]"
allowed-tools: Bash(npm run --silent sale -- preview *), Bash(npm run sale -- preview *)
---

## Today's numbers
!`npm run --silent sale -- preview $ARGUMENTS`

## Your job
Judge each row against these limits. The table is live, so don't recalculate it.

- Profit at or below zero: **Stop**. We would pay people to take it.
- Margin under 10%: **Too thin**.
- Anything else: **Fine**.

Answer with one line for each product that isn't fine, giving the sale price, the cost and the gap. Then say how many are fine. For each problem, find the largest whole percentage that keeps 10% margin and suggest it. Confirm it with `npm run sale -- preview <percent> <product id>`.

Never apply a sale from this skill. For rounding, end dates and who decides, use the `pricing-rules` skill.
