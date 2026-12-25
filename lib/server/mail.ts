import nodemailer, { type Transporter } from "nodemailer";
import type { Locale } from "@/content/i18n";
import type { TemplateId } from "@/lib/booking/types";
import { adminAlertEmail, bookingEmail } from "@/lib/booking/email";
import { fmtDate, formatPhone, idr } from "@/lib/booking/format";
import { issueAccessToken } from "./access";
import { findBooking, readSettings } from "./bookings";
import { buildInvoicePdf, invoiceFilename } from "./invoice";
import { db } from "./db";

/**
 * Automatic emails (docs/BACKEND.md §4). Rendered by lib/booking/email.ts exactly
 * as the admin previews them, in the booking's language, with a fresh access
 * token in the links. Every attempt is logged in Notification as sent or
 * failed; a failure never throws, so an email problem never undoes a booking.
 *
 * Call AFTER the transaction that changed the booking has committed.
 */

let shared: Transporter | null = null;

/** SMTP_URL, e.g. smtps://user:pass@smtp.resend.com:465 (Resend) or Hostinger mail. */
function defaultTransport(): Transporter {
  if (!shared) {
    const url = process.env.SMTP_URL;
    /* Without SMTP configured (local dev), messages are rendered and logged, not delivered. */
    shared = url ? nodemailer.createTransport(url) : nodemailer.createTransport({ jsonTransport: true });
  }
  return shared;
}

/** The site address for links and the logo. */
export const siteOrigin = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** A transition's emails: its own, plus `rejected` to every request it turned down. */
export async function sendTransitionMail(code: string, r: { templates: TemplateId[]; alsoRejected?: string[] }): Promise<void> {
  await sendTemplates(code, r.templates);
  for (const other of r.alsoRejected ?? []) await sendTemplates(other, ["rejected"]);
}

export async function sendTemplates(code: string, templates: TemplateId[], deps: { transport?: Transporter } = {}): Promise<void> {
  if (!templates.length) return;
  /* No SMTP configured (local dev) and no transport given (tests): the email is
     not delivered, and the log says so instead of "sent". */
  const unsent = !deps.transport && !process.env.SMTP_URL;
  const transport = deps.transport ?? defaultTransport();
  for (const template of templates) {
    const booking = await findBooking(code);
    if (!booking?.guest.email) return;
    const to = booking.guest.email;
    let status: "sent" | "failed" | "unsent" = "failed";
    try {
      const [settings, rooms, token] = await Promise.all([readSettings(), db.room.findMany({ select: { unit: true, name: true } }), issueAccessToken(code)]);
      const names = new Map(rooms.map((r) => [r.unit, r.name]));
      const mail = bookingEmail({
        booking,
        template,
        settings,
        locale: booking.locale as Locale,
        origin: siteOrigin(),
        roomName: (id) => names.get(id) ?? id,
        token,
      });
      const from = settings.contact.senderEmail ? `Suka Village <${settings.contact.senderEmail}>` : process.env.MAIL_FROM;
      /* A confirmed stay comes with its paid invoice as a PDF. */
      const attachments =
        template === "confirmed"
          ? [{ filename: invoiceFilename(code), content: Buffer.from(await buildInvoicePdf(booking, booking.locale as Locale, (id) => names.get(id) ?? id, settings.contact.whatsapp)), contentType: "application/pdf" }]
          : undefined;
      await transport.sendMail({ from, to, subject: mail.subject, html: mail.html, text: mail.text, attachments });
      status = unsent ? "unsent" : "sent";
    } catch (e) {
      console.error(`[mail] ${template} to booking ${code} failed:`, e);
    }
    await db.notification.create({ data: { bookingCode: code, template, to, status } });
  }
}

/* --- Alerts to the admins ----------------------------------------------------
   For things someone at the property must act on that the admin screens do
   not show by themselves (a refund owed on money that arrived late). Plain
   text, to every admin account. */

let alertTransport: Transporter | null = null;

/** Tests: where admin alerts go (null for the normal transport). */
export function setAdminAlertTransport(t: Transporter | null) {
  alertTransport = t;
}

/** Emails every admin. Returns how many were reached; never throws. */
export async function sendAdminAlert(subject: string, text: string, html?: string): Promise<number> {
  const transport = alertTransport ?? defaultTransport();
  const admins = await db.admin.findMany({ select: { email: true } });
  const settings = await readSettings().catch(() => null);
  const from = settings?.contact.senderEmail ? `Suka Village <${settings.contact.senderEmail}>` : process.env.MAIL_FROM;
  let reached = 0;
  for (const { email } of admins) {
    try {
      await transport.sendMail({ from, to: email, subject, text, html });
      reached++;
    } catch (e) {
      console.error(`[mail] admin alert to ${email} failed:`, e);
    }
  }
  return reached;
}

/** A guest has sent a booking and it waits for an admin to accept or reject it.
    Called once per booking, when it is made. Never throws. */
export async function alertNeedsConfirmation(code: string): Promise<void> {
  try {
    const b = await findBooking(code);
    if (!b) return;
    const rooms = await db.room.findMany({ select: { unit: true, name: true } });
    const names = new Map(rooms.map((r) => [r.unit, r.name]));
    const kamar = b.units.map((u) => names.get(u) ?? u).join(", ");
    const tanggal = `${fmtDate(b.checkIn, "id", "day")} sampai ${fmtDate(b.checkOut, "id", "day")}`;
    const mail = adminAlertEmail({
      origin: siteOrigin(),
      status: "Perlu dikonfirmasi",
      subject: `Perlu dikonfirmasi: ${code} · ${kamar} · ${tanggal}`,
      message: `Tamu mengajukan pesanan ${code}. Kamar belum dikunci: mohon periksa, lalu terima atau tolak dalam 24 jam. Setelah diterima, tamu baru membayar.`,
      rows: [
        ["Kode pesanan", code],
        ["Kamar", kamar],
        ["Check-in", fmtDate(b.checkIn, "id", "long")],
        ["Check-out", fmtDate(b.checkOut, "id", "long")],
        ["Tamu", `${b.guest.name}, ${b.guests} orang`],
        ["Email", b.guest.email || "-"],
        ["Telepon", formatPhone(b.guest.phone)],
        ["Total tagihan", idr(b.payment.amount)],
      ],
      action: { href: `${siteOrigin()}/admin/bookings/${code}`, label: "Buka pesanan" },
    });
    const reached = await sendAdminAlert(mail.subject, mail.text, mail.html);
    if (reached) await db.bookingEvent.create({ data: { bookingCode: code, by: "system", event: "Admin diberi tahu lewat email: perlu dikonfirmasi", at: new Date() } });
  } catch (e) {
    console.error(`[mail] needs-confirmation alert for ${code} failed:`, e);
  }
}
