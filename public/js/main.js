import { api } from "./lib/api.js";
import { cartId } from "./lib/cart-id.js";
import { renderCart } from "./views/cart.js";
import { renderCheckout } from "./views/checkout.js";
import { renderOrder } from "./views/order.js";
import { renderShop } from "./views/shop.js";
import { renderTrack } from "./views/track.js";

const view = document.querySelector("#view");
const drawer = document.querySelector("#drawer");
const cartButton = document.querySelector("#cart-button");
const toastEl = document.querySelector("#toast");
let toastTimer;

function toast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), 2600);
}

const onChange = (cart) =>
  (document.querySelector("#cart-count").textContent = cart.items.reduce((n, i) => n + i.qty, 0));

function closeCart() {
  if (drawer.hidden) return;
  drawer.hidden = true;
  cartButton.focus();
}

/** Each visit gets a fresh element, so a slow answer for a page the shopper has left has nowhere to land. */
async function route() {
  drawer.hidden = true;
  toastEl.hidden = true;
  const page = document.createElement("div");
  view.replaceChildren(page);
  const [, name, token] = location.hash.split("/");
  try {
    if (name === "track") renderTrack(page);
    else if (name === "order") await renderOrder(page, { token, toast });
    else if (name === "checkout") await renderCheckout(page, { onChange });
    else await renderShop(page, { onAdd });
  } catch (error) {
    page.innerHTML = `<div class="panel"><h1>That didn't work</h1><p class="notice bad"></p></div>`;
    page.querySelector(".notice").textContent = error.message;
  }
}

async function onAdd(productId) {
  try {
    const cart = await api(`/cart/${cartId}`);
    const qty = (cart.items.find((i) => i.productId === productId)?.qty ?? 0) + 1;
    onChange(await api(`/cart/${cartId}`, { method: "PUT", body: { productId, qty } }));
    toast("Added to cart");
  } catch (error) {
    toast(error.message);
  }
}

cartButton.addEventListener("click", async () => {
  try {
    await renderCart(drawer, { toast, onChange, close: closeCart });
    drawer.hidden = false;
    drawer.querySelector("[data-close]").focus();
  } catch (error) {
    toast(error.message);
  }
});
document.addEventListener("keydown", (e) => e.key === "Escape" && closeCart());
window.addEventListener("hashchange", () => {
  scrollTo(0, 0);
  route();
});
api(`/cart/${cartId}`).then(onChange, () => {});
route();
