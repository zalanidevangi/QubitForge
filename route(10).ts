import { count, eq } from "drizzle-orm";

import { db } from "@/db";
import { architectures, runs } from "@/db/schema";
import { getCurrentUser, publicUser } from "@/lib/auth";
import { json, safeRoute } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return safeRoute(async () => {
    const user = await getCurrentUser();
    if (!user) return json({ user: null });

    const [machineRows, runRows] = await Promise.all([
      db.select({ value: count() }).from(architectures).where(eq(architectures.userId, user.id)),
      db.select({ value: count() }).from(runs).where(eq(runs.userId, user.id)),
    ]);

    return json({
      user: publicUser(user),
      stats: {
        architectures: machineRows[0]?.value ?? 0,
        runs: runRows[0]?.value ?? 0,
      },
    });
  });
}
