---
name: review-changes
description: Review my uncommitted changes for bugs. Skips itself when nothing has changed.
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/has-changes.mjs")
---

!`node "${CLAUDE_SKILL_DIR}/has-changes.mjs"`

Those are my uncommitted changes. Look for bugs in them.

1. Only report a problem you can point to: file, line, and what goes wrong.
2. Start with the worst one.
3. No problems? Say so in one sentence.
