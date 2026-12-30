# pawprint-desk

The pricing tools from one Pawprint shop, packed so the other shops get the same setup.

| You type | What happens |
| :- | :- |
| `/pawprint-desk:price-check 20` | Checks a 20% sale against today's costs. Changes nothing. |
| `/pawprint-desk:price-audit` | One agent looks for broken pricing rules, then three others vote on each finding. |
| `/crew` | Shows how many subagents this session has started, and on which models. |

It also works on its own:

- **Price hold.** When Claude tries to put a sale live, the command waits while you see the prices, the costs and any loss. No answer means no sale.
- **Crew budget.** General helpers that Claude starts without choosing a model run on a cheaper one, and there's a limit per session. Set both with `/plugin`.
- **Proof check.** The price auditor can't finish until each line it quotes really is in the file.

The price hold covers commands Claude runs. It doesn't stop a person, or code that writes to the database directly.

Install it from Claude Code, inside a Pawprint project:

```
/plugin marketplace add <this repository>
/plugin install pawprint-desk@pawprint-workshop
```
