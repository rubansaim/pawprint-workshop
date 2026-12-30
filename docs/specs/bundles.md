# Spec: the Walk Kit bundle

Buying a **Trailhead Leash** (`lead-trail`) and a **Harbor Rope Tug** (`rope-tug`) together takes 15% off the pair.

## Rules
1. Every complete pair gets the discount. Leftover items are charged at their current price. Two leashes and one tug is one pair.
2. The 15% comes off what the pair costs right now, so it works on top of a running sale.
3. The pair's bundle price is rounded the way sale prices are (rule 4 in `docs/PRICING.md`). The discount is the difference, worked out per pair.
4. If the bundle price would leave less than 10% margin on the pair, there is no bundle discount.
5. Free shipping looks at what the shopper pays for the goods: the subtotal after the discount.
6. An order remembers the discount it was placed with.

## What the code returns
`getCart` keeps its current fields and gains two. `subtotal` stays the sum before the discount.
```js
{ items, subtotal, discount, bundles, shipping, total } // total = subtotal - discount + shipping
bundles: [{ id: "walk-kit", name: "Walk Kit", count: 1, discount: 555 }] // [] when there is none
```
`trackByToken`, `trackByEmail` and `getOrder` gain `discount` next to `subtotal`. It is `0` when there was none, including for orders placed before this feature.

## Screens
The cart, the checkout and the order page show a "Walk Kit" line with the discount when there is one.
