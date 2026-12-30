---
name: pricing-rules
description: Pawprint's pricing rules. Load before writing or reviewing code that touches prices, sales, discounts, costs or margins.
user-invocable: false
---

The full rules are in `docs/PRICING.md`. Read it when you need the exact wording. The ones that get broken:

- Never sell below cost. Keep at least 10% margin, measured as a share of the selling price.
- A percentage comes off the normal price, never off another sale price.
- A sale runs through the end of its last day.
- Whole cents. An exact half cent goes to the shopper.
- What we pay for an item never reaches a shopper, including in API responses.
- Reporting a loss without refusing it is deliberate. The owner decides.
