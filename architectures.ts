import { and, asc, desc, eq, gte } from "drizzle-orm";

import { db } from "@/db";
import {
  architectures,
  components,
  couplers,
  qubits,
  runs,
  stars,
  users,
  type Architecture,
  type Component,
  type Coupler,
  type Qubit,
  type Run,
  type User,
} from "@/db/schema";
import { ApiError } from "@/lib/http";
import { autoCouplers, autoLayout } from "@/lib/simulator";
import {
  GATE_LIBRARY,
  type ArchitectureWithRelations,
  type ComponentRow,
  type CouplerSpec,
  type Gate,
  type QubitSpec,
  type RunResult,
  type RunRow,
} from "@/lib/types";

const GATE_NAMES = new Set(GATE_LIBRARY.map((g) => g.name));

/** Deterministic per-qubit variation so generated registers look like real, slightly disordered hardware. */
function jitter(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export interface SpecSeed {
  coherenceT1Us: number;
  coherenceT2Us: number;
  oneQubitError: number;
  twoQubitError: number;
  readoutError: number;
}

export function buildDefaultGraph(
  topology: string,
  count: number,
  specs: SpecSeed,
): { qubits: QubitSpec[]; couplers: CouplerSpec[] } {
  const n = Math.max(1, Math.min(Math.round(count) || 1, 64));
  const positions = autoLayout(topology, n);
  const qubitList: QubitSpec[] = positions.map((point, i) => ({
    qubitIndex: i,
    label: `Q${i}`,
    x: point.x,
    y: point.y,
    frequencyGhz: Number((4.9 + (i % 9) * 0.13 + jitter(i) * 0.05).toFixed(3)),
    t1Us: Number((specs.coherenceT1Us * (0.85 + jitter(i + 11) * 0.3)).toFixed(2)),
    t2Us: Number((specs.coherenceT2Us * (0.85 + jitter(i + 23) * 0.3)).toFixed(2)),
    oneQubitError: Number((specs.oneQubitError * (0.8 + jitter(i + 37) * 0.5)).toFixed(6)),
    twoQubitError: Number((specs.twoQubitError * (0.8 + jitter(i + 51) * 0.5)).toFixed(6)),
    readoutError: Number((specs.readoutError * (0.8 + jitter(i + 67) * 0.5)).toFixed(6)),
    status: jitter(i + 91) > 0.93 ? "calibrating" : "online",
  }));

  const couplerList: CouplerSpec[] = autoCouplers(topology, n).map((link, i) => ({
    qubitA: link.qubitA,
    qubitB: link.qubitB,
    kind: link.kind,
    couplingMhz: Number((8 + jitter(i + 5) * 14).toFixed(2)),
    errorRate: Number((specs.twoQubitError * (0.75 + jitter(i + 13) * 0.6)).toFixed(6)),
  }));

  return { qubits: qubitList, couplers: couplerList };
}

export function parseGates(value: unknown): Gate[] {
  if (!Array.isArray(value)) return [];
  const gates: Gate[] = [];
  for (const raw of value.slice(0, 400)) {
    if (!raw || typeof raw !== "object") continue;
    const candidate = raw as Record<string, unknown>;
    const name = String(candidate.name ?? "").toLowerCase() as Gate["name"];
    if (!GATE_NAMES.has(name)) continue;
    const targets = Array.isArray(candidate.targets)
      ? candidate.targets.map((t) => Math.trunc(Number(t))).filter((t) => Number.isFinite(t))
      : [];
    if (targets.length === 0 || targets.length > 3) continue;
    const params = Array.isArray(candidate.params)
      ? candidate.params.map((p) => Number(p)).filter((p) => Number.isFinite(p))
      : [];
    gates.push({ name, targets, params });
  }
  return gates;
}

export function mapQubit(row: Qubit): QubitSpec {
  return {
    qubitIndex: row.qubitIndex,
    label: row.label,
    x: row.x,
    y: row.y,
    frequencyGhz: row.frequencyGhz,
    t1Us: row.t1Us,
    t2Us: row.t2Us,
    oneQubitError: row.oneQubitError,
    twoQubitError: row.twoQubitError,
    readoutError: row.readoutError,
    status: row.status,
  };
}

export function mapCoupler(row: Coupler): CouplerSpec {
  return {
    qubitA: row.qubitA,
    qubitB: row.qubitB,
    kind: row.kind,
    couplingMhz: row.couplingMhz,
    errorRate: row.errorRate,
  };
}

export function mapComponent(row: Component): ComponentRow {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    quantity: row.quantity,
    unitCostUsd: row.unitCostUsd,
    supplier: row.supplier,
    notes: row.notes,
    installed: row.installed,
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapRun(row: Run): RunRow {
  return {
    id: row.id,
    name: row.name,
    circuit: parseGates(row.circuit) as Gate[],
    shots: row.shots,
    qubitsUsed: row.qubitsUsed,
    depth: row.depth,
    gateCount: row.gateCount,
    status: row.status,
    results: (row.results as RunResult | null) ?? null,
    idealFidelity: row.idealFidelity,
    noisyFidelity: row.noisyFidelity,
    durationMs: row.durationMs,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function touch(architectureId: string) {
  await db.update(architectures).set({ updatedAt: new Date() }).where(eq(architectures.id, architectureId));
}

export async function replaceGraph(
  architectureId: string,
  nextQubits: QubitSpec[],
  nextCouplers: CouplerSpec[],
) {
  await db.delete(couplers).where(eq(couplers.architectureId, architectureId));
  await db.delete(qubits).where(eq(qubits.architectureId, architectureId));

  const ordered = nextQubits
    .slice(0, 64)
    .map((q, i) => ({ ...q, qubitIndex: i }))
    .map((q) => ({
      architectureId,
      qubitIndex: q.qubitIndex,
      label: q.label || `Q${q.qubitIndex}`,
      x: q.x,
      y: q.y,
      frequencyGhz: q.frequencyGhz,
      t1Us: q.t1Us,
      t2Us: q.t2Us,
      oneQubitError: q.oneQubitError,
      twoQubitError: q.twoQubitError,
      readoutError: q.readoutError,
      status: q.status,
    }));
  if (ordered.length > 0) await db.insert(qubits).values(ordered);

  const maxIndex = ordered.length - 1;
  const seen = new Set<string>();
  const links = nextCouplers
    .filter((c) => c.qubitA >= 0 && c.qubitB >= 0 && c.qubitA <= maxIndex && c.qubitB <= maxIndex && c.qubitA !== c.qubitB)
    .map((c) => ({ ...c, qubitA: Math.min(c.qubitA, c.qubitB), qubitB: Math.max(c.qubitA, c.qubitB) }))
    .filter((c) => {
      const key = `${c.qubitA}:${c.qubitB}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 1000)
    .map((c) => ({
      architectureId,
      qubitA: c.qubitA,
      qubitB: c.qubitB,
      kind: c.kind || "fixed",
      couplingMhz: c.couplingMhz,
      errorRate: c.errorRate,
    }));
  if (links.length > 0) await db.insert(couplers).values(links);

  await db
    .update(architectures)
    .set({ qubitCount: ordered.length, updatedAt: new Date() })
    .where(eq(architectures.id, architectureId));
}

export async function loadArchitecture(
  id: string,
  viewer: User | null,
  options: { includeRuns?: boolean } = {},
): Promise<ArchitectureWithRelations | null> {
  const archRows = await db
    .select({ architecture: architectures, owner: users })
    .from(architectures)
    .innerJoin(users, eq(users.id, architectures.userId))
    .where(eq(architectures.id, id))
    .limit(1);
  if (archRows.length === 0) return null;

  const { architecture, owner } = archRows[0];
  const isOwner = viewer?.id === architecture.userId;
  if (!isOwner && !architecture.isPublic) return null;

  const [qubitRows, couplerRows, componentRows] = await Promise.all([
    db.select().from(qubits).where(eq(qubits.architectureId, id)).orderBy(asc(qubits.qubitIndex)),
    db.select().from(couplers).where(eq(couplers.architectureId, id)),
    db.select().from(components).where(eq(components.architectureId, id)).orderBy(asc(components.createdAt)),
  ]);

  let runRows: Run[] = [];
  if (options.includeRuns !== false) {
    runRows = await db.select().from(runs).where(eq(runs.architectureId, id)).orderBy(desc(runs.createdAt)).limit(40);
  }

  let starred = false;
  if (viewer && !isOwner) {
    const starRows = await db
      .select()
      .from(stars)
      .where(and(eq(stars.architectureId, id), eq(stars.userId, viewer.id)))
      .limit(1);
    starred = starRows.length > 0;
  }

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
    ownerName: owner.name,
    ownerEmail: isOwner ? owner.email : "",
    ownerId: owner.id,
    qubits: qubitRows.map(mapQubit),
    couplers: couplerRows.map(mapCoupler),
    components: componentRows.map(mapComponent),
    runs: runRows.map(mapRun),
    isOwner,
    starred: false,
  };
}

export async function requireOwnedArchitecture(id: string, user: User): Promise<Architecture> {
  const rows = await db.select().from(architectures).where(eq(architectures.id, id)).limit(1);
  if (rows.length === 0) throw new ApiError(404, "That machine does not exist");
  if (rows[0].userId !== user.id) throw new ApiError(403, "You can only modify your own machines");
  return rows[0];
}

export async function requireArchitectureRow(id: string): Promise<Architecture> {
  const rows = await db.select().from(architectures).where(eq(architectures.id, id)).limit(1);
  if (rows.length === 0) throw new ApiError(404, "That machine does not exist");
  return rows[0];
}

/** Grow or trim the physical register without throwing away hand-placed qubits. */
export async function resizeGraph(
  architectureId: string,
  newCount: number,
  topology: string,
  specs: SpecSeed,
) {
  const target = Math.max(1, Math.min(Math.round(newCount) || 1, 64));
  const existing = await db
    .select()
    .from(qubits)
    .where(eq(qubits.architectureId, architectureId))
    .orderBy(asc(qubits.qubitIndex));

  const syncCount = async () => {
    await db
      .update(architectures)
      .set({ qubitCount: target, updatedAt: new Date() })
      .where(eq(architectures.id, architectureId));
  };

  if (existing.length === target) {
    await syncCount();
    return;
  }

  if (existing.length < target) {
    const positions = autoLayout(topology, target);
    const additions = positions.slice(existing.length, target).map((point, offset) => {
      const i = existing.length + offset;
      return {
        architectureId,
        qubitIndex: i,
        label: `Q${i}`,
        x: point.x,
        y: point.y,
        frequencyGhz: Number((4.9 + (i % 9) * 0.13 + jitter(i) * 0.05).toFixed(3)),
        t1Us: Number((specs.coherenceT1Us * (0.85 + jitter(i + 11) * 0.3)).toFixed(2)),
        t2Us: Number((specs.coherenceT2Us * (0.85 + jitter(i + 23) * 0.3)).toFixed(2)),
        oneQubitError: Number((specs.oneQubitError * (0.8 + jitter(i + 37) * 0.5)).toFixed(6)),
        twoQubitError: Number((specs.twoQubitError * (0.8 + jitter(i + 51) * 0.5)).toFixed(6)),
        readoutError: Number((specs.readoutError * (0.8 + jitter(i + 67) * 0.5)).toFixed(6)),
        status: "calibrating",
      };
    });
    if (additions.length > 0) await db.insert(qubits).values(additions);

    const existingLinks = await db.select().from(couplers).where(eq(couplers.architectureId, architectureId));
    const seen = new Set(existingLinks.map((l) => `${Math.min(l.qubitA, l.qubitB)}:${Math.max(l.qubitA, l.qubitB)}`));
    const additions2 = autoCouplers(topology, target)
      .map((link) => ({
        qubitA: Math.min(link.qubitA, link.qubitB),
        qubitB: Math.max(link.qubitA, link.qubitB),
        kind: link.kind,
      }))
      .filter((link) => link.qubitA >= existing.length || link.qubitB >= existing.length)
      .filter((link) => {
        const key = `${link.qubitA}:${link.qubitB}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((link, i) => ({
        architectureId,
        qubitA: link.qubitA,
        qubitB: link.qubitB,
        kind: link.kind,
        couplingMhz: Number((8 + jitter(i + 5) * 14).toFixed(2)),
        errorRate: Number((specs.twoQubitError * (0.75 + jitter(i + 13) * 0.6)).toFixed(6)),
      }));
    if (additions2.length > 0) await db.insert(couplers).values(additions2);
    await syncCount();
    return;
  }

  await db.delete(couplers).where(and(eq(couplers.architectureId, architectureId), gte(couplers.qubitA, target)));
  await db.delete(couplers).where(and(eq(couplers.architectureId, architectureId), gte(couplers.qubitB, target)));
  await db.delete(qubits).where(and(eq(qubits.architectureId, architectureId), gte(qubits.qubitIndex, target)));
  await syncCount();
}
