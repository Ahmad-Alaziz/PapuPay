import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseMenuPrice, publicMenuItem } from "@/lib/menu";
import { menuItemsSchema } from "./guest-options";

const dish = {
  id: randomUUID(),
  name: "Woda",
  description: "",
  photoId: null,
  allergens: "",
  kcal: null,
};

describe("merchant menu", () => {
  it("preserves old unpriced dishes and distinguishes explicitly free items", () => {
    const [existing, free] = menuItemsSchema.parse([
      dish,
      { ...dish, id: randomUUID(), priceMinor: 0 },
    ]);
    expect(existing).toMatchObject({ priceMinor: null, soldOut: false, currency: "PLN" });
    expect(free.priceMinor).toBe(0);
  });

  it("accepts local decimal inputs without floating-point rounding", () => {
    expect(parseMenuPrice("  ")).toBeNull();
    expect(parseMenuPrice("0")).toBe(0);
    expect(parseMenuPrice("1,1")).toBe(110);
    expect(parseMenuPrice("19.99")).toBe(1999);
    expect(parseMenuPrice("١٢٫٣٠")).toBe(1230);
    expect(parseMenuPrice("999999.99")).toBe(99999999);
    for (const value of ["-1", "3,123", "1.2.3", "1000000", "1e2", "free"]) {
      expect(parseMenuPrice(value)).toBeUndefined();
    }
  });

  it("rejects malformed or out-of-range values on the server", () => {
    for (const change of [
      { priceMinor: -1 },
      { priceMinor: 100_000_000 },
      { priceMinor: 0.9 },
      { priceMinor: "1" },
      { currency: "XXX" },
      { soldOut: "true" },
      { category: "x".repeat(61) },
    ]) {
      expect(menuItemsSchema.safeParse([{ ...dish, ...change }]).success).toBe(false);
    }
  });

  it("passes the same fields to guests and the preview, without internal photo metadata", () => {
    const [item] = menuItemsSchema.parse([
      {
        ...dish,
        priceMinor: 1250,
        soldOut: true,
        category: " Napoje ",
        translations: { en: { name: "Water", category: " Drinks ", summary: "", description: "" } },
      },
    ]);
    const result = publicMenuItem({ ...item, photo: { url: "https://example.test/photo" } });
    expect(result).toMatchObject({
      category: "Napoje",
      translations: { en: { category: "Drinks" } },
      priceMinor: 1250,
      soldOut: true,
      photoUrl: "https://example.test/photo",
    });
    expect(result).not.toHaveProperty("photoId");
    expect(result).not.toHaveProperty("photo");
  });
});
