---
name: price-audit
description: Audit the pricing code. One agent looks for broken rules, then three others who don't know its reasoning vote on each finding.
disable-model-invocation: true
---

1. Start the `pawprint-desk:price-auditor` agent: "Audit the pricing code." Don't add hints about what to look for.
2. For each finding it returns, start three `pawprint-desk:sceptic` agents at the same time. Give each one only the claim and the file path. Leave out the proof, the auditor's reasoning, the other findings and the fact that anyone else is voting.
3. Keep a finding when at least two of its three sceptics answer STANDS.

Show a table: finding, votes, kept or dropped. Under it, say in one line why each dropped finding fell. Don't fix anything.
