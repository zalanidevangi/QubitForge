import { eq } from "drizzle-orm";

import { db } from "@/db";
import { architectures } from "@/db/schema";
import { getCurrentUser, requireUser } from "@/lib/auth";
import {
  ApiError,
  asBoolean,
  asOptionalNumber,
  asOptionalString,
  json,
  safeRoute,
} from "@/lib/http";
import {
  loadArchitecture,
  requireOwnedArchitecture,
  replaceGraph,
  buildDefaultGraph,
  resizeGraph,
  touch,
} from "@/lib/server/architectures";
import { MODALITIES, STATUSES, TOPOLOGIES } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const viewer = await getCurrentUser();
    const payload = await loadArchitecture(id, viewer, { includeRuns: true });
    if (!payload) throw new ApiError(404, "That machine does not exist or is private");
    return json({ architecture: payload });
  });
}

export async function PATCH(req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const user = await requireUser();
    const current = await requireOwnedArchitecture(id, user);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const patch: Record<string, unknown> = {};

    if (body.name !== undefined) {
      const name = asOptionalString(body.name, 80);
      if (name.length < 2) throw new ApiError(400, "Machine name must be at least 2 characters");
      patch.name = name;
    }
    if (body.codename !== undefined) patch.codename = asOptionalString(body.codename, 24).toUpperCase();
    if (body.summary !== undefined) patch.summary = asOptionalString(body.summary, 1200);
    if (body.modality !== undefined) {
      const modality = String(body.modality);
      if (!MODALITIES.some((m) => m.value === modality)) throw new ApiError(400, "Unknown qubit modality");
      patch.modality = modality;
    }
    if (body.topology !== undefined) {
      const topology = String(body.topology);
      if (!TOPOLOGIES.some((t) => t.value === topology)) throw new ApiError(400, "Unknown coupler topology");
      patch.topology = topology;
    }
    if (body.status !== undefined) {
      const status = String(body.status);
      if (!STATUSES.some((s) => s.value === status)) throw new ApiError(400, "Unknown build status");
      patch.status = status;
    }
    if (body.isPublic !== undefined) patch.isPublic = asBoolean(body.isPublic, current.isPublic);

    const numericFields: [string, number, number][] = [
      ["coherenceT1Us", 0.001, 1e9],
      ["coherenceT2Us", 0.001, 1e9],
      ["oneQubitGateNs", 0.1, 1e7],
      ["twoQubitGateNs", 0.1, 1e8],
      ["oneQubitError", 0, 0.5],
      ["twoQubitError", 0, 0.5],
      ["readoutError", 0, 0.5],
      ["operatingTemperatureMk", 0.0001, 1e12],
      ["budgetUsd", 0, 1e12],
    ];
    for (const [field, min, max] of numericFields) {
      if (body[field] === undefined) continue;
      const fallback = (current as unknown as Record<string, number>)[field] ?? min;
      patch[field] = asOptionalNumber(body[field], fallback, { min, max });
    }

    const nextTopology = (patch.topology as string | undefined) ?? current.topology;
    const nextQubitCount =
      body.qubitCount !== undefined
        ? Math.round(asOptionalNumber(body.qubitCount, current.qubitCount, { min: 1, max: 64 }))
        : current.qubitCount;

    if (body.qubitCount !== undefined && nextQubitCount !== current.qubitCount) {
      patch.qubitCount = nextQubitCount;
    }

    if (Object.keys(patch).length > 0) {
      await db.update(architectures).set(patch).where(eq(architectures.id, id));
    }

    const updated = (await db.select().from(architectures).where(eq(architectures.id, id)).limit(1))[0];
    const regenerate = asBoolean(body.regenerateGraph, false);

    if (regenerate || (body.qubitCount !== undefined && nextQubitCount !== current.qubitCount) || patch.topology) {
      if (regenerate || patch.topology) {
        const graph = buildDefaultGraph(nextTopology, nextQubitCount, updated);
        await replaceGraph(id, graph.qubits, graph.couplers);
      } else {
        await resizeGraph(id, nextQubitCount, nextTopology, updated);
      }
    }

    await touch(id);
    const payload = await loadArchitecture(id, user, { includeRuns: true });
    return json({ architecture: payload });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const user = await requireUser();
    await requireOwnedArchitecture(id, user);
    await db.delete(architectures).where(eq(architectures.id, id));
    return json({ ok: true, id });
  });
}
