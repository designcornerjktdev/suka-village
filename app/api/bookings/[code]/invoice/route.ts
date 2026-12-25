import type { Locale } from "@/content/i18n";
import { verifyAccess } from "@/lib/server/access";
import { findBooking, readSettings } from "@/lib/server/bookings";
import { db } from "@/lib/server/db";
import { notFound, tokenOf } from "@/lib/server/http";
import { buildInvoicePdf, invoiceFilename } from "@/lib/server/invoice";

/**
 * GET /api/bookings/:code/invoice?t=token: the paid invoice, the same PDF the
 * "confirmed" email carries, for a guest who lost the email. Same token as
 * the order page; nothing for a booking that is not paid (an unpaid invoice
 * marked LUNAS would be wrong), and a 404 either way, so it says nothing
 * about which codes exist.
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.trim().toUpperCase();
  if (!(await verifyAccess(code, tokenOf(req)))) return notFound();
  const booking = await findBooking(code);
  if (!booking || booking.payment.status !== "paid") return notFound();
  const [settings, rooms] = await Promise.all([readSettings(), db.room.findMany({ select: { unit: true, name: true } })]);
  const names = new Map(rooms.map((r) => [r.unit, r.name]));
  const pdf = await buildInvoicePdf(booking, booking.locale as Locale, (id) => names.get(id) ?? id, settings.contact.whatsapp);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${invoiceFilename(code)}"`,
      /* Personal data: never kept by a shared cache. */
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
