import { z } from "zod";
import { maxMenuPriceMinor, menuCurrencies } from "../lib/menu.ts";
import { instagramHandle } from "./instagram.ts";

export const featuresSchema = z.object({
  menu: z.boolean(),
  loyalty: z.boolean(),
  wifi: z.boolean(),
  feedback: z.boolean(),
  reviews: z.boolean(),
  instagram: z.boolean(),
});

export const guestOptionsSchema = z.object({
  features: featuresSchema,
  instagram: z
    .string()
    .trim()
    .max(512)
    .refine((value) => !value || Boolean(instagramHandle(value))),
  bannerMode: z.enum(["cutout", "full"]),
  wifiUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => {
      if (!value) return true;
      const url = URL.parse(value);
      return url?.protocol === "https:" && !url.username && !url.password;
    }),
});

export const colorKeys = ["ink", "accent", "background", "surface", "muted"] as const;
export const colorsSchema = z.partialRecord(z.enum(colorKeys), z.string().regex(/^#[0-9a-f]{6}$/i));
export const pinSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const category = z.string().trim().max(60).optional();
export const menuItemsSchema = z
  .array(
    z.object({
      id: z.uuid(),
      name: z.string().trim().min(1).max(100),
      category,
      priceMinor: z.number().int().min(0).max(maxMenuPriceMinor).nullable().default(null),
      currency: z.enum(menuCurrencies).default("PLN"),
      soldOut: z.boolean().default(false),
      summary: z.string().trim().max(180).optional(),
      translations: z
        .partialRecord(
          z.enum(["en", "ar", "uk", "ru"]),
          z.object({
            name: z.string().trim().max(100),
            category,
            summary: z.string().trim().max(180),
            description: z.string().trim().max(700),
          }),
        )
        .optional(),
      description: z.string().trim().max(700),
      kcal: z.number().int().min(0).max(99999).nullable(),
      allergens: z.string().trim().max(300),
      photoId: z.uuid().nullable(),
    }),
  )
  .max(80)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length);

export type MenuEntry = z.infer<typeof menuItemsSchema>[number];
export type GuestOptions = z.infer<typeof guestOptionsSchema>;
