import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { place, waLabel } from "@/content/site";
import type { Locale } from "@/content/i18n";
import type { Booking } from "@/lib/booking/types";
import { fmtDate, fmtDateTime, formatPhone, idr } from "@/lib/booking/format";
import { methodInfo } from "@/lib/booking/payments";

/**
 * The invoice attached to the "confirmed" email: one A4 page, marked paid.
 * Issuer is what the site already knows (name, address, WhatsApp); no legal
 * entity, tax id or tax rate, since the owner has given none (docs/DESIGN.md: never
 * invent figures). The total says "including tax", as everywhere else.
 *
 * Fonts are PDF's built-in Helvetica (the site's heading face), so nothing is
 * embedded and no file is read. It only knows Latin-1, hence `safe`.
 */

const T = {
  id: {
    title: "INVOICE",
    no: "No. invoice",
    issued: "Tanggal",
    booking: "Kode pesanan",
    paid: "LUNAS",
    billTo: "Ditagihkan kepada",
    stay: "Menginap",
    checkIn: "Check-in",
    checkOut: "Check-out",
    guests: "Tamu",
    nights: (n: number) => `${n} malam`,
    room: "Kamar",
    qty: "Malam",
    amount: "Jumlah",
    subtotal: "Subtotal",
    promo: (c: string) => `Promo ${c}`,
    total: "Total",
    tax: "Termasuk pajak",
    payment: "Pembayaran",
    method: "Metode",
    paidAt: "Dibayar",
    note: "Dokumen ini dibuat otomatis dan sah tanpa tanda tangan.",
  },
  en: {
    title: "INVOICE",
    no: "Invoice no.",
    issued: "Date",
    booking: "Booking code",
    paid: "PAID",
    billTo: "Billed to",
    stay: "Stay",
    checkIn: "Check-in",
    checkOut: "Check-out",
    guests: "Guests",
    nights: (n: number) => `${n} night${n === 1 ? "" : "s"}`,
    room: "Room",
    qty: "Nights",
    amount: "Amount",
    subtotal: "Subtotal",
    promo: (c: string) => `Promo ${c}`,
    total: "Total",
    tax: "Including tax",
    payment: "Payment",
    method: "Method",
    paidAt: "Paid",
    note: "This document is generated automatically and is valid without a signature.",
  },
} as const;

const INK = rgb(0x1f / 255, 0x2a / 255, 0x24 / 255);
const SOFT = rgb(0x5a / 255, 0x63 / 255, 0x59 / 255);
const FOREST = rgb(0x1f / 255, 0x5c / 255, 0x44 / 255);
const RULE = rgb(0xe6 / 255, 0xe1 / 255, 0xd6 / 255);
const CREAM = rgb(0xf3 / 255, 0xee / 255, 0xe4 / 255);

