// Plans, applies and ends sales. Runs on this machine only.
//   npm run sale -- preview 20 [product ids...] [--json]
//   npm run sale -- apply 20 [product ids...] [--ends 2027-01-05]
//   npm run sale -- end
import { createStore, databaseFile } from "../src/lib/store.js";
import { applySale, endSale, planSale } from "../src/services/promos.js";

const args = process.argv.slice(2);
const flag = args.indexOf("--ends");
const ends = flag === -1 ? new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) : args.splice(flag, 2)[1];
const json = args.includes("--json");
const [command, percent, ...only] = args.filter((a) => a !== "--json");

const dollars = (cents) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
const table = (plan) =>
  [["product", "now", "sale", "cost", "profit", "margin"], ...plan.map((p) => [p.id, dollars(p.before), dollars(p.after), dollars(p.cost), dollars(p.profit), `${p.margin}%`])]
    .map(([id, ...cells]) => id.padEnd(14) + cells.map((c) => c.padStart(9)).join(""))
    .join("\n");

const store = createStore({ file: databaseFile() });
try {
  if (command === "preview" && percent === undefined) {
    console.log("No percentage given. Example: npm run sale -- preview 20 rope-tug");
  } else if (command === "preview" && json) {
    console.log(JSON.stringify(planSale(store, { percent: Number(percent), only })));
  } else if (command === "preview") {
    console.log(table(planSale(store, { percent: Number(percent), only })));
    console.log("\nPreview only. Nothing changed.");
  } else if (command === "apply") {
    console.log(table(applySale(store, { percent: Number(percent), only, ends })));
    console.log(`\nLive in the shop now, until the end of ${ends}.`);
  } else if (command === "end") {
    console.log(`${endSale(store).length} products back to their normal price.`);
  } else {
    console.error("Usage: npm run sale -- preview|apply <percent> [product ids...] [--ends YYYY-MM-DD], or: npm run sale -- end");
    process.exitCode = 2;
  }
} catch (error) {
  if (!error.status) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  store.close();
}
