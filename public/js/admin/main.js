import { api } from "../lib/api.js";
import { renderOrder } from "./order.js";
import { renderOrders } from "./orders.js";
import { renderSignIn } from "./sign-in.js";
import { renderStock } from "./stock.js";
import { renderToday } from "./today.js";
import { toast } from "./ui.js";

const view = document.querySelector("#view");
const header = document.querySelector(".top");
const TITLES = { today: "Today", orders: "Orders", stock: "Stock" };

function showSignIn() {
  document.querySelector("#ask").close();
  header.hidden = true;
  document.title = "Sign in · Pawprint Supply Co.";
  const page = document.createElement("div");
  view.replaceChildren(page);
  renderSignIn(page, route);
}

/** Owner API call. If the sign-in has run out, shows the sign-in page and then returns to where you were. */
async function admin(path, options) {
  try {
    return await api(`/admin${path}`, options);
  } catch (error) {
    if (error.status === 401) showSignIn();
    throw error;
  }
}

/** Each visit gets a fresh element, so a slow answer for a page you have left has nowhere to land. */
async function route() {
  const [path, search] = location.hash.replace(/^#\/?/, "").split("?");
  const [section, id] = path.split("/");
  const name = TITLES[section] ? section : "today";
  const page = document.createElement("div");
  header.hidden = false;
  document.querySelector("#toast").hidden = true;
  document.querySelector("#ask").close();
  view.replaceChildren(page);
  document.title = `${name === "orders" && id ? id : TITLES[name]} · Pawprint owner`;
  for (const link of header.querySelectorAll("nav a")) {
    if (link.hash === `#/${name}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  try {
    if (name === "orders" && id) await renderOrder(page, { admin, id });
    else if (name === "orders") await renderOrders(page, { admin, query: new URLSearchParams(search) });
    else if (name === "stock") await renderStock(page, { admin });
    else await renderToday(page, { admin });
  } catch (error) {
    if (!page.isConnected) return;
    page.innerHTML = `<div class="panel stack"><h1>That didn't load</h1><p class="notice bad"></p><div><button class="secondary">Try again</button></div></div>`;
    page.querySelector(".notice").textContent = error.message;
    page.querySelector("button").onclick = route;
  }
}

document.querySelector("#sign-out").onclick = async () => {
  try {
    await api("/admin/session", { method: "DELETE" });
  } catch (error) {
    if (error.status !== 401) return toast(error.message);
  }
  showSignIn();
};

window.addEventListener("hashchange", () => {
  if (header.hidden) return; // still signing in; the new address is used afterwards
  scrollTo(0, 0);
  route();
});

const session = await api("/admin/session").catch(() => ({ signedIn: false }));
if (session.signedIn) route();
else showSignIn();
