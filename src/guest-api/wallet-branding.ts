import type { Inks } from "./wallet-stamp-sheet.ts";

// A venue's look on its Wallet passes, from its dashboard theme and logo.
// Nothing here is configured per venue: every pass is built from the same rules.

export type VenueTheme = Partial<
  Record<"background" | "ink" | "accent" | "muted" | "surface", string>
>;
type Rgb = [number, number, number];

const fallback = {
  background: "#fff9ee",
  ink: "#102e24",
  accent: "#ff9b66",
  muted: "#486253",
  surface: "#f2e7d4",
};

const hex = (value: string | undefined, otherwise: string) => {
  return /^#[0-9a-f]{6}$/i.test(value ?? "") ? value!.toLowerCase() : otherwise;
};

export const rgbOf = (value: string): Rgb => {
  const number = Number.parseInt(value.slice(1), 16);
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
};

const luminance = ([r, g, b]: Rgb) => {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};

/** WCAG contrast ratio between two colours. */
export const contrast = (a: Rgb, b: Rgb) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

const mix = (from: Rgb, to: Rgb, amount: number): Rgb => {
  return from.map((channel, index) => Math.round(channel + (to[index] - channel) * amount)) as Rgb;
};

const theme = (venue?: VenueTheme) => {
  return {
    background: hex(venue?.background, fallback.background),
    ink: hex(venue?.ink, fallback.ink),
    accent: hex(venue?.accent, fallback.accent),
    muted: hex(venue?.muted, fallback.muted),
    surface: hex(venue?.surface, fallback.surface),
  };
};

/** The pass's own colours: the venue's dark ink as the card, its light paper as text. */
export const passColors = (venue?: VenueTheme) => {
  const t = theme(venue);
  const body = rgbOf(t.ink);
  const paper = rgbOf(t.background);
  const accent = rgbOf(t.accent);
  // Labels use the venue's accent only when it stays readable on the card.
  const label = contrast(accent, body) >= 3 ? accent : mix(paper, body, 0.28);
  return { body, foreground: paper, label };
};

/** Inks for the stamp strip, so stamps match the venue's colours. */
export const stripInks = (venue?: VenueTheme): Inks => {
  const t = theme(venue);
  const paper = rgbOf(t.surface);
  const ink = rgbOf(t.ink);
  const accent = rgbOf(t.accent);
  const muted = rgbOf(t.muted);
  return {
    paper,
    detail: mix(paper, muted, 0.35),
    guide: muted,
    ink,
    // The fruit printed on an earned stamp, and the reward ring, both need to read clearly.
    glyph: contrast(accent, ink) >= 3 ? accent : rgbOf(t.background),
    goal: contrast(accent, paper) >= 3 ? accent : ink,
    edge: ink,
  };
};

export const css = (color: Rgb) => `rgb(${color.join(", ")})`;

const logoTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const maxLogoBytes = 5 * 1024 * 1024;

/**
 * Downloads venue logos for passes. Only the dashboard's own storage is trusted,
 * so a saved URL can't make the server fetch anything else. Results are cached.
 */
export const createLogoLoader = (
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
) => {
  let storageHost: string | null = null;
  try {
    storageHost = env.SUPABASE_URL ? new URL(env.SUPABASE_URL).host : null;
  } catch {
    storageHost = null;
  }
  const cache = new Map<string, Promise<Buffer | null>>();

  const download = async (url: URL) => {
    const response = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(5000) });
    const type = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!response.ok || !logoTypes.has(type)) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length && bytes.length <= maxLogoBytes ? bytes : null;
  };

  return function load(value: string | null | undefined): Promise<Buffer | null> {
    if (!value || !storageHost) return Promise.resolve(null);
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return Promise.resolve(null);
    }
    if (url.protocol !== "https:" || url.host !== storageHost || url.username || url.password)
      return Promise.resolve(null);
    const cached = cache.get(url.href);
    if (cached) return cached;
    const pending = download(url).catch(() => null);
    // A failed download is retried on the next pass rather than remembered.
    pending.then((logo) => {
      if (!logo) cache.delete(url.href);
    });
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(url.href, pending);
    return pending;
  };
};

/** Pass images from a venue logo: the header logo and the square notification icon. */
export const renderLogoArtwork = async (logo: Buffer, body: Rgb) => {
  const { default: sharp } = await import("sharp");
  const files: [string, Buffer][] = [];
  for (const scale of [1, 2, 3]) {
    const suffix = scale === 1 ? "" : `@${scale}x`;
    // Apple fits the logo into 160 × 50 points at the top left of the pass.
    files.push([
      `logo${suffix}.png`,
      await sharp(logo)
        .resize({ width: 160 * scale, height: 50 * scale, fit: "inside" })
        .png()
        .toBuffer(),
    ]);
    const side = 38 * scale;
    const mark = await sharp(logo)
      .resize({ width: Math.round(side * 0.8), height: Math.round(side * 0.8), fit: "inside" })
      .png()
      .toBuffer();
    files.push([
      `icon${suffix}.png`,
      await sharp({
        create: {
          width: side,
          height: side,
          channels: 4,
          background: { r: body[0], g: body[1], b: body[2], alpha: 1 },
        },
      })
        .composite([{ input: mark, gravity: "center" }])
        .png()
        .toBuffer(),
    ]);
  }
  return files;
};
