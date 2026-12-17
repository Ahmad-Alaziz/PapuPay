import { expect, it } from "vitest";
import { localeSchema, slugify, venueSlugSchema } from "./validation";

it("keeps Arabic merchant names distinct in ASCII guest links", () => {
  expect(localeSchema.parse("ar")).toBe("ar");
  expect(slugify("بَابَايَا ٢")).toBe("babaya-2");
  expect(slugify("قهوة")).not.toBe(slugify("مقهى"));
  expect(venueSlugSchema.parse(slugify("مقهى"))).toBe("mqha");
  expect(slugify("Żółta Łódź & Café")).toBe("zolta-lodz-cafe");
});
