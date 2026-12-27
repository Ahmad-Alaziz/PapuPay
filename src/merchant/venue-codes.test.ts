import jsQR from "jsqr";
import sharp from "sharp";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { VenueCodes } from "@/components/dashboard/venue-codes";
import { guestRoute } from "@/guest/route";

it.each(["sweeto", "cafe-north"])("decodes the files a merchant downloads for %s", async (slug) => {
  const page = renderToStaticMarkup(
    await VenueCodes({ slug, locale: "pl", menu: true, card: true }),
  );
  const links = [
    ...page.matchAll(/<a [^>]*download="([^"]+)"[^>]*href="data:image\/svg\+xml;base64,([^"]+)"/g),
  ];
  const targets = [
    ["table", "home"],
    ["menu", "menu"],
    ["counter", "card"],
  ] as const;
  expect(links).toHaveLength(targets.length);
  for (const [index, [target, view]] of targets.entries()) {
    const [, filename, svg] = links[index];
    expect(filename).toBe(`${slug}-${target}.svg`);
    const { data, info } = await sharp(Buffer.from(svg, "base64"))
      .resize(320, 320)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const qr = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    const expected = `https://papupay.com/go/${slug}/${target}`;
    expect(qr?.data).toBe(expected);
    expect(page).toContain(`href="${expected}"`);
    expect(guestRoute(new URL(expected).pathname).view).toBe(view);
  }
});
it("omits menu and card artwork until those services are available", async () => {
  const page = renderToStaticMarkup(
    await VenueCodes({ slug: "cafe", locale: "en", menu: false, card: false }),
  );
  expect(page).toContain('download="cafe-table.svg"');
  expect(page).not.toContain('download="cafe-menu.svg"');
  expect(page).not.toContain('download="cafe-counter.svg"');
});
