import { describe, expect, it } from "vitest";
import { freeOrAsk, type Occupancy } from "@/lib/booking/occupancy";

const from = new Date(2027, 4, 13);
const to = new Date(2027, 4, 14);
const taken = (...units: string[]) =>
  Object.fromEntries(units.map((u) => [u, new Map([["2027-05-13", "x"]])])) as unknown as Occupancy;
const all = ["mainVilla", "familyCabin"] as const;
const ask = (occ: Occupancy, sellable: readonly string[]) =>
  freeOrAsk(occ, sellable as never, [...all] as never)(from, to);

describe("freeOrAsk", () => {
  it("online off and a room empty: ask on WhatsApp", () => expect(ask(taken(), []).askUs).toBe(true));
  it("online off and every room taken: full", () => expect(ask(taken(...all), []).askUs).toBe(false));
  it("online on and every room taken: full", () => expect(ask(taken(...all), all).askUs).toBe(false));
  it("online on and a room empty: the usual count", () =>
    expect(ask(taken(), all)).toEqual({ free: 2, total: 2, askUs: false }));
  it("the only bookable room taken, an offline one empty: ask", () =>
    expect(ask(taken("mainVilla"), ["mainVilla"]).askUs).toBe(true));
});
