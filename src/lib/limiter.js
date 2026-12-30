import { HttpError } from "./errors.js";

/** Counts attempts per key in a fixed window. In memory: a restart forgives everyone. */
export function createLimiter({ max, windowMs, now = Date.now }) {
  const seen = new Map();
  const live = (key) => {
    const entry = seen.get(key);
    return entry && entry.until > now() ? entry : null;
  };
  return {
    check(key) {
      const entry = live(key);
      if (entry && entry.count >= max) {
        const minutes = Math.ceil((entry.until - now()) / 60_000);
        throw new HttpError(429, `Too many tries. Please wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.`);
      }
    },
    add(key) {
      if (seen.size > 10_000) for (const k of seen.keys()) if (!live(k)) seen.delete(k);
      const entry = live(key) ?? { count: 0, until: now() + windowMs };
      entry.count += 1;
      seen.set(key, entry);
    },
    clear: (key) => void seen.delete(key),
  };
}
