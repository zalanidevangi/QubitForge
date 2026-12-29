import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL is required. Copy .env.example to .env locally, or set DATABASE_URL in your Vercel project settings.",
  );
}

/** Local sockets stay plaintext; hosted Postgres (Neon, Vercel, Supabase, RDS) needs TLS. */
const isLocalConnection = /@(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|\/)/.test(databaseUrl);
const forceSsl = process.env.PGSSL ? process.env.PGSSL !== "false" : undefined;
const needsSsl = forceSsl ?? !isLocalConnection;

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool, { schema });
