import { describe, expect, it } from "vitest";
import { waHref, waLabel, waNumber, whatsapp } from "@/content/site";
import { bookingEmail } from "@/lib/booking/email";
import { FALLBACK_SETTINGS } from "@/lib/booking/client";
import { siteGraph } from "@/lib/seo";
import type { Booking } from "@/lib/booking/types";

describe("WhatsApp number from the settings", () => {
  it.each(["+62 812-3456-7890", "0812 3456 7890", "81234567890", "6281234567890", "+62 0812 3456 7890", "0062 812 3456 7890"])("reads %s", (typed) => {
    expect(waNumber(typed)).toBe("6281234567890");
    expect(waLabel(typed)).toBe("+62 812-3456-7890");
  });

  it("keeps a foreign number, and falls back when there is none", () => {
    expect(waNumber("+65 9123 4567")).toBe("6591234567");
    expect(waLabel("+65 9123 4567")).toBe("+6591234567");
    for (const bad of ["", "  ", "belum ada", "123", undefined]) expect(waNumber(bad)).toBe(whatsapp.number);
  });

  it("is used in links, emails and the structured data", () => {
    expect(waHref("Halo & hai", "0812 3456 7890")).toBe("https://wa.me/6281234567890?text=Halo%20%26%20hai");
    const booking = {
      code: "SV-ABC123", locale: "id", checkIn: "2027-03-10", checkOut: "2027-03-12", nights: 2, units: ["singleCabin"], guests: 2,
      guest: { name: "Ana", email: "ana@example.com", phone: "+6281200000000" }, status: "confirmed", createdAt: "2027-03-01T00:00:00Z",
      quote: { lines: [], subtotal: 1_700_000, total: 1_700_000 },
      payment: { method: "qris", status: "paid", amount: 1_700_000, reference: "", expiresAt: "2027-03-01T01:00:00Z" },
    } as unknown as Booking;
    const settings = { ...FALLBACK_SETTINGS, contact: { whatsapp: "0812 3456 7890", senderEmail: "" } };
    const { html } = bookingEmail({ booking, template: "confirmed", settings, locale: "id", origin: "https://sukavillage.com" });
    expect(html).toContain("https://wa.me/6281234567890");
    expect(html).toContain("+62 812-3456-7890");
    expect(html).not.toContain(whatsapp.number);
    expect(JSON.stringify(siteGraph("id", "0812 3456 7890"))).toContain('"telephone":"+6281234567890"');
  });
});
