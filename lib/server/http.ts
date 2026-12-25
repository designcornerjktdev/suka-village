import type { z } from "zod";

/** JSON response. */
export const json = (data: unknown, status = 200) => Response.json(data, { status });

export const tooMany = () => json({ ok: false, error: "rate_limited" }, 429);

/** One body for every "no such thing / not yours", so a guess learns nothing. */
export const notFound = () => json({ ok: false, error: "not_found" }, 404);

/**
 * The visitor's address, for rate limits. The LAST X-Forwarded-For entry is
 * the one the host's proxy appended; earlier entries are whatever the visitor
 * sent, so trusting the first would let anyone dodge a limit by writing their
 * own header. More than one proxy: set TRUST_PROXY_HOPS (docs/DEPLOY.md).
 */
export function clientIp(req: Request): string {
  /* TRUST_PROXY_HOPS: how many proxies of ours stand in front of the app
     (default 1, the nginx of docs/DEPLOY.md). Each appends one address, so the
     guest's is that many from the end; anything before it the guest can write
     themselves. This only holds if the app cannot be reached except through
     them: bind it to 127.0.0.1 (docs/DEPLOY.md). */
  const raw = Number(process.env.TRUST_PROXY_HOPS ?? 1);
  const trusted = Number.isInteger(raw) && raw >= 1 ? raw : 1;
  const hops = (req.headers.get("x-forwarded-for") ?? "").split(",").map((h) => h.trim()).filter(Boolean);
  return hops.at(-trusted) || req.headers.get("x-real-ip")?.trim() || "local";
}

/** Parses a JSON body with a zod schema; null when it does not fit. */
export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T> | null> {
  try {
    const r = schema.safeParse(await req.json());
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** The ?t= access token. */
export const tokenOf = (req: Request) => new URL(req.url).searchParams.get("t");

/**
 * The site's address as the guest reached it, for URLs handed to DOKU (the
 * page it sends the guest back to). SITE_URL wins once set; until then (it
 * stays empty while the site is noindex, docs/DEPLOY.md §10) the host the request came
 * in on, as the hosting proxy forwards it.
 */
export function requestOrigin(req: Request): string {
  const configured = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}
