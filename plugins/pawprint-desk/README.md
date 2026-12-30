# pawprint-desk

The pricing tools from one Pawprint shop, packed so the other shops get the same setup.

| You type | What happens |
| :- | :- |
| `/pawprint-desk:price-check 20` | Checks a 20% sale against today's costs. Changes nothing. |
| `/pawprint-desk:price-audit` | One agent looks for broken pricing rules, then three others vote on each finding. |

Install it from Claude Code, inside a Pawprint project:

```
/plugin marketplace add <this repository>
/plugin install pawprint-desk@pawprint-workshop
```
