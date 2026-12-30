import { describe, mightApply, readApply } from "./sale-command.js";

const YES = "Put it live";
const NO = "Refuse";

// Built-in helpers that would otherwise run on the main conversation's model.
const GENERAL = [undefined, "general-purpose", "claude"];

export function register(on, options) {
  const helperModel = options.helperModel ?? "haiku";
  const maxAgents = options.maxAgents ?? 20;
  let started = 0;
  let moved = 0;
  let refused = 0;

  // Price hold: a sale waits for a person who has seen the numbers.
  on("tool.call", { tool: ["Bash", "Monitor"] }, async ($, e, next) => {
    const command = e.command ?? "";
    if (!mightApply(command)) return next(e);
    const sale = readApply(command);
    if (!sale) return { deny: "Price hold: this may change live prices, but it isn't a plain sale command. Run it on its own, like: npm run sale -- apply 20 rope-tug --ends 2027-01-05" };

    const preview = await $.process.run(["node", "--disable-warning=ExperimentalWarning", "scripts/sale.js", "preview", sale.percent, ...sale.only, "--json"]);
    if (preview.exitCode !== 0) return { deny: `Price hold: the preview failed, so the sale was not applied. ${preview.stderr.trim()}` };
    const question = describe(sale, JSON.parse(preview.stdout));

    let answer = NO;
    try {
      answer = await $.ui.ask(question, [YES, NO]);
    } catch {
      // Dismissed, or nobody is there to ask. The answer stays no.
    }
    if (answer === YES) return next(e);
    return { deny: `Price hold: the owner did not approve this sale. Nothing changed. Don't try another way. What they saw:\n${question}` };
  }).catch(async ($, e, next) => {
    if (next.called) return next(e);
    return { deny: `Price hold: the check itself failed (${next.error.kind}), so the command was not run.` };
  });

  // Crew budget, part 1: a general helper with no model of its own gets the cheaper one.
  on("tool.call", { tool: ["Agent"] }, async ($, e, next) => {
    if (e.model || !GENERAL.includes(e.subagent_type)) return next(e);
    moved += 1;
    return next({ ...e, model: helperModel });
  });

  // Crew budget, part 2: a limit on how many start. Waking a finished one up again isn't counted.
  on("agent.spawn", async ($, e, next) => {
    if (e.resume) return next(e);
    if (started >= maxAgents) {
      refused += 1;
      return { deny: `Crew budget: this session has already started ${maxAgents} subagents. Finish with what they found, or ask the user to raise the limit in /plugin.` };
    }
    started += 1; // counted before it starts, so ten at once can't slip past
    return next(e);
  }).catch(async ($, e, next) => {
    if (next.called) return next(e);
    return { deny: `Crew budget: the check itself failed (${next.error.kind}), so no subagent was started.` };
  });

  on("session.start", async ($, e, next) => {
    await $.command.register({ name: "crew", description: "Show how many subagents this session has started" });
    return next(e);
  });
  on("command.run", { command: "crew" }, async () => ({
    text: `Subagents started: ${started} of ${maxAgents}. Moved to ${helperModel}: ${moved}. Refused: ${refused}.`,
  }));
}
