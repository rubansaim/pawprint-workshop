/** Throws an Error carrying `status` and whatever extra fields the server sent (`fields`, `shortages`, `stale`...). */
export async function api(path, { method = "GET", body } = {}) {
  let res, data;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    data = await res.json();
  } catch {
    throw new Error("We couldn't reach the shop. Check your connection and try again.");
  }
  if (!res.ok) throw Object.assign(new Error(data.error), data, { status: res.status });
  return data;
}

export const money = (cents) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

export const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const dateTime = (iso) =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Address lines, already escaped. */
export const addressHtml = (a) =>
  [a.name, a.line1, a.line2, [a.city, a.region, a.postcode].filter(Boolean).join(", "), a.country].filter(Boolean).map(escapeHtml).join("<br>");
