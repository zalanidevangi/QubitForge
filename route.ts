import { eq } from "drizzle-orm";

import { db } from "@/db";
import { runs } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, asOptionalString, json, safeRoute } from "@/lib/http";
import { mapRun, requireOwnedArchitecture, touch } from "@/lib/server/architectures";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ runId: string }> };

async function loadOwned(runId: string) {
  const user = await requireUser();
  const rows = await db.select().from(runs).where(eq(runs.id, runId)).limit(1);
  const run = rows[0];
  if (!run) throw new ApiError(404, "That run does not exist");
  await requireOwnedArchitecture(run.architectureId, user);
  return run;
}

export async function PATCH(req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { runId } = await params;
    const run = await loadOwned(runId);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = asOptionalString(body.name, 80);
      if (name.length < 2) throw new ApiError(400, "Run name must be at least 2 characters");
      patch.name = name;
    }
    if (body.notes !== undefined) patch.notes = asOptionalString(body.notes, 600);

    if (Object.keys(patch).length > 0) await db.update(runs).set(patch).where(eq(runs.id, runId));
    await touch(run.architectureId);
    const updated = await db.select().from(runs).where(eq(runs.id, runId)).limit(1);
    return json({ run: mapRun(updated[0]) });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { runId } = await params;
    const run = await loadOwned(runId);
    await db.delete(runs).where(eq(runs.id, runId));
    await touch(run.architectureId);
    return json({ ok: true, id: runId });
  });
}
