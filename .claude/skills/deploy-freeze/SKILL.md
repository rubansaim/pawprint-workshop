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

Deploys are now frozen for this session. A guard blocks them. Everything else still works.

Confirm in one sentence that the freeze is on.
