import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { architectures, components, couplers, runs, stars, users } from "@/db/schema";
import { getCurrentUser, requireUser } from "@/lib/auth";
import {
  ApiError,
  asBoolean,
  asNumber,
  asOptionalNumber,
  asOptionalString,
  asString,
  json,
  safeRoute,
} from "@/lib/http";
import { buildDefaultGraph, replaceGraph } from "@/lib/server/architectures";
import { summarise } from "@/lib/server/summarise";
import { MODALITIES, STATUSES, TOPOLOGIES } from "@/lib/types";

export const dynamic = "force-dynamic";

const MODALITY_VALUES = MODALITIES.map((m) => m.value);
const TOPOLOGY_VALUES = TOPOLOGIES.map((t) => t.value);
const STATUS_VALUES = STATUSES.map((s) => s.value);

export async function GET(req: Request) {
  return safeRoute(async () => {
    const url = new URL(req.url);
    const scope = url.searchParams.get("scope") ?? "mine";
    const viewer = await getCurrentUser();

    if (scope === "public" || scope === "starred") {
      const rows = scope === "starred"
        ? viewer
          ? await db
              .select({ architecture: architectures, owner: users })
              .from(stars)
              .innerJoin(architectures, eq(architectures.id, stars.architectureId))
              .innerJoin(users, eq(users.id, architectures.userId))
              .where(eq(stars.userId, viewer.id))
              .orderBy(desc(stars.createdAt))
              .limit(60)
          : []
        : await db
            .select({ architecture: architectures, owner: users })
            .from(architectures)
            .innerJoin(users, eq(users.id, architectures.userId))
            .where(eq(architectures.isPublic, true))
            .orderBy(desc(architectures.starCount), desc(architectures.updatedAt))
            .limit(60);

      const ids = rows.map((r) => r.architecture.id);
      const counts = await aggregateCounts(ids);
      const starredIds = new Set<string>();
      if (viewer && ids.length > 0) {
        const starred = await db
          .select({ architectureId: stars.architectureId })
          .from(stars)
          .where(and(eq(stars.userId, viewer.id), inArray(stars.architectureId, ids)));
        for (const row of starred) starredIds.add(row.architectureId);
      }

      return json({
        items: rows.map(({ architecture, owner }) =>
          summarise(architecture, owner, counts, viewer?.id ?? null, starredIds),
        ),
      });
    }

    if (!viewer) throw new ApiError(401, "Sign in to list your machines");
    const rows = await db
      .select({ architecture: architectures, owner: users })
      .from(architectures)
      .innerJoin(users, eq(users.id, architectures.userId))
      .where(eq(architectures.userId, viewer.id))
      .orderBy(desc(architectures.updatedAt))
      .limit(200);

    const ids = rows.map((r) => r.architecture.id);
    const counts = await aggregateCounts(ids);
    return json({
      items: rows.map(({ architecture, owner }) => summarise(architecture, owner, counts, viewer.id, new Set())),
    });
  });
}

