import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

const isLocalConnection = /@(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|\/)/.test(databaseUrl);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: databaseUrl,
    ssl: isLocalConnection ? undefined : "require",
  },
  verbose: true,
  strict: true,
});
