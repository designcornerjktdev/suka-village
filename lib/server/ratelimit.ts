import { db } from "./db";

/**
 * Fixed windows (one minute unless `windowMs` says otherwise) counted in the
 * database (no Redis on shared hosting). Returns false once `key` has had
 * `limit` hits this window. Old windows are swept now and then.
 */
export async function rateLimit(key: string, limit: number, now = new Date(), windowMs = 60_000): Promise<boolean> {
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const row = await db.rateHit.upsert({
    where: { key_windowStart: { key, windowStart } },
    create: { key, windowStart, count: 1 },
    update: { count: { increment: 1 } },
  });
  if (Math.random() < 0.01) await db.rateHit.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - 2 * 3600_000) } } });
  return row.count <= limit;
}

/** Per-minute limits (docs/BACKEND.md §2: rate-limit what can be guessed or abused). */
export const LIMITS = { promoCheck: 10, createBooking: 5, lookup: 5, login: 5, loginAccount: 10 } as const;

/** Website bookings per guest email per hour: a request costs nothing to send, so it is capped per person too. */
export const BOOKINGS_PER_EMAIL_HOUR = 3;
export const HOUR = 3600_000;
