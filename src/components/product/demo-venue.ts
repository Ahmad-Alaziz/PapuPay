import type { VenueHomeData } from "@/guest/home/VenueHome";
import type { VenueTheme } from "@/guest/home/theme";
import type { Locale } from "@/i18n/config";

// The made-up venues the website shows in its phones. They go through the same
// components guests see, so the website shows the product as it really looks.

export const demoTheme: VenueTheme = {
  background: "#fff8ef",
  ink: "#173d2b",
  accent: "#ff762f",
  muted: "#5f6f63",
  surface: "#ffeedd",
  font: "bricolage",
};

const programme: Record<Locale, { programName: string; reward: string }> = {
  ar: { programName: "نادي بابايا", reward: "قهوة مجانية" },
  en: { programName: "Papaya Club", reward: "A free coffee" },
  pl: { programName: "Klub Papaya", reward: "Darmowa kawa" },
};

/** Café Papaya's home screen, for a guest with `stamps` of 8. */
export const demoVenue = (
  locale: Locale,
  stamps = 6,
  freshKey?: string | number,
): VenueHomeData => {
  return {
    name: "Café Papaya",
    address: "Mokotowska 12, Warszawa",
    mapUrl: "https://maps.google.com/?q=Mokotowska+12,+Warszawa",
    logoUrl: "/assets/demo/cafe-papaya.svg",
    photoUrl: "/assets/guest-menu-cover.webp",
    theme: demoTheme,
    loyalty: { goal: 8, ...programme[locale] },
    card: { stamps, rewardAvailable: false, freshKey },
    hasMenu: true,
    hasWifi: true,
    hasReview: true,
  };
};

export interface DemoCard {
  venueName: string;
  logoUrl: string;
  programName: string;
  reward: string;
  goal: number;
  stamps: number;
  theme: VenueTheme;
}

/** One guest's cards from three PapuPay venues, each in its venue's own colours. */
export const demoCards = (locale: Locale): DemoCard[] => {
  const ar = locale === "ar";
  const pl = locale === "pl";
  return [
    {
      venueName: "Pizzeria Verde",
      logoUrl: "/assets/demo/pizzeria-verde.svg",
      programName: ar ? "روّاد فيردي" : pl ? "Stali goście Verde" : "Verde Regulars",
      reward: ar ? "حلوى مجانية" : pl ? "Darmowy deser" : "A free dessert",
      goal: 6,
      stamps: 5,
      theme: {
        ...demoTheme,
        background: "#fff5f2",
        ink: "#7a1f12",
        accent: "#c2412d",
        surface: "#ffe6df",
        muted: "#8a5a50",
      },
    },
    {
      venueName: "Lime Bar",
      logoUrl: "/assets/demo/lime-bar.svg",
      programName: ar ? "نادي لايم" : pl ? "Klub Lime" : "Lime Club",
      reward: ar ? "كوكتيل مجاني" : pl ? "Darmowy koktajl" : "A free cocktail",
      goal: 8,
      stamps: 3,
      theme: {
        ...demoTheme,
        background: "#f6fbec",
        ink: "#24420f",
        accent: "#9ad04b",
        surface: "#e8f5d2",
        muted: "#55704a",
        font: "dm-sans",
      },
    },
    {
      venueName: "Café Papaya",
      logoUrl: "/assets/demo/cafe-papaya.svg",
      ...programme[locale],
      goal: 8,
      stamps: 5,
      theme: demoTheme,
    },
  ];
};
