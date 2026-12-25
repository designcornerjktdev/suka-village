import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/server/db";
import { seedDatabase } from "@/lib/server/seed-db";
import {
  approve,
  cancel,
  expireLapsed,
  checkIn,
  checkOut,
  confirm,
  createBooking,
  markPaidByGateway,
  markPaidManually,
  reject,
  saveInternalNote,
  softDelete,
  updateGuest,
} from "@/lib/server/bookings";
import type { CreateInput } from "@/lib/booking/types";
import { runTx } from "@/lib/server/tx";
import { resetDb } from "../setup";

const NOW = new Date("2027-03-01T03:00:00Z");
const ADMIN = "admin-1";

const input = (over: Partial<CreateInput> = {}): CreateInput => ({
  checkIn: "2027-03-10",
  checkOut: "2027-03-12",
  units: ["mainVilla"],
  guests: 4,
  guest: { name: "Ana Wijaya", email: "ana@example.com", phone: "081234567890" },
  method: "va_bca",
  locale: "id",
  ...over,
});

/* A different guest each time: one guest may only have two requests waiting. */
let guestNo = 0;
async function requested(over: Partial<CreateInput> = {}) {
  guestNo++;
  const guest = { name: `Tamu ${guestNo}`, email: `tamu${guestNo}@example.com`, phone: `0812000${String(guestNo).padStart(5, "0")}` };
  const r = await createBooking(input({ guest, ...over }), { now: NOW });
  if (!r.ok) throw new Error(`setup: ${r.error}`);
  return r.booking.code;
}
/** Accepted by the admin: nights held, waiting for the payment. */
async function pending(over: Partial<CreateInput> = {}) {
  const code = await requested(over);
  const r = await approve(code, ADMIN, NOW);
  if (!r.ok) throw new Error(`setup approve: ${r.error}`);
  return code;
}
/** Old flow: paid before the admin looked (bookings made before the change). */
async function paid() {
  const code = await pending();
  await db.booking.update({ where: { code }, data: { status: "paid" } });
  await db.payment.update({ where: { bookingCode: code }, data: { status: "paid", paidAt: NOW, gatewayId: "doku-1" } });
  return code;
}
async function confirmed() {
  const code = await pending();
  const r = await markPaidByGateway(code, "doku-1", NOW);
  if (!r.ok) throw new Error("setup confirmed");
  return code;
}
/** The nights are free again: another booking for them can be accepted. */
const nightsFree = async () => {
  const r = await createBooking(input(), { now: NOW });
  return r.ok && (await approve(r.booking.code, ADMIN, NOW)).ok;
};

beforeEach(async () => {
  await resetDb();
  await seedDatabase(db);
  await db.rate.updateMany({ data: { bookable: true } });
});

