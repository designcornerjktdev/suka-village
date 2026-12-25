import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATES, TEMPLATE_CHOICES, withTemplateDefaults } from "@/lib/booking/notifications";
import type { Template, TemplateId } from "@/lib/booking/types";

/* The wording stored by a seed made before 25 Dec 2026. */
const OLD_REJECTED_ID =
  "Halo {nama},\n\nMohon maaf, pesanan {kode} untuk {checkin} sampai {checkout} tidak dapat kami konfirmasi.\n\nAlasan: {alasan}\n\nPembayaran Anda sebesar {total} akan kami kembalikan sepenuhnya. Tim kami akan menghubungi Anda untuk prosesnya.\n\nSekali lagi mohon maaf,\nSuka Village";
const OLD_REJECTED_EN =
  "Hello {nama},\n\nWe are sorry: we could not confirm booking {kode} for {checkin} to {checkout}.\n\nReason: {alasan}\n\nYour payment of {total} will be refunded in full. Our team will be in touch about the refund.\n\nWith our apologies,\nSuka Village";

const stored = (rejected: Template) => {
  const t = structuredClone(DEFAULT_TEMPLATES) as Partial<Record<TemplateId, Template>>;
  delete t.requested;
  return { templates: { ...t, rejected } as Record<TemplateId, Template> };
};

describe("withTemplateDefaults", () => {
  it("an unedited old rejection (promising a refund) takes the new wording; the new `requested` template is added", () => {
    const s = withTemplateDefaults(stored({ subject: DEFAULT_TEMPLATES.rejected.subject, email: { id: OLD_REJECTED_ID, en: OLD_REJECTED_EN } }));
    expect(s.templates.rejected).toEqual(DEFAULT_TEMPLATES.rejected);
    expect(s.templates.rejected.email.id).not.toContain("kembalikan");
    expect(s.templates.requested).toEqual(DEFAULT_TEMPLATES.requested);
  });

  it("a template the owner edited is kept as it is", () => {
    const edited = { subject: DEFAULT_TEMPLATES.rejected.subject, email: { id: OLD_REJECTED_ID + "\n\nSalam, Pak Owner", en: OLD_REJECTED_EN } };
    expect(withTemplateDefaults(stored(edited)).templates.rejected).toEqual(edited);
  });

  it("the old 'confirmed' wording is upgraded to payment received + invoice", () => {
    const t = structuredClone(DEFAULT_TEMPLATES);
    t.confirmed = {
      subject: { id: "Pesanan {kode} terkonfirmasi", en: "Booking {kode} confirmed" },
      email: {
        id: "Halo {nama},\n\nPesanan {kode} sudah dikonfirmasi. Kamar Anda siap, dan kami menantikan kedatangan Anda.\n\nSampai jumpa di Suka Village.",
        en: "Hello {nama},\n\nBooking {kode} is confirmed. Your room is ready, and we look forward to welcoming you.\n\nSee you at Suka Village.",
      },
    };
    const s = withTemplateDefaults({ templates: t });
    expect(s.templates.confirmed.subject.id).toBe("Pembayaran diterima, pesanan {kode} terkonfirmasi");
    expect(s.templates.confirmed.email.id).toContain("Invoice lunas terlampir");
  });

  it("the admin's lists leave out the old-flow template", () => {
    expect(TEMPLATE_CHOICES).not.toContain("payment_received");
    expect(TEMPLATE_CHOICES).toContain("confirmed");
  });
});