export async function POST(req: Request) {
  return safeRoute(async () => {
    const user = await requireUser();
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const modality = String(body.modality ?? MODALITIES[0].value);
    if (!MODALITY_VALUES.includes(modality as (typeof MODALITY_VALUES)[number])) {
      throw new ApiError(400, "Unknown qubit modality");
    }
    const topology = String(body.topology ?? "grid");
    if (!TOPOLOGY_VALUES.includes(topology as (typeof TOPOLOGY_VALUES)[number])) {
      throw new ApiError(400, "Unknown coupler topology");
    }
    const status = String(body.status ?? "draft");
    if (!STATUS_VALUES.includes(status as (typeof STATUS_VALUES)[number])) {
      throw new ApiError(400, "Unknown build status");
    }

    const preset = MODALITIES.find((m) => m.value === modality) ?? MODALITIES[0];
    const qubitCount = Math.round(asNumber(body.qubitCount, "Qubit count", { min: 1, max: 64, fallback: preset.specs.qubitCount }));

    const name = asString(body.name, "Machine name", { min: 2, max: 80 });

    const [arch] = await db
      .insert(architectures)
      .values({
        userId: user.id,
        name,
        codename: asOptionalString(body.codename, 24).toUpperCase(),
        modality,
        topology,
        summary: asOptionalString(body.summary, 1200),
        status,
        qubitCount,
        coherenceT1Us: asOptionalNumber(body.coherenceT1Us, preset.specs.coherenceT1Us, { min: 0.001, max: 1e9 }),
        coherenceT2Us: asOptionalNumber(body.coherenceT2Us, preset.specs.coherenceT2Us, { min: 0.001, max: 1e9 }),
        oneQubitGateNs: asOptionalNumber(body.oneQubitGateNs, preset.specs.oneQubitGateNs, { min: 0.1, max: 1e7 }),
        twoQubitGateNs: asOptionalNumber(body.twoQubitGateNs, preset.specs.twoQubitGateNs, { min: 0.1, max: 1e8 }),
        oneQubitError: asOptionalNumber(body.oneQubitError, preset.specs.oneQubitError, { min: 0, max: 0.5 }),
        twoQubitError: asOptionalNumber(body.twoQubitError, preset.specs.twoQubitError, { min: 0, max: 0.5 }),
        readoutError: asOptionalNumber(body.readoutError, preset.specs.readoutError, { min: 0, max: 0.5 }),
        operatingTemperatureMk: asOptionalNumber(
          body.operatingTemperatureMk,
          preset.specs.operatingTemperatureMk,
          { min: 0.0001, max: 1e12 },
        ),
        budgetUsd: asOptionalNumber(body.budgetUsd, preset.specs.budgetUsd, { min: 0, max: 1e12 }),
        isPublic: asBoolean(body.isPublic, false),
      })
      .returning();

    const graph = buildDefaultGraph(topology, qubitCount, arch);
    await replaceGraph(arch.id, graph.qubits, graph.couplers);

    await db.insert(components).values({
      architectureId: arch.id,
      name: preset.value === "trapped-ion" ? "Ultra-high vacuum chamber" : "Dilution refrigerator insert",
      category: preset.value === "trapped-ion" || preset.value === "neutral-atom" ? "vacuum" : "cryostat",
      quantity: 1,
      unitCostUsd: Math.round(preset.specs.budgetUsd * 0.22),
      supplier: "",
      notes: `Seed subsystem for the ${preset.label.toLowerCase()} design.`,
      installed: false,
    });

    return json({ id: arch.id }, 201);
  });
}

async function aggregateCounts(ids: string[]) {
  const result: Record<
    string,
    { couplers: number; components: number; runs: number; bomTotal: number; bestFidelity: number }
  > = {};
  for (const id of ids) {
    result[id] = { couplers: 0, components: 0, runs: 0, bomTotal: 0, bestFidelity: 0 };
  }
  if (ids.length === 0) return result;

  const [couplerRows, componentRows, runRows] = await Promise.all([
    db
      .select({ id: couplers.architectureId, value: sql<number>`count(*)::int` })
      .from(couplers)
      .where(inArray(couplers.architectureId, ids))
      .groupBy(couplers.architectureId),
    db
      .select({
        id: components.architectureId,
        value: sql<number>`count(*)::int`,
        total: sql<number>`coalesce(sum(quantity * unit_cost_usd), 0)::float`,
      })
      .from(components)
      .where(inArray(components.architectureId, ids))
      .groupBy(components.architectureId),
    db
      .select({
        id: runs.architectureId,
        value: sql<number>`count(*)::int`,
        best: sql<number>`coalesce(max(noisy_fidelity), 0)::float`,
      })
      .from(runs)
      .where(inArray(runs.architectureId, ids))
      .groupBy(runs.architectureId),
  ]);

  for (const row of couplerRows) if (result[row.id]) result[row.id].couplers = row.value;
  for (const row of componentRows)
    if (result[row.id]) {
      result[row.id].components = row.value;
      result[row.id].bomTotal = row.total;
    }
  for (const row of runRows)
    if (result[row.id]) {
      result[row.id].runs = row.value;
      result[row.id].bestFidelity = row.best;
    }
  return result;
}
