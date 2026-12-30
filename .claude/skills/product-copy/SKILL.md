---
name: product-copy
description: Write or rewrite a product blurb in Pawprint's voice. Use for product descriptions, blurbs and shop copy.
argument-hint: "<product id>"
context: fork
agent: general-purpose
model: haiku
background: false
allowed-tools: Read Bash(node "${CLAUDE_SKILL_DIR}/scripts/check.mjs" *)
---

Write one blurb for the product `$0`.

1. Read its entry in `src/data/seed.json`. Use only facts from that entry. If a fact isn't there, leave it out.
2. Write the blurb:
   - Two sentences, 14 to 26 words in total.
   - The first sentence starts with what the pet or person gets, not with the product.
   - The second sentence carries the hard fact: a size, a count or a material.
   - Plain words. No exclamation marks, no "perfect", "ultimate", "premium", "must-have" or "furry friend".
3. Check it: `node "${CLAUDE_SKILL_DIR}/scripts/check.mjs" "$0" "<your blurb>"`. If it reports a problem, fix that and check again.
4. Reply with the two sentences and nothing else, even when a fact you wanted is missing. Don't edit any file.

Three good ones, for things we don't sell. Notice that no two start the same way:
- "Naps get longer when the breeze can reach underneath. A raised mesh cot on a steel frame, 60 cm wide."
- "Wet floors stop being your problem. The heavy ceramic bowl holds 1 litre and has a rubber ring under it."
- "Small birds get a reason to climb. Three apple-wood perches of different widths, with bolts included."
