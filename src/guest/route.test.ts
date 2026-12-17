import { describe, expect, it } from "vitest";
import { guestPath, guestRoute, venueId } from "./route";

describe("Venue signage", () => {
  it("opens the right guest surface for every printed placement", () => {
    expect(guestRoute("/go/cafe-lumi")).toEqual({ view: "home" });
    expect(guestRoute("/go/cafe-lumi/table")).toEqual({
      view: "home",
      placement: "table",
    });
    expect(guestRoute("/go/cafe-lumi/counter")).toEqual({
      view: "card",
      placement: "counter",
    });
    expect(guestRoute("/go/cafe-lumi/menu")).toEqual({ view: "menu" });
  });

  it("keeps direct guest links stable and rejects unknown signs", () => {
    for (const view of ["home", "menu", "card", "reviews", "wifi", "feedback"] as const) {
      expect(guestRoute(guestPath(view, "cafe-lumi"))).toEqual({ view });
    }
    expect(venueId("/")).toBeNull();
    expect(guestRoute("/")).toEqual({ view: "missing" });
    expect(guestRoute("/go/cafe-lumi/typo")).toEqual({ view: "missing" });
    expect(guestRoute("/go/koszyki/24")).toEqual({ view: "missing" });
  });

  it("keeps the venue identity through guest and printed routes", () => {
    for (const id of ["a", "counter-two", "cafe-lumi"]) {
      for (const view of [
        "home",
        "menu",
        "card",
        "wallet",
        "restore",
        "wifi",
        "feedback",
      ] as const) {
        const path = guestPath(view, id);
        expect(venueId(path)).toBe(id);
        expect(guestRoute(path)).toEqual({ view });
      }
      expect(guestRoute(`/go/${id}/counter`)).toEqual({
        view: "card",
        placement: "counter",
      });
    }
  });

  it("rejects malformed or ambiguous venue routes", () => {
    for (const path of [
      "/v/-/card",
      "/v/ending-/card",
      "/v/a//card",
      "/v/a%2Fb/card",
      `/v/${"a".repeat(33)}/card`,
    ]) {
      expect(guestRoute(path)).toEqual({ view: "missing" });
    }
  });
});
