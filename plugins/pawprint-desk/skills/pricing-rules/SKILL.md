---
name: pricing-rules
description: Pawprint's pricing rules. Load before planning, checking or coding anything about prices, sales, discounts, costs or margins.
user-invocable: false
---

# Pricing rules

## Sale prices
1. **Never sell below cost.** Profit on every item must be above zero.
2. **Keep at least 10% margin during a sale.** Margin is `(sale price - cost) / sale price`, so it is a share of what the shopper pays, not of what we paid.
3. **The percentage comes off the normal price.** Never off another sale price.
4. **Whole cents only.** An exact half cent goes to the shopper: $7.875 becomes $7.87.
5. **A sale runs through the end of its last day.** A sale ending January 5 is still on at 11 pm on January 5.
6. **What we pay for an item stays private.** Shoppers never see a cost or a margin, in the page or in the data behind it.

## Who decides
- The command reports a loss but does not refuse one. Clearing old stock below cost is sometimes right, and that is the owner's call.
- Claude may preview any sale. Applying one changes what customers pay, so the owner says yes first, having seen the price, the cost and the profit.

## If an item breaks a rule
Suggest the largest whole percentage that keeps 10% margin, or leave the item out of the sale. Don't raise the normal price to make a discount look bigger.
