import { withAdmin } from "@/lib/server/admin-route";
import { answerTransition } from "@/lib/server/admin-bookings";
import { approve, confirm, findBooking } from "@/lib/server/bookings";
import { db } from "@/lib/server/db";
import { requestOrigin } from "@/lib/server/http";
import { openCharge } from "@/lib/server/payments/charges";

/**
 * POST /api/admin/bookings/:code/confirm: "Terima".
 *
 * A request (`requested`): claims its nights and emails `awaiting_payment`; the
 * guest picks how to pay on the order page, and the payment confirms it. A
 * request from before 25 Dec 2026 already carries a method, so its DOKU charge
 * opens here; if DOKU refuses, the booking stays accepted and the guest picks
 * another method. A booking paid under the old flow (`paid`) is confirmed directly.
 */
export const POST = withAdmin<{ code: string }>(async (req, admin, { code }) => {
  const c = code.trim().toUpperCase();
  const current = await findBooking(c);
  if (current?.status !== "requested") return answerTransition(c, await confirm(c, admin.adminId));

  const r = await approve(c, admin.adminId);
  if (!r.ok) return answerTransition(c, r);
  try {
    if (r.booking.payment.method) await openCharge(c, { origin: requestOrigin(req) });
  } catch (e) {
    console.error(`[payments] opening the charge for ${c} failed:`, e);
    await db.bookingEvent.create({ data: { bookingCode: c, by: "system", event: "Tagihan DOKU gagal dibuat; tamu dapat memilih cara bayar lain di halaman pesanan" } });
  }
  return answerTransition(c, { ...r, templates: ["awaiting_payment"], booking: (await findBooking(c)) ?? r.booking });
});
