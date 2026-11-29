import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { supabaseRootCa } from "./supabase-ca";

function createClient() {
  const configured = process.env.DATABASE_URL;
  if (!configured) throw new Error("DATABASE_URL is not set.");

  // DATABASE_URL is Supabase's transaction pooler (port 6543). Query parameters
  // such as ?pgbouncer=true are meant for Prisma's old engine; node-postgres
  // doesn't use named prepared statements, so it works with the pooler as is.
  const url = new URL(configured);
  url.search = "";
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);

  // The pooler's certificate chains to Supabase's own root CA, which isn't in
  // the public trust store. Pin it so the connection is encrypted and verified.
  // A local database (development, CI) has no TLS.
  const adapter = new PrismaPg({
    connectionString: url.href,
    ssl: local ? undefined : { ca: supabaseRootCa, rejectUnauthorized: true },
    // Serverless functions are short-lived; keep each one's pool small.
    max: 3,
  });
  return new PrismaClient({ adapter });
}

// Reuse one client across hot reloads in development. After `prisma generate`
// the PrismaClient class itself is new, so a client cached from before the
// schema change is replaced instead of missing the new tables.
const globalForPrisma = globalThis as unknown as { papupayDb?: PrismaClient };

function client() {
  const cached = globalForPrisma.papupayDb;
  if (cached instanceof PrismaClient) return cached;
  const created = createClient();
  globalForPrisma.papupayDb = created;
  return created;
}

/**
 * The database client, created on first use rather than on import: `next build`
 * loads these modules to collect page data, and must work without a database
 * or DATABASE_URL.
 */
export const db = new Proxy({} as PrismaClient, {
  get(_, property) {
    const target = client();
    const value = Reflect.get(target, property, target);
    return typeof value === "function" ? value.bind(target) : value;
  },
});
