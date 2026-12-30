---
name: price-freeze
description: Lock prices for the rest of this session. Previews still work.
disable-model-invocation: true
hooks:
  PreToolUse:
    - matcher: "Bash|Edit|Write"
      hooks:
        - type: command
          command: 'node "${CLAUDE_PROJECT_DIR}/.claude/skills/price-freeze/scripts/guard.mjs"'
---

Prices are now frozen for this session. A guard refuses anything that changes them. Previews are fine.

If someone asks for a price change, say prices are frozen and offer a preview. Don't look for another way to make the change. The freeze ends with this session, or with `/clear`.

Confirm in one sentence that the freeze is on.
