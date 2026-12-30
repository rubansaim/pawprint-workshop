import { api, escapeHtml, money } from "../lib/api.js";
import { cartId } from "../lib/cart-id.js";

/** Why a line can't be bought as it stands, or "" when it can. */
export const shortage = (i) =>
  i.qty <= i.available ? "" : i.available === 0 ? "Sold out. Please remove it." : `Only ${i.available} left. Please lower the quantity.`;

export const totalsHtml = (cart) => `
  <div class="row"><span>Subtotal</span><span>${money(cart.subtotal)}</span></div>
  <div class="row"><span>Shipping</span><span>${cart.shipping ? money(cart.shipping) : "Free"}</span></div>
  <div class="row price"><span>Total</span><span>${money(cart.total)}</span></div>`;

export async function renderCart(drawer, { toast, onChange, close }) {
  const cart = await api(`/cart/${cartId}`);
  onChange(cart);
  const ready = cart.items.length > 0 && !cart.items.some(shortage);
  drawer.innerHTML = `
    <div class="row"><h2 style="margin:0">Your cart</h2><button data-close>Close ✕</button></div>
    ${cart.items.length === 0 ? `<p class="muted">Nothing here yet.</p>` : ""}
    ${cart.items
      .map(
        (i) => `<div class="line"><div class="row">
          <div><strong>${escapeHtml(i.name)}</strong><br><span class="muted">${money(i.price)} each</span></div>
          <div class="row qty">
            <button data-qty="${i.productId}:${Math.min(i.qty - 1, i.available)}" aria-label="Fewer ${escapeHtml(i.name)}">−</button>${i.qty}<button data-qty="${i.productId}:${i.qty + 1}" aria-label="More ${escapeHtml(i.name)}" ${i.qty >= i.available ? "disabled" : ""}>+</button>
          </div></div>
          ${shortage(i) ? `<span class="short">${shortage(i)}</span>` : ""}
        </div>`,
      )
      .join("")}
    <div class="totals">
      ${totalsHtml(cart)}
      <button class="primary" data-checkout ${ready ? "" : "disabled"}>Check out</button>
    </div>`;

  drawer.onclick = async (e) => {
    if (e.target.closest("[data-close]")) return close();
    if (e.target.closest("[data-checkout]")) {
      drawer.hidden = true;
      location.hash = "#/checkout";
      return;
    }
    const button = e.target.closest("[data-qty]");
    if (!button) return;
    try {
      const [productId, n] = button.dataset.qty.split(":");
      await api(`/cart/${cartId}`, { method: "PUT", body: { productId, qty: Number(n) } });
    } catch (error) {
      toast(error.message);
    }
    const again = button.getAttribute("aria-label");
    await renderCart(drawer, { toast, onChange, close }).catch((error) => toast(error.message));
    const same = [...drawer.querySelectorAll("[data-qty]")].find((b) => b.getAttribute("aria-label") === again && !b.disabled);
    (same ?? drawer.querySelector("[data-close]")).focus();
    if (location.hash === "#/checkout") dispatchEvent(new Event("cart-changed"));
  };
}
