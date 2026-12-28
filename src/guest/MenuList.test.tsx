import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { MenuItem } from "@/guest-api/types";
import { menuSections } from "@/lib/menu";
import { MenuList } from "./MenuList";

const legacy: MenuItem = {
  id: "water",
  name: "Woda",
  description: "",
  kcal: null,
  allergens: "",
  photoUrl: null,
};
const tea: MenuItem = {
  ...legacy,
  id: "tea",
  name: "Herbata",
  priceMinor: 1230,
  category: "Napoje",
  soldOut: true,
  translations: { en: { category: "Drinks", name: "Tea", summary: "", description: "" } },
};

it("groups in first-seen category order even with partial translations", () => {
  const milk = { ...legacy, id: "milk", name: "Mleko", category: tea.category };
  const sections = menuSections([milk, legacy, tea], "en");
  expect(sections.map((section) => section.heading)).toEqual(["Drinks", "Other"]);
  expect(sections[0].dishes).toEqual([milk, tea]);
  expect(menuSections([tea], "uk")[0].heading).toBe("Napoje");
});

it("shows the right guest price, availability and category in both languages", () => {
  const pl = renderToStaticMarkup(<MenuList items={[tea]} language="pl" />);
  expect(pl).toContain("Napoje");
  expect(pl).toMatch(/12,30\s*zł/);
  expect(pl).toContain("Wyprzedane");
  const en = renderToStaticMarkup(<MenuList items={[{ ...tea, currency: "EUR" }]} language="en" />);
  expect(en).toContain("Drinks");
  expect(en).toContain("Tea");
  expect(en).toContain("€12.30");
  expect(en).toContain("Sold out");
});

it("includes a localized serving estimate in the card and its accessible description", () => {
  const dish = { ...tea, description: "Herbata z mlekiem", kcal: 225 };
  const en = renderToStaticMarkup(<MenuList items={[dish]} language="en" />);
  expect(en).toContain('aria-describedby="tea-summary tea-energy"');
  expect(en).toContain("Estimated calories per serving");
  expect(en).toContain("≈");
  expect(en).toContain("225 kcal");
  const uk = renderToStaticMarkup(<MenuList items={[dish]} language="uk" />);
  expect(uk).toContain("225 ккал");
  const ar = renderToStaticMarkup(<MenuList items={[dish]} language="ar" />);
  expect(ar).toContain("سعرة حرارية");
});

it("distinguishes zero calories from missing information even without a summary", () => {
  const zero = renderToStaticMarkup(<MenuList items={[{ ...legacy, kcal: 0 }]} language="pl" />);
  expect(zero).toContain('aria-describedby="water-energy"');
  expect(zero).toContain("0 kcal");
});

it("renders a legacy menu without inventing a price, calories, sold-out state or category", () => {
  const html = renderToStaticMarkup(<MenuList items={[legacy]} language="pl" />);
  expect(html).toContain("Woda");
  expect(html).not.toMatch(/papu-menu-meta|<h3|kcal|≈|aria-describedby/);
  const free = renderToStaticMarkup(
    <MenuList items={[{ ...legacy, priceMinor: 0 }]} language="pl" />,
  );
  expect(free).toMatch(/0,00\s*zł/);
});
