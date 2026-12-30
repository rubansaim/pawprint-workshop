const START = /^(?:npm run (?:--silent |-s )?sale --|node (?:--disable-warning=ExperimentalWarning )?(?:\.\/)?scripts\/sale\.js) apply (.+)$/;

/** Could this shell command put a sale live? Wide on purpose: a false alarm costs one question. */
export const mightApply = (command) => /\bsale(\.js)?["']?[\s"'-]+apply\b|\bapplySale\b|\bsale_price\b/.test(command);

/** Reads a plain apply command. Returns null for anything it can't read exactly, such as a chain or a variable. */
export function readApply(command) {
  const words = START.exec(command.trim())?.[1].split(/\s+/);
  if (!words) return null;
  const flag = words.indexOf("--ends");
  const ends = flag === -1 ? null : words.splice(flag, 2)[1];
  const [percent, ...only] = words;
  if (!/^\d{1,2}$/.test(percent ?? "") || !only.every((id) => /^[a-z][a-z0-9-]*$/.test(id))) return null;
  if (flag !== -1 && !/^\d{4}-\d{2}-\d{2}$/.test(ends ?? "")) return null;
  return { percent, only, ends };
}

const dollars = (cents) => `$${(Math.abs(cents) / 100).toFixed(2)}`;

/** What the owner needs to see before saying yes. `plan` is what `sale.js preview --json` prints. */
export function describe({ percent, ends }, plan) {
  const losing = plan.filter((p) => p.profit <= 0);
  const thin = plan.filter((p) => p.profit > 0 && p.margin < 10);
  const lines = [`Put ${plan.length} product${plan.length === 1 ? "" : "s"} on sale at ${percent}% off${ends ? ` until ${ends}` : " for a week"}?`];
  for (const p of losing) lines.push(`LOSS  ${p.name}: ${dollars(p.before)} → ${dollars(p.after)}, we paid ${dollars(p.cost)}. ${dollars(p.profit)} lost on each one.`);
  for (const p of thin) lines.push(`THIN  ${p.name}: ${dollars(p.before)} → ${dollars(p.after)}, we paid ${dollars(p.cost)}. ${p.margin}% margin; the rule is 10%.`);
  if (!losing.length && !thin.length) lines.push("Every product keeps at least 10% margin.");
  return lines.join("\n");
}
