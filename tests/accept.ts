import { approve, findBooking } from "@/lib/server/bookings";
import { sendTemplates } from "@/lib/server/mail";
import { openCharge } from "@/lib/server/payments/charges";
import { guestView } from "@/lib/server/public";

/**
 * What the admin's "Terima" does to a request (POST /api/admin/bookings/:code/confirm):
 * claims the nights, opens the DOKU charge, emails `awaiting_payment`.
 * Answers with the guest's view, as the booking API would.
 */
export async function acceptBooking(code: string, now = new Date()) {
  const r = await approve(code, "admin-test", now);
  if (!r.ok) throw new Error(`setup approve ${code}: ${r.error}`);
  await openCharge(code);
  await sendTemplates(code, ["awaiting_payment"]);
  return guestView((await findBooking(code))!);
}

/** Wraps a POST /api/bookings JSON answer: a successful request comes back accepted. */
export async function acceptAnswer<T extends { ok: boolean; booking?: { code: string } }>(body: T): Promise<T> {
  return body.ok && body.booking ? { ...body, booking: await acceptBooking(body.booking.code) } : body;
}