/** Standard PDF fonts only encode Latin-1 (WinAnsi): map what we use, drop the rest. */
const safe = (s: string) =>
  s
    .replace(/[−–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[  ]/g, " ")
    .replace(/[^ -~ -ÿ]/g, "?");

export const invoiceNumber = (code: string) => `INV-${code}`;
export const invoiceFilename = (code: string) => `Invoice-${code}.pdf`;

export async function buildInvoicePdf(b: Booking, locale: Locale, roomName: (id: string) => string, phone: string): Promise<Uint8Array> {
  const t = T[locale];
  const doc = await PDFDocument.create();
  doc.setTitle(`${t.title} ${invoiceNumber(b.code)}`);
  doc.setAuthor("Suka Village");
  const page = doc.addPage([595.28, 841.89]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const L = 56;
  const R = 595.28 - 56;
  let y = 841.89 - 64;

  const text = (s: string, x: number, at: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const size = o.size ?? 10;
    const font = o.font ?? regular;
    const v = safe(s);
    const w = font.widthOfTextAtSize(v, size);
    page.drawText(v, { x: o.right ? x - w : x, y: at, size, font, color: o.color ?? INK });
  };
  const rule = (at: number) => page.drawLine({ start: { x: L, y: at }, end: { x: R, y: at }, thickness: 0.75, color: RULE });
  /** Wraps `s` to `width`, returns the lines. */
  const wrap = (s: string, width: number, size: number, font: PDFFont = regular) => {
    const out: string[] = [];
    let line = "";
    for (const word of safe(s).split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
    return out;
  };

  /* Issuer, left; title and numbers, right. */
  text("Suka Village", L, y, { size: 20, font: bold });
  text(t.title, R, y, { size: 20, font: bold, color: FOREST, right: true });
  y -= 18;
  const addr = wrap(place.address, 250, 9);
  const meta: [string, string][] = [
    [t.no, invoiceNumber(b.code)],
    [t.issued, fmtDate((b.payment.paidAt ?? b.createdAt).slice(0, 10), locale, "long")],
    [t.booking, b.code],
  ];
  let ly = y;
  for (const l of addr) {
    text(l, L, ly, { size: 9, color: SOFT });
    ly -= 12;
  }
  text(`WhatsApp ${waLabel(phone)}`, L, ly, { size: 9, color: SOFT });
  ly -= 12;
  let ry = y;
  for (const [k, v] of meta) {
    text(k, R - 120, ry, { size: 9, color: SOFT, right: true });
    text(v, R, ry, { size: 9, font: bold, right: true });
    ry -= 13;
  }
  y = Math.min(ly, ry) - 8;

  /* Paid mark. */
  const stampW = bold.widthOfTextAtSize(t.paid, 11) + 20;
  page.drawRectangle({ x: R - stampW, y: y - 6, width: stampW, height: 22, borderColor: FOREST, borderWidth: 1.25 });
  text(t.paid, R - stampW / 2 + bold.widthOfTextAtSize(t.paid, 11) / 2, y + 1, { size: 11, font: bold, color: FOREST, right: true });
  y -= 30;
  rule(y);
  y -= 22;

  /* Guest and stay, two columns. */
  const col2 = L + 260;
  text(t.billTo.toUpperCase(), L, y, { size: 8, font: bold, color: SOFT });
  text(t.stay.toUpperCase(), col2, y, { size: 8, font: bold, color: SOFT });
  y -= 15;
  const guestLines = [b.guest.name, b.guest.email, b.guest.phone ? formatPhone(b.guest.phone) : ""].filter(Boolean);
  const stayLines: [string, string][] = [
    [t.checkIn, fmtDate(b.checkIn, locale, "long")],
    [t.checkOut, fmtDate(b.checkOut, locale, "long")],
    [t.guests, String(b.guests)],
  ];
  let gy = y;
  guestLines.forEach((l, i) => {
    text(l, L, gy, { size: 10, font: i === 0 ? bold : regular, color: i === 0 ? INK : SOFT });
    gy -= 14;
  });
  let sy = y;
  for (const [k, v] of stayLines) {
    text(k, col2, sy, { size: 10, color: SOFT });
    text(v, col2 + 70, sy, { size: 10 });
    sy -= 14;
  }
  y = Math.min(gy, sy) - 16;

  /* Rooms. */
  const qtyX = R - 140;
  page.drawRectangle({ x: L, y: y - 7, width: R - L, height: 22, color: CREAM });
  text(t.room, L + 10, y, { size: 9, font: bold });
  text(t.qty, qtyX, y, { size: 9, font: bold, right: true });
  text(t.amount, R - 10, y, { size: 9, font: bold, right: true });
  y -= 26;
  for (const line of b.quote.lines) {
    text(roomName(line.unit), L + 10, y, { size: 10 });
    text(String(line.nights.length), qtyX, y, { size: 10, right: true });
    text(idr(line.subtotal), R - 10, y, { size: 10, right: true });
    y -= 20;
  }
  rule(y + 8);
  y -= 8;

  const sumRow = (label: string, value: string, o: { strong?: boolean; color?: ReturnType<typeof rgb> } = {}) => {
    text(label, qtyX, y, { size: o.strong ? 12 : 10, font: o.strong ? bold : regular, color: o.color ?? (o.strong ? INK : SOFT), right: true });
    text(value, R - 10, y, { size: o.strong ? 12 : 10, font: o.strong ? bold : regular, color: o.color ?? INK, right: true });
    y -= o.strong ? 20 : 16;
  };
  if (b.quote.discount) {
    sumRow(t.subtotal, idr(b.quote.subtotal ?? b.quote.total + b.quote.discount));
    sumRow(t.promo(b.quote.promo?.code ?? ""), `-${idr(b.quote.discount)}`, { color: FOREST });
  }
  sumRow(`${t.total} (${t.nights(b.quote.nights)})`, idr(b.quote.total), { strong: true });
  text(t.tax, R - 10, y + 6, { size: 8, color: SOFT, right: true });
  y -= 24;

  /* Payment. */
  text(t.payment.toUpperCase(), L, y, { size: 8, font: bold, color: SOFT });
  y -= 15;
  text(t.method, L, y, { size: 10, color: SOFT });
  text(b.payment.method ? methodInfo(b.payment.method).label : "-", L + 70, y, { size: 10 });
  y -= 14;
  if (b.payment.paidAt) {
    text(t.paidAt, L, y, { size: 10, color: SOFT });
    text(fmtDateTime(b.payment.paidAt, locale), L + 70, y, { size: 10 });
  }

  footer(page, regular, t.note, L);
  return doc.save();
}

function footer(page: PDFPage, font: PDFFont, note: string, L: number) {
  page.drawText(safe(note), { x: L, y: 48, size: 8, font, color: SOFT });
}
