import { api, escapeHtml, money } from "../lib/api.js";
import { artFor } from "../lib/art.js";

const filters = { q: "", species: "" };
const SPECIES = ["", "Dog", "Cat", "Bird"];

function card(p) {
  const low = p.stock <= 3;
  return `<article class="card">
    <div class="art" style="background:${p.tint}">${artFor(p)}</div>
    <div class="info">
      <h3>${escapeHtml(p.name)}</h3>
      <p class="muted">${escapeHtml(p.blurb)}</p>
      <span class="stock ${low ? "low" : ""}">${p.stock === 0 ? "Sold out" : low ? `Only ${p.stock} left` : "In stock"} · ★ ${p.rating}</span>
      <div class="row" style="margin-top:auto">
        <span class="price">${money(p.price)}${p.wasPrice > p.price ? ` <s class="muted">${money(p.wasPrice)}</s>` : ""}</span>
        <button class="primary" data-add="${p.id}" ${p.stock === 0 ? "disabled" : ""}>Add to cart</button>
      </div>
    </div>
  </article>`;
}

async function renderGrid(root) {
  const products = await api(`/products?${new URLSearchParams(filters)}`);
  root.querySelector(".grid").innerHTML = products.map(card).join("") || `<p class="muted">No matches.</p>`;
}

export async function renderShop(root, { onAdd }) {
  root.innerHTML = `
    <section class="hero">
      <div><h1>Good things for very good animals.</h1><p class="muted">Free shipping on orders over $50.</p></div>
      <input class="search" type="search" placeholder="Search treats, toys, beds…" value="${escapeHtml(filters.q)}">
    </section>
    <div class="chips">${SPECIES.map((s) => `<button class="chip" data-species="${s}" aria-pressed="${s === filters.species}">${s || "All pets"}</button>`).join("")}</div>
    <div class="grid"></div>`;

  root.querySelector(".search").addEventListener("input", (e) => {
    filters.q = e.target.value;
    renderGrid(root);
  });
  root.onclick = (e) => {
    const chip = e.target.closest("[data-species]");
    const add = e.target.closest("[data-add]");
    if (chip) {
      filters.species = chip.dataset.species;
      renderShop(root, { onAdd });
    }
    if (add) onAdd(add.dataset.add);
  };
  await renderGrid(root);
}
