import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email());

export const localeSchema = z.enum(["pl", "en"]);
export const roleSchema = z.enum(["OWNER", "MANAGER", "STAFF"]);
export const idSchema = z.uuid();

/** Same rule as the guest app's /v/<slug> routes, but at least 3 characters. */
export const venueSlugPattern = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;

// First path segments and names we keep for PapuPay itself. Venue slugs also
// can't be "team", which sits beside venues in /dashboard/<organisation>/….
const reservedSlugs = new Set([
  "admin", "api", "app", "clip", "dashboard", "demo", "go", "help", "invite", "login", "papupay",
  "publish", "settings", "staff", "support", "team", "test", "v", "venues", "www",
]);

const polish: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

/** "Żółta Łódź & Café" → "zolta-lodz-cafe". Same rules as the organisation slug migration. */
export function slugify(name: string) {
  const ascii = name
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (letter) => polish[letter])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const cleaned = ascii.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32).replace(/-+$/, "");
  return cleaned.length >= 3 ? cleaned : cleaned.padEnd(3, "x");
}

export const venueSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(venueSlugPattern)
  .refine((slug) => !reservedSlugs.has(slug));

export const nameSchema = z.string().trim().min(2).max(80);

export const organizationSlugSchema = venueSlugSchema;

export const createOrganizationSchema = z.object({
  organizationName: nameSchema,
  organizationSlug: organizationSlugSchema.optional(),
  venueName: nameSchema,
  venueSlug: venueSlugSchema,
  ownerEmail: emailSchema,
  locale: localeSchema,
});

export const invitationSchema = z.object({
  email: emailSchema,
  role: roleSchema,
  locale: localeSchema,
});
