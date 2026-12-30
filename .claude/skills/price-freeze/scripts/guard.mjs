// PreToolUse hook. Exit 2 refuses the call and shows Claude the message. If this script can't tell, it refuses.
const refuse = (why) => {
  console.error(`Prices are frozen: ${why}. Previews still work: npm run sale -- preview 20`);
  process.exit(2);
};

const COMMANDS = [
  [/\bsale(\.js)?["']?[\s"'-]+(apply|end)\b/, "this would change live prices"],
  [/\b(applySale|endSale)\b/, "this would change live prices"],
  [/\b(sale_price|sale_ends)\b|\bupdate\s+products\b/i, "this writes to the price table"],
  [/\breset(\.js)?\b.*--yes/s, "a reset puts every price back"],
];
const PRICE_FILES = /(^|\/)(src\/data\/seed\.json|src\/services\/promos\.js|scripts\/sale\.js|data\/pawprint\.db)$/;

let text = "";
for await (const chunk of process.stdin) text += chunk;
let call;
try {
  call = JSON.parse(text);
} catch {
  refuse("the guard couldn't read this request");
}
const { command, file_path: file } = call.tool_input ?? {};
if (typeof command === "string") {
  const hit = COMMANDS.find(([pattern]) => pattern.test(command));
  if (hit) refuse(hit[1]);
} else if (typeof file === "string") {
  if (PRICE_FILES.test(file.replaceAll("\\", "/"))) refuse("this file sets prices");
} else refuse("the guard doesn't recognise this request");
