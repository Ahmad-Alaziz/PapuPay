import { expect, it } from "vitest";
import { instagramHandle } from "./instagram";
import { guestBrand } from "../guest-api/venues";
it("accepts only profiles and drops share parameters", () => {
  for (const profile of [
    "@Test.Cafe",
    "test.cafe",
    "https://www.instagram.com/test.cafe/?igsh=abc",
  ])
    expect(instagramHandle(profile)).toBe("test.cafe");
  for (const bad of [
    "",
    "https://www.instagram.com.evil.example/a",
    "https://instagram.com/p/123",
    "../x",
    "a..b",
    "x".repeat(31),
    "javascript:alert(1)",
  ])
    expect(instagramHandle(bad)).toBeNull();
});
it("keeps a disabled account private and never shares an account across venues", () => {
  const venue = {
    id: "test",
    name: "Test",
    instagram: "@cafe",
    features: {
      menu: false,
      loyalty: false,
      feedback: false,
      wifi: false,
      reviews: false,
      instagram: true,
    },
  };
  expect(guestBrand(venue).instagram).toBe("cafe");
  expect(
    guestBrand({ ...venue, features: { ...venue.features, instagram: false } }).instagram,
  ).toBeNull();
  expect(guestBrand({ id: "sweeto", name: "Sweeto" }).instagram).toBeNull();
});
