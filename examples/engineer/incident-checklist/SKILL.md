---
name: incident-checklist
description: Run the first 15 minutes of an incident. Use when the site is down, slow or showing errors to customers.
---

Work in this order, and say which step you are on.

1. **What do customers see?** One sentence. No causes yet.
2. **When did it start?** Find the first bad line in the logs and the last change before it.
3. **Can we undo it?** If a recent change lines up, suggest undoing it before you look for the cause. Wait for a yes.
4. **Is it over?** Prove it with the same check that showed the problem.
5. **Write it down:** time started, time fixed, what customers saw, what we changed, what we still don't know.

Mark every cause as **proved** or **guess**. Don't restart, delete or deploy anything without a yes.
