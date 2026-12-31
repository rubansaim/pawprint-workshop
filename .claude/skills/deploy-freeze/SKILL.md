---
name: deploy-freeze
description: Block deploys for the rest of this session. Tests still work.
disable-model-invocation: true
hooks:
  PreToolUse:
    - matcher: "Bash"
      hooks:
        - type: command
          command: 'node "${CLAUDE_PROJECT_DIR}/.claude/skills/deploy-freeze/guard.mjs"'
---

Deploys are now frozen for this session. A guard blocks them. Everything else is fine.

If someone asks for a deploy, say that it's frozen until this session ends. Don't look for another way to do it.

Confirm in one sentence that the freeze is on.
