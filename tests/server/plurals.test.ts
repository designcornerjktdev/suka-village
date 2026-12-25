import { describe, expect, it } from "vitest";
import { dict, guestsText, nightsText } from "@/content/dict";

describe("plurals", () => {
  it("English says 1 night / 1 guest, Indonesian keeps one form", () => {
    expect(nightsText(dict.en, 1)).toBe("1 night");
    expect(nightsText(dict.en, 3)).toBe("3 nights");
    expect(guestsText(dict.en, 1)).toBe("1 guest");
    expect(guestsText(dict.en, 4)).toBe("4 guests");
    expect(nightsText(dict.id, 1)).toBe("1 malam");
    expect(guestsText(dict.id, 1)).toBe("1 orang");
  });
});