describe("request", () => {
  it("a website booking is a request: nothing held, nothing to pay yet, 24 hours for the admin", async () => {
    const code = await requested();
    const b = await db.booking.findUniqueOrThrow({ where: { code }, include: { payment: true } });
    expect(b.status).toBe("requested");
    expect(b.payment?.expiresAt.getTime()).toBe(NOW.getTime() + 24 * 3600_000);
    expect(await db.night.count({ where: { bookingCode: code } })).toBe(0);
    /* Two requests for the same nights may both wait. */
    expect((await createBooking(input(), { now: NOW })).ok).toBe(true);
  });

  it("approve claims the nights and starts the payment window", async () => {
    const code = await requested();
    const r = await approve(code, ADMIN, NOW);
    expect(r.ok && r.booking.status).toBe("pending");
    expect(r.ok && r.booking.payment.expiresAt).toBe(new Date(NOW.getTime() + 60 * 60_000).toISOString());
    expect(r.ok && r.booking.history.at(-1)).toMatchObject({ by: "admin", event: "Pesanan disetujui admin, menunggu pembayaran" });
    expect(await db.night.count({ where: { bookingCode: code } })).toBeGreaterThan(0);
    expect(await approve(code, ADMIN, NOW)).toEqual({ ok: false, error: "state" });
  });

  it("approve is refused once another booking took the nights", async () => {
    const first = await requested();
    const second = await requested();
    await approve(first, ADMIN, NOW);
    expect(await approve(second, ADMIN, NOW)).toEqual({ ok: false, error: "unavailable" });
    expect((await db.booking.findUniqueOrThrow({ where: { code: second } })).status).toBe("requested");
  });

  it("reject a request: no refund owed", async () => {
    const code = await requested();
    const r = await reject(code, "Penuh", ADMIN);
    expect(r.ok && r.booking.status).toBe("rejected");
    expect(r.ok && r.booking.payment.status).toBe("expired");
    expect((await db.booking.findUniqueOrThrow({ where: { code } })).refundOwed).toBe(false);
  });

  it("a request nobody answers lapses after 24 hours", async () => {
    const code = await requested();
    expect(await runTx((tx) => expireLapsed(tx, new Date(NOW.getTime() + 23 * 3600_000)))).toEqual([]);
    expect(await runTx((tx) => expireLapsed(tx, new Date(NOW.getTime() + 24 * 3600_000)))).toEqual([code]);
    expect((await db.booking.findUniqueOrThrow({ where: { code } })).status).toBe("expired");
  });

  it("a request whose arrival day has passed cannot be accepted", async () => {
    const code = await requested();
    /* Isolate the date rule from the 24-hour lapse. */
    await db.payment.update({ where: { bookingCode: code }, data: { expiresAt: new Date("2027-04-01T00:00:00Z") } });
    expect(await approve(code, ADMIN, new Date("2027-03-11T03:00:00Z"))).toEqual({ ok: false, error: "invalid" });
  });

  it("the guest may cancel a request", async () => {
    const r = await cancel(await requested(), "guest");
    expect(r.ok && r.booking.status).toBe("cancelled");
  });
});

describe("clashing requests", () => {
  it("accepting one leaves the others waiting; once it is paid they are rejected, with no refund", async () => {
    const a = await requested();
    const b = await requested({ checkIn: "2027-03-11", checkOut: "2027-03-13" });
    const c = await requested({ units: ["familyCabin"] });
    const d = await requested({ checkIn: "2027-03-12", checkOut: "2027-03-14" });
    await approve(a, ADMIN, NOW);
    expect((await db.booking.findUniqueOrThrow({ where: { code: b } })).status).toBe("requested");
    const r = await markPaidByGateway(a, "doku-1", NOW);
    expect(r.ok && r.alsoRejected).toEqual([b]);
    const lost = await db.booking.findUniqueOrThrow({ where: { code: b }, include: { events: true, payment: true } });
    expect(lost).toMatchObject({ status: "rejected", rejectReason: "Kamar sudah terisi untuk tanggal tersebut.", refundOwed: false });
    expect(lost.payment?.status).toBe("expired");
    expect(lost.events.at(-1)).toMatchObject({ by: "system", event: `Ditolak otomatis: kamar sudah dibayar oleh pesanan ${a}` });
    /* Another room, or a stay that starts on the checkout day, is untouched. */
    expect((await db.booking.findUniqueOrThrow({ where: { code: c } })).status).toBe("requested");
    expect((await db.booking.findUniqueOrThrow({ where: { code: d } })).status).toBe("requested");
  });

  it("an accepted guest who never pays: the others stay open and can be accepted", async () => {
    const a = await requested();
    const b = await requested();
    await approve(a, ADMIN, NOW);
    expect(await approve(b, ADMIN, NOW)).toEqual({ ok: false, error: "unavailable" });
    const later = new Date(NOW.getTime() + 61 * 60_000);
    expect((await approve(b, ADMIN, later)).ok).toBe(true);
  });

  it("marking paid by hand rejects the clashing requests too", async () => {
    const b = await requested();
    const a = await pending();
    const r = await markPaidManually(a, "Transfer", ADMIN, NOW);
    expect(r.ok && r.alsoRejected).toEqual([b]);
  });
});

