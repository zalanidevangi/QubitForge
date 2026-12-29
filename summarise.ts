import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  architectures,
  components,
  couplers,
  runs,
  stars,
  users,
} from "@/db/schema";

export interface ArchitectureCounts {
  couplers: number;
  components: number;
  runs: number;
  bomTotal: number;
  bestFidelity: number;
}

export type CountsMap = Record<string, ArchitectureCounts>;

export type ArchitectureRow = typeof architectures.$inferSelect;
export type UserRow = typeof users.$inferSelect;

export const EMPTY_COUNTS: ArchitectureCounts = {
  couplers: 0,
  components: 0,
  runs: 0,
  bomTotal: 0,
  bestFidelity: 0,
};

export interface ArchitectureSummary {
  id: string;
  name: string;
  codename: string;
  modality: string;
  topology: string;
  summary: string;
  status: string;
  qubitCount: number;
  coherenceT1Us: number;
  coherenceT2Us: number;
  oneQubitGateNs: number;
  twoQubitGateNs: number;
  oneQubitError: number;
  twoQubitError: number;
  readoutError: number;
  operatingTemperatureMk: number;
  budgetUsd: number;
  starCount: number;
  isPublic: boolean;
  createdAt: string;
  updatedAt: string;
  ownerId: string;
  ownerName: string;
  isOwner: boolean;
  starred: boolean;
  couplerCount: number;
  componentCount: number;
  runCount: number;
  bomTotalUsd: number;
  bestFidelity: number;
}

export function summarise(
  architecture: ArchitectureRow,
  owner: UserRow,
  counts: CountsMap,
  viewerId: string | null,
  starredIds: Set<string>,
): ArchitectureSummary {
  const c = counts[architecture.id] ?? EMPTY_COUNTS;
  return {
    id: architecture.id,
    name: architecture.name,
    codename: architecture.codename,
    modality: architecture.modality,
    topology: architecture.topology,
    summary: architecture.summary,
    status: architecture.status,
    qubitCount: architecture.qubitCount,
    coherenceT1Us: architecture.coherenceT1Us,
    coherenceT2Us: architecture.coherenceT2Us,
    oneQubitGateNs: architecture.oneQubitGateNs,
    twoQubitGateNs: architecture.twoQubitGateNs,
    oneQubitError: architecture.oneQubitError,
    twoQubitError: architecture.twoQubitError,
    readoutError: architecture.readoutError,
    operatingTemperatureMk: architecture.operatingTemperatureMk,
    budgetUsd: architecture.budgetUsd,
    starCount: architecture.starCount,
    isPublic: architecture.isPublic,
    createdAt: architecture.createdAt.toISOString(),
    updatedAt: architecture.updatedAt.toISOString(),
    ownerId: owner.id,
    ownerName: owner.name,
    isOwner: viewerId === owner.id,
    starred: starredIds.has(architecture.id),
    couplerCount: c.couplers,
    componentCount: c.components,
    runCount: c.runs,
    bomTotalUsd: c.bomTotal,
    bestFidelity: c.bestFidelity,
  };
}

export async function aggregateCounts(ids: string[]): Promise<CountsMap> {
  const result: CountsMap = {};
  for (const id of ids) result[id] = { ...EMPTY_COUNTS };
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
  for (const row of componentRows) {
    if (!result[row.id]) continue;
    result[row.id].components = row.value;
    result[row.id].bomTotal = row.total;
  }
  for (const row of runRows) {
    if (!result[row.id]) continue;
    result[row.id].runs = row.value;
    result[row.id].bestFidelity = row.best;
  }
  return result;
}

export async function listPublicArchitectures(viewerId: string | null, limit = 60) {
  const rows = await db
    .select({ architecture: architectures, owner: users })
    .from(architectures)
    .innerJoin(users, eq(users.id, architectures.userId))
    .where(eq(architectures.isPublic, true))
    .orderBy(desc(architectures.starCount), desc(architectures.updatedAt))
    .limit(limit);

  const ids = rows.map((row) => row.architecture.id);
  const counts = await aggregateCounts(ids);

  let starredIds = new Set<string>();
  if (viewerId && ids.length > 0) {
    const starred = await db
      .select({ architectureId: stars.architectureId })
      .from(stars)
      .where(and(eq(stars.userId, viewerId), inArray(stars.architectureId, ids)));
    starredIds = new Set(starred.map((row) => row.architectureId));
  }

  return rows.map(({ architecture, owner }) => summarise(architecture, owner, counts, viewerId, starredIds));
}
