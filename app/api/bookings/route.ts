import type { PaymentMethodId } from "@/lib/booking/types";
import { createBooking, findBooking, readSettings } from "@/lib/server/bookings";
import { issueAccessToken } from "@/lib/server/access";
import { clientIp, json, parseBody, tooMany } from "@/lib/server/http";
import { alertNeedsConfirmation, sendTemplates } from "@/lib/server/mail";
import { supportsMethod } from "@/lib/server/payments/charges";
import { guestView } from "@/lib/server/public";
import { BOOKINGS_PER_EMAIL_HOUR, HOUR, LIMITS, rateLimit } from "@/lib/server/ratelimit";
import { createBookingBody } from "@/lib/server/schemas";

/**
 * POST /api/bookings: the guest sends the booking (createBooking).
 * Always a website booking: source and paid sent by the browser are ignored.
 *
 * It becomes a request (`requested`): no nights held, nothing to pay yet. The
 * guest gets the `requested` email and the admins an alert; the charge at DOKU
 * is opened only when an admin accepts (POST /api/admin/bookings/:code/confirm).
 * The payment method is still chosen now, so it can be checked up front.
 */
export async function POST(req: Request) {
  if (!(await rateLimit(`book:${clientIp(req)}`, LIMITS.createBooking))) return tooMany();
  const body = await parseBody(req, createBookingBody);
  if (!body) return json({ ok: false, error: "invalid" }, 400);
  /* Per guest email as well as per address: each request emails that address. */
  const email = body.guest.email.trim().toLowerCase();
  if (email && !(await rateLimit(`book-email:${email}`, BOOKINGS_PER_EMAIL_HOUR, new Date(), HOUR))) return json({ ok: false, error: "too_many" }, 429);

  const method = body.method as PaymentMethodId;
  const settings = await readSettings();
  if (method === "manual" || !settings.methods[method] || !supportsMethod(method)) return json({ ok: false, error: "payment" });

  const result = await createBooking({ ...body, source: "website", paid: false });
  if (!result.ok) return json(result, result.error === "invalid" ? 400 : 200);
  const code = result.booking.code;

  await sendTemplates(code, ["requested"]);
  /* One alert per guest email per 10 minutes, so a burst cannot flood the admins' inbox. */
  if (await rateLimit(`alert:${email || code}`, 1, new Date(), 10 * 60_000)) await alertNeedsConfirmation(code);
  const token = await issueAccessToken(code);
  return json({ ok: true, booking: guestView((await findBooking(code)) ?? result.booking), token });
}
