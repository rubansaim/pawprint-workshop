import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { HttpError } from "../lib/errors.js";
import { newToken } from "../lib/store.js";

const scrypt = promisify(scryptCallback);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const SESSION_DAYS = 7;
export const SESSION_SECONDS = SESSION_DAYS * 86_400;
export const MIN_PASSWORD = 10;

const digest = (token) => createHash("sha256").update(token).digest("hex");

async function hashPassword(password, salt = randomBytes(16)) {
  const key = await scrypt(password.normalize("NFKC"), salt, 32, COST);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export const hasOwner = (store) => Boolean(store.get("SELECT 1 FROM owner"));

/** Only called from scripts/set-password.js: there is no way to set a password over HTTP. Signs out every browser. */
export async function setPassword(store, password) {
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    throw new HttpError(400, `Use at least ${MIN_PASSWORD} characters`);
  }
  const hash = await hashPassword(password);
  store.tx(() => {
    store.run("INSERT INTO owner VALUES (1, ?) ON CONFLICT DO UPDATE SET password_hash = excluded.password_hash", hash);
    store.run("DELETE FROM sessions");
    store.record({ actor: "owner", action: "owner.password_set" });
  });
}

/** Returns a session token. Only its hash is stored, so a copy of the database can't be used to sign in. */
export async function signIn(store, password) {
  const owner = store.get("SELECT password_hash FROM owner");
  if (!owner) throw new HttpError(409, "No owner password has been set yet", { needsSetup: true });
  if (typeof password !== "string" || password.length > 1000) throw new HttpError(401, "That password isn't right");
  const [salt] = owner.password_hash.split(":");
  const given = await hashPassword(password, Buffer.from(salt, "hex"));
  if (!timingSafeEqual(Buffer.from(given), Buffer.from(owner.password_hash))) throw new HttpError(401, "That password isn't right");

  const token = newToken();
  store.tx(() => {
    // The password may have been changed while we were hashing.
    if (store.get("SELECT password_hash FROM owner").password_hash !== owner.password_hash) {
      throw new HttpError(401, "That password isn't right");
    }
    const expires = new Date(Date.parse(store.now()) + SESSION_SECONDS * 1000).toISOString();
    store.run("INSERT INTO sessions VALUES (?, ?)", digest(token), expires);
    store.record({ actor: "owner", action: "owner.signed_in" });
  });
  return token;
}

export const isSignedIn = (store, token) =>
  Boolean(token && store.get("SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?", digest(token), store.now()));

export const signOut = (store, token) => void (token && store.run("DELETE FROM sessions WHERE token_hash = ?", digest(token)));
