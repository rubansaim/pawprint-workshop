# Starters for seven jobs

One small skill or subagent for each job. Copy one, change the rules to yours, and try it.

| Job | Starter | Kind |
| :- | :- | :- |
| Software engineer | `engineer/incident-checklist/` | Skill |
| Product manager | `product/interview-reader.md` | Subagent |
| Designer | `design/first-time-user.md` | Subagent |
| Legal | `legal/nda-first-pass/` | Skill |
| Teacher | `teaching/confused-student.md` | Subagent |
| Marketer | `marketing/brand-voice/` | Skill |
| Seller | `sales/call-prep/` | Skill |

- **A skill** is a folder. Copy it to `~/.claude/skills/` and type its name, like `/call-prep Acme`.
- **A subagent** is one file. Copy it to `~/.claude/agents/` and ask for it by name: "use the first-time-user agent on this screen".

Each folder also has a `sample-…` file with made-up material to try it on.

To share one with your team, put it in a plugin. `plugins/pawprint-desk/` in this repository is a working example.