describe("markPaidByGateway", () => {
  it("pending → confirmed: the admin already accepted", async () => {
    const code = await pending();
    const r = await markPaidByGateway(code, "doku-1", NOW);
    expect(r.ok && r.booking.status).toBe("confirmed");
    expect(r.ok && r.booking.payment).toMatchObject({ status: "paid", gatewayId: "doku-1", paidAt: NOW.toISOString() });
    expect(r.ok && r.templates).toEqual(["confirmed"]);
    expect(r.ok && r.booking.history.at(-1)).toMatchObject({ by: "gateway", event: "Pembayaran diterima, pesanan terkonfirmasi" });
  });

  it("twice changes the status once and asks for no second email", async () => {
    const code = await pending();
    await markPaidByGateway(code, "doku-1", NOW);
    const again = await markPaidByGateway(code, "doku-1", NOW);
    expect(again.ok && again.templates).toEqual([]);
    expect(again.ok && again.booking.history.filter((h) => h.by === "gateway")).toHaveLength(1);
  });

  it("refuses a booking that is no longer pending (expired, cancelled)", async () => {
    const code = await pending();
    await cancel(code, "guest");
    expect(await markPaidByGateway(code, "doku-1", NOW)).toEqual({ ok: false, error: "state" });
  });
});

describe("admin decision (old flow, paid first)", () => {
  it("confirm only from paid", async () => {
    expect(await confirm(await pending({ units: ["singleCabin"] }), ADMIN)).toEqual({ ok: false, error: "state" });
    const r = await confirm(await paid(), ADMIN);
    expect(r.ok && r.booking.status).toBe("confirmed");
    expect(r.ok && r.templates).toEqual(["confirmed"]);
    expect(r.ok && r.booking.history.at(-1)).toMatchObject({ by: "admin", event: "Pesanan diterima admin" });
  });

  it("two admins confirming at once: one succeeds, one email", async () => {
    const code = await paid();
    const results = await Promise.all([confirm(code, ADMIN), confirm(code, "admin-2")]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("reject only from paid, releases nights, flags the refund", async () => {
    const code = await paid();
    const r = await reject(code, " Kamar sedang diperbaiki ", ADMIN);
    expect(r.ok && r.booking.status).toBe("rejected");
    expect(r.ok && r.booking.rejectReason).toBe("Kamar sedang diperbaiki");
    expect(r.ok && r.templates).toEqual(["rejected"]);
    expect(r.ok && r.booking.history.at(-1)?.event).toBe("Pesanan ditolak admin: Kamar sedang diperbaiki");
    expect((await db.booking.findUniqueOrThrow({ where: { code } })).refundOwed).toBe(true);
    expect(await nightsFree()).toBe(true);
    expect(await reject(code, "lagi", ADMIN)).toEqual({ ok: false, error: "state" });
  });
});

describe("cancel", () => {
  it("guest cancels while pending: nights released, payment expired", async () => {
    const code = await pending();
    const r = await cancel(code, "guest");
    expect(r.ok && r.booking.status).toBe("cancelled");
    expect(r.ok && r.booking.payment.status).toBe("expired");
    expect(r.ok && r.templates).toEqual(["cancelled"]);
    expect(r.ok && r.booking.history.at(-1)?.event).toBe("Dibatalkan oleh tamu");
    expect(await nightsFree()).toBe(true);
  });

  it("guest cannot cancel after paying", async () => {
    expect(await cancel(await paid(), "guest")).toEqual({ ok: false, error: "state" });
  });

  it("admin cancels a confirmed stay: released, refund flagged, reason kept", async () => {
    const code = await confirmed();
    const r = await cancel(code, "admin", "Tamu minta batal", ADMIN);
    expect(r.ok && r.booking.status).toBe("cancelled");
    expect(r.ok && r.booking.payment.status).toBe("paid");
    expect(r.ok && r.booking.history.at(-1)?.event).toBe("Dibatalkan: Tamu minta batal");
    expect((await db.booking.findUniqueOrThrow({ where: { code } })).refundOwed).toBe(true);
    expect(await nightsFree()).toBe(true);
  });

  it("admin cannot cancel a stay already checked in", async () => {
    const code = await confirmed();
    await checkIn(code, ADMIN, "2027-03-10");
    expect(await cancel(code, "admin", undefined, ADMIN)).toEqual({ ok: false, error: "state" });
  });
});

describe("stay", () => {
  it("check-in only from confirmed and from the arrival day", async () => {
    const code = await confirmed();
    expect(await checkIn(code, ADMIN, "2027-03-09")).toEqual({ ok: false, error: "state" });
    const r = await checkIn(code, ADMIN, "2027-03-10");
    expect(r.ok && r.booking.status).toBe("checked_in");
    expect(r.ok && r.templates).toEqual([]);
    expect(r.ok && r.booking.history.at(-1)?.event).toBe("Tamu check-in");
  });

  it("check-out only from checked_in, nights stay taken", async () => {
    const code = await confirmed();
    expect(await checkOut(code, ADMIN)).toEqual({ ok: false, error: "state" });
    await checkIn(code, ADMIN, "2027-03-10");
    const r = await checkOut(code, ADMIN);
    expect(r.ok && r.booking.status).toBe("completed");
    expect(await nightsFree()).toBe(false);
  });
});

describe("markPaidManually", () => {
  it("pending → confirmed with method manual", async () => {
    const code = await pending();
    const r = await markPaidManually(code, "Transfer BCA 1 Mar", ADMIN);
    expect(r.ok && r.booking.status).toBe("confirmed");
    expect(r.ok && r.booking.payment).toMatchObject({ method: "manual", status: "paid", reference: "Transfer BCA 1 Mar" });
    expect(r.ok && r.templates).toEqual(["confirmed"]);
    expect(r.ok && r.booking.history.at(-1)?.event).toBe("Dibayar di luar gateway dan dikonfirmasi: Transfer BCA 1 Mar");
  });

  it("refused once the hold has lapsed", async () => {
    const code = await pending();
    expect(await markPaidManually(code, "", ADMIN, new Date(NOW.getTime() + 61 * 60_000))).toEqual({ ok: false, error: "state" });
  });
});

describe("edits", () => {
  it("updateGuest corrects the guest, validates, and logs", async () => {
    const code = await pending();
    expect(await updateGuest(code, { guest: { name: "", email: "", phone: "0812345678" }, guests: 2 }, ADMIN)).toEqual({ ok: false, error: "invalid" });
    const r = await updateGuest(code, { guest: { name: "Ana W.", email: "", phone: "0812-9999-0000" }, guests: 6, notes: " datang malam " }, ADMIN);
    expect(r.ok && r.booking.guest).toEqual({ name: "Ana W.", email: "", phone: "+6281299990000" });
    expect(r.ok && r.booking.guests).toBe(6);
    expect(r.ok && r.booking.notes).toBe("datang malam");
    expect(r.ok && r.booking.history.at(-1)?.event).toBe("Data tamu diubah admin");
  });

  it("saveInternalNote", async () => {
    const code = await pending();
    const r = await saveInternalNote(code, "VIP");
    expect(r.ok && r.booking.internalNote).toBe("VIP");
  });

  it("softDelete only cancelled, expired, rejected", async () => {
    const live = await pending();
    expect(await softDelete(live)).toEqual({ ok: false, error: "state" });
    const gone = await pending({ units: ["singleCabin"] });
    await cancel(gone, "guest");
    expect(await softDelete(gone)).toEqual({ ok: true });
    expect((await db.booking.findUniqueOrThrow({ where: { code: gone } })).deletedAt).not.toBeNull();
  });

  it("unknown code", async () => {
    expect(await confirm("SV-NOPE00", ADMIN)).toEqual({ ok: false, error: "not_found" });
  });

  it("admin writes record the admin id", async () => {
    const code = await paid();
    await confirm(code, ADMIN);
    const ev = await db.bookingEvent.findFirstOrThrow({ where: { bookingCode: code, event: "Pesanan diterima admin" } });
    expect(ev.adminId).toBe(ADMIN);
  });
});
