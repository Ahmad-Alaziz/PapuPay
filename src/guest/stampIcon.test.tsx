import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { defaultRules } from "@/merchant/loyalty-rules";
import { GuestHome } from "./GuestHome";
import { SweetoCardFace } from "./SweetoCard";
import { VenueContext } from "./VenueContext";
import { showcaseVenue } from "./showcase-data";

const show = (stampIcon: string) => {
  const venue = {
    ...showcaseVenue,
    id: "sweeto",
    logoUrl: "/test-stamp-logo.png",
    loyalty: {
      ...defaultRules,
      version: 1,
      text: null,
      reward: { pl: "deser" },
      stampIcon,
    },
  };
  return {
    face: renderToStaticMarkup(
      <VenueContext value={{ venue, apiBase: "/api/v/sweeto" }}>
        <SweetoCardFace language="pl" stamps={1} goal={8} />
      </VenueContext>,
    ),
    home: renderToStaticMarkup(
      <GuestHome
        venue={venue}
        language="pl"
        balance={{ stamps: 1, goal: 8, rewardAvailable: false }}
      />,
    ),
  };
};

it("respects the selected stamp on both the Sweeto card and its home progress row", () => {
  const { face, home } = show("coffee");
  expect(face).toContain("lucide-coffee");
  expect(home).toContain("lucide-coffee");
  expect(face).not.toContain("sweeto-pass.webp");
  const logo = show("logo");
  expect(logo.face).toMatch(/class="guest-imprint"[^>]*><img src="\/test-stamp-logo.png"/);
  expect(logo.home).toMatch(/data-earned="true"><img src="\/test-stamp-logo.png"/);
});

it("retains the original Sweeto seal for default or unrecognized choices", () => {
  for (const icon of ["finger-heart", "unknown"]) {
    expect(show(icon).face).toContain("sweeto-pass.webp");
  }
});
