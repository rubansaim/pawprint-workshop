import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { HttpError } from "./lib/errors.js";
import { createLimiter } from "./lib/limiter.js";
import { ownerRoutes, sessionToken, signInRoutes } from "./routes/admin.js";
import { routes } from "./routes/api.js";
import { isSignedIn } from "./services/auth.js";

const PUBLIC_DIR = fileURLToPath(new URL("../public/", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
const PAGES = { "/": "index.html", "/admin": "admin.html", "/admin/": "admin.html" };
const MAX_BODY = 100_000;

const SECURITY_HEADERS = {
  // Inline style attributes are used for product tints; scripts must come from our own files.
  "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "Body too large");
  }
  if (!size) return {};
  // Another site can't send this type without asking first, which we never allow.
  if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) throw new HttpError(415, "Send JSON");
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new HttpError(400, "Send a JSON object");
  return body;
}

async function serveStatic(res, pathname) {
  const file = normalize(join(PUBLIC_DIR, PAGES[pathname] ?? pathname));
  if (!file.startsWith(PUBLIC_DIR.endsWith(sep) ? PUBLIC_DIR : PUBLIC_DIR + sep)) throw new HttpError(404, "Not found");
  const data = await readFile(file).catch(() => {
    throw new HttpError(404, "Not found");
  });
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-cache" }).end(data);
}

function findRoute(table, method, pathname) {
  for (const [routeMethod, pattern, handler] of table) {
    const match = method === routeMethod && pathname.match(pattern);
    if (match) return { handler, params: match.slice(1) };
  }
  return null;
}

function chooseRoute(store, req, pathname) {
  if (!pathname.startsWith("/api/admin/")) return findRoute(routes, req.method, pathname);
  if (req.method !== "GET" && !["same-origin", "none", undefined].includes(req.headers["sec-fetch-site"])) {
    throw new HttpError(403, "Cross-site request refused");
  }
  const open = findRoute(signInRoutes, req.method, pathname);
  if (open) return open;
  if (!isSignedIn(store, sessionToken(req))) throw new HttpError(401, "Please sign in");
  return findRoute(ownerRoutes, req.method, pathname);
}

/**
 * `trustProxy`: set when a reverse proxy sits in front and adds X-Forwarded-For / X-Forwarded-Proto.
 * Without it those headers are ignored, because anyone could send them.
 * `log` receives one entry per finished API request.
 */
export function createApp(store, { trustProxy = false, log = () => {} } = {}) {
  const limits = {
    signIn: createLimiter({ max: 10, windowMs: 15 * 60_000 }),
    lookup: createLimiter({ max: 20, windowMs: 15 * 60_000 }),
  };

  return createServer(async (req, res) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
    const started = performance.now();
    let ip = req.socket.remoteAddress;
    let problem = "";
    res.on("finish", () => {
      if (!req.url.startsWith("/api/")) return;
      log({ method: req.method, path: req.url.split("?")[0], status: res.statusCode, ms: Math.round(performance.now() - started), ip, problem });
    });
    const json = (status, payload) =>
      res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(payload));
    try {
      const { pathname, searchParams } = parseUrl(req.url);
      if (!pathname.startsWith("/api/")) return await serveStatic(res, pathname);
      const route = chooseRoute(store, req, pathname);
      if (!route) throw new HttpError(404, "Not found");
      if (trustProxy) ip = req.headers["x-forwarded-for"]?.split(",").at(-1).trim() || ip;
      const result = await route.handler({
        store, req, res, limits,
        body: req.method === "GET" ? {} : await readJson(req),
        params: route.params,
        query: Object.fromEntries(searchParams),
        ip,
        secure: trustProxy && req.headers["x-forwarded-proto"] === "https",
      });
      json(200, result);
    } catch (error) {
      problem = error.message;
      if (error.status) return json(error.status, { error: error.message, ...error.extra });
      console.error(error);
      json(500, { error: "Something went wrong on our side. Please try again." });
    }
  });
}

function parseUrl(url) {
  try {
    return new URL(url, "http://localhost");
  } catch {
    throw new HttpError(400, "Bad address");
  }
}
