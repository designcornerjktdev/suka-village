import { describe, expect, it } from "vitest";
import { clashesOf } from "@/lib/booking/occupancy";
import type { Booking } from "@/lib/booking/types";

const NOW = Date.parse("2027-03-01T03:00:00Z");
const b = (code: string, status: Booking["status"], over: Partial<Booking> = {}) =>
  ({ code, status, units: ["mainVilla"], checkIn: "2027-03-10", checkOut: "2027-03-12", payment: { expiresAt: "2027-03-02T03:00:00Z" }, ...over }) as Booking;

describe("clashesOf", () => {
  it("names the other requests and the holders of the same room and nights", () => {
    const me = b("A", "requested");
    const all = [me, b("B", "requested", { checkIn: "2027-03-11", checkOut: "2027-03-13" }), b("C", "pending"), b("D", "requested", { units: ["familyCabin"] }), b("E", "requested", { checkIn: "2027-03-12", checkOut: "2027-03-14" }), b("F", "cancelled")];
    const r = clashesOf(me, all, NOW);
    expect(r.requests.map((x) => x.code)).toEqual(["B"]);
    expect(r.holders.map((x) => x.code)).toEqual(["C"]);
  });

  it("nothing for a booking that is not a waiting request, or for lapsed ones", () => {
    expect(clashesOf(b("A", "pending"), [b("B", "requested")], NOW)).toEqual({ holders: [], requests: [] });
    const lapsed = b("B", "requested", { payment: { expiresAt: "2027-02-28T00:00:00Z" } as Booking["payment"] });
    expect(clashesOf(b("A", "requested"), [lapsed], NOW).requests).toEqual([]);
  });
});
