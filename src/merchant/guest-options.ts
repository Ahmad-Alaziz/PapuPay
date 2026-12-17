import { z } from "zod";

export const featuresSchema = z.object({
  menu: z.boolean(),
  loyalty: z.boolean(),
  wifi: z.boolean(),
  feedback: z.boolean(),
  reviews: z.boolean(),
});

export const guestOptionsSchema = z.object({
  features: featuresSchema,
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

export const menuItemsSchema = z
  .array(
    z.object({
      id: z.uuid(),
      name: z.string().trim().min(1).max(100),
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
