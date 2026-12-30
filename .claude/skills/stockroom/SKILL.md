---
name: stockroom
description: Find which bin in Pawprint's stock room holds something. Use when someone asks where a part or supply is kept.
argument-hint: "<what you're looking for>"
allowed-tools: Bash(grep *)
---

Find this in the stock room list: $ARGUMENTS

The list has 1,400 lines, so search it and don't read it: `grep -i "<word>" "${CLAUDE_SKILL_DIR}/bins.txt"`. If one word finds nothing, try another name for the same thing.

Answer with the bin, the aisle, the shelf and how many are left. If it isn't in the list, say so.
