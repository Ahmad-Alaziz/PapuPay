import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { supabaseRootCa } from "./supabase-ca";

const createClient = () => {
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
};

// One client per copy of the PrismaClient class, kept across requests and hot
// reloads. Next.js can load this module more than once (one copy per bundle
// layer), each with its own PrismaClient class. Keying by the class keeps a
// client per copy instead of the copies replacing each other's client, which
// opened a new database connection (~250 ms with TLS) for most queries. After
// `prisma generate` the class is new, so the client is too and never misses
// new tables.
const globalForPrisma = globalThis as unknown as { papupayDbs?: WeakMap<object, PrismaClient> };

const client = () => {
  const clients = (globalForPrisma.papupayDbs ??= new WeakMap());
  let existing = clients.get(PrismaClient);
  if (!existing) {
    existing = createClient();
    clients.set(PrismaClient, existing);
  }
  return existing;
};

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
