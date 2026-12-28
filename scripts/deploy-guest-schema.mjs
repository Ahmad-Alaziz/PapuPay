import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import pg from "pg";
import { supabaseRootCa } from "../src/merchant/supabase-ca.ts";

// This release adds columns used by Prisma's default SELECT. Never promote the new
// server unless the live schema is ready. Preview builds must never migrate a DB.
if (process.env.VERCEL_ENV === "production") {
  // Only migrations reviewed for compatibility with the running app.
  const allowed = new Set([
    "20261217223000_instagram",
    "20261227160000_venue_access",
    "20261227211500_venue_billing",
    "20261228032000_sweeto_menu_values",
    "20261228103100_sweeto_photo_metadata",
  ]);
  const runtime = new URL(process.env.DATABASE_URL);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(runtime.hostname);
  const direct = new URL(process.env.DIRECT_URL || runtime.href);
  if (
    !process.env.DIRECT_URL &&
    direct.hostname.endsWith(".pooler.supabase.com") &&
    direct.port === "6543"
  ) {
    // Use the same Supabase project's session pooler for Prisma advisory locks.
    direct.port = "5432";
    direct.searchParams.delete("pgbouncer");
  }
  runtime.search = "";
  const db = new pg.Client({
    connectionString: runtime.href,
    connectionTimeoutMillis: 10000,
    ssl: local ? undefined : { ca: supabaseRootCa, rejectUnauthorized: true },
  });
  await db.connect();
  try {
    const { rows } = await db.query(
      "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL",
    );
    const applied = new Set(rows.map((row) => row.migration_name));
    const pending = readdirSync("prisma/migrations", { withFileTypes: true }).filter(
      (entry) => entry.isDirectory() && !applied.has(entry.name),
    );
    if (pending.length) {
      if (pending.some((entry) => !allowed.has(entry.name)))
        throw new Error("Review outstanding migrations before releasing guest settings");
      execFileSync("npm", ["run", "db:deploy"], {
        stdio: "inherit",
        env: { ...process.env, DIRECT_URL: direct.href },
      });
    }
    await db.query(
      "SELECT instagram_handle, colors, wallet_location, guest_features, menu_items, wifi_url, banner_mode, menu_pdf_ar_asset_id FROM venue_settings LIMIT 0",
    );
    await db.query("SELECT id, venue_id, message, created_at FROM venue_feedback LIMIT 0");
    await db.query("SELECT venue_id FROM memberships LIMIT 0");
    await db.query("SELECT venue_id FROM invitations LIMIT 0");
    await db.query("SELECT venue_id, activated_at, checkout_attempt FROM venue_billing LIMIT 0");
    await db.query("SELECT id, venue_id FROM billing_events LIMIT 0");
    console.log("Venue, access and billing schema verified.");
  } finally {
    await db.end();
  }
}
