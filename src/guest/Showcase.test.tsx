import { renderToStaticMarkup } from "react-dom/server";
import jsQR from "jsqr";
import sharp from "sharp";
import { expect, it } from "vitest";
import { QrPattern } from "@/components/illustrations/qr-pattern";
import { Showcase } from "./Showcase";
import { showcaseVenue } from "./showcase-data";

it("decodes the marketing QR at its displayed size to the permanent business-card address", async () => {
  const svg = renderToStaticMarkup(<QrPattern />).match(/<svg.*<\/svg>/)?.[0];
  if (!svg) throw new Error("Missing marketing QR");
  const pixels = await sharp(Buffer.from(svg)).resize(99, 99).ensureAlpha().raw().toBuffer();
  expect(jsQR(new Uint8ClampedArray(pixels), 99, 99)?.data).toBe("https://papupay.com/showcase");
});

it("keeps business-card visitors on the simulated venue and links to the PapuPay contact form", () => {
  const html = renderToStaticMarkup(<Showcase />);
  expect(html).toContain("Café Papaya");
  for (const href of ["#menu", "#card", "#reviews", "#feedback", "/pl#contact"]) {
    expect(html).toContain(`href="${href}"`);
  }
  expect(html).not.toMatch(/href="(?:https?:|\/api\/|\/v\/|\/go\/)/);
  expect(showcaseVenue.reviewUrl).toBeNull();
  const dishes = showcaseVenue.menuItems ?? [];
  expect(dishes.filter((item) => item.photoUrl && item.priceMinor)).toHaveLength(2);
  expect(dishes.every((item) => item.currency === "PLN" && item.priceMinor != null)).toBe(true);
  expect(dishes.some((item) => item.soldOut)).toBe(true);
});
