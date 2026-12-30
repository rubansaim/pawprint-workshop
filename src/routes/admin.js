import { hasOwner, isSignedIn, SESSION_SECONDS, signIn, signOut } from "../services/auth.js";
import { correctStock, listStock, restock, stockHistory } from "../services/inventory.js";
import { cancelOrder, getOrder, listOrders, moveOrder, setPayment, setTracking, todaysWork } from "../services/orders.js";

const COOKIE = "pawprint_owner";

export function sessionToken(req) {
  const pair = (req.headers.cookie ?? "").split(";").map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1);
}

const setCookie = (res, value, maxAge, secure) =>
  res.setHeader("set-cookie", `${COOKIE}=${value}; Path=/api/admin; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`);

/** The only owner routes that work signed out. */
export const signInRoutes = [
  ["GET", /^\/api\/admin\/session$/, ({ store, req }) => ({ signedIn: isSignedIn(store, sessionToken(req)), needsSetup: !hasOwner(store) })],
  ["POST", /^\/api\/admin\/session$/, async ({ store, body, res, limits, ip, secure }) => {
    limits.signIn.check(ip);
    limits.signIn.add(ip); // counted before the slow hash, so parallel guesses can't slip through
    const token = await signIn(store, body.password);
    limits.signIn.clear(ip);
    setCookie(res, token, SESSION_SECONDS, secure);
    return { signedIn: true };
  }],
];

/** app.js refuses all of these without a valid session. */
export const ownerRoutes = [
  ["DELETE", /^\/api\/admin\/session$/, ({ store, req, res, secure }) => {
    signOut(store, sessionToken(req));
    setCookie(res, "", 0, secure);
    return { signedIn: false };
  }],
  ["GET", /^\/api\/admin\/today$/, ({ store, query }) => todaysWork(store, query)],
  ["GET", /^\/api\/admin\/orders$/, ({ store, query }) => listOrders(store, query)],
  ["GET", /^\/api\/admin\/orders\/([\w-]+)$/, ({ store, params }) => getOrder(store, params[0])],
  ["POST", /^\/api\/admin\/orders\/([\w-]+)\/status$/, ({ store, params, body }) => moveOrder(store, params[0], body)],
  ["POST", /^\/api\/admin\/orders\/([\w-]+)\/cancel$/, ({ store, params, body }) => cancelOrder(store, params[0], body)],
  ["POST", /^\/api\/admin\/orders\/([\w-]+)\/payment$/, ({ store, params, body }) => setPayment(store, params[0], body)],
  ["POST", /^\/api\/admin\/orders\/([\w-]+)\/tracking$/, ({ store, params, body }) => setTracking(store, params[0], body)],
  ["GET", /^\/api\/admin\/stock$/, ({ store }) => listStock(store)],
  ["GET", /^\/api\/admin\/stock\/([\w-]+)\/history$/, ({ store, params }) => stockHistory(store, params[0])],
  ["POST", /^\/api\/admin\/stock\/([\w-]+)\/restock$/, ({ store, params, body }) => restock(store, params[0], body)],
  ["POST", /^\/api\/admin\/stock\/([\w-]+)\/correct$/, ({ store, params, body }) => correctStock(store, params[0], body)],
];
