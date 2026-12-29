import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { architectures, stars } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, json, safeRoute } from "@/lib/http";
import { requireArchitectureRow } from "@/lib/server/architectures";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const user = await requireUser();
    const architecture = await requireArchitectureRow(id);

    if (!architecture.isPublic) throw new ApiError(403, "Only public machines can be starred");
    if (architecture.userId === user.id) throw new ApiError(400, "You cannot star your own machine");

    const existing = await db
      .select()
      .from(stars)
      .where(and(eq(stars.architectureId, id), eq(stars.userId, user.id)))
      .limit(1);

    const starred = existing.length === 0;
    if (starred) {
      await db.insert(stars).values({ architectureId: id, userId: user.id });
    } else {
      await db.delete(stars).where(and(eq(stars.architectureId, id), eq(stars.userId, user.id)));
    }

    const [updated] = await db
      .update(architectures)
      .set({ starCount: sql`greatest(0, ${architectures.starCount} + ${starred ? 1 : -1})` })
      .where(eq(architectures.id, id))
      .returning({ starCount: architectures.starCount });

    return json({ starred, starCount: updated.starCount });
  });
}
