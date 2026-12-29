import { desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { couplers, runs } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { asBoolean, asOptionalNumber, asOptionalString, asString, json, safeRoute } from "@/lib/http";
import { mapCoupler, mapRun, requireOwnedArchitecture, parseGates, touch } from "@/lib/server/architectures";
import { simulateCircuit } from "@/lib/simulator";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const user = await requireUser();
    await requireOwnedArchitecture(id, user);
    const rows = await db.select().from(runs).where(eq(runs.architectureId, id)).orderBy(desc(runs.createdAt)).limit(60);
    return json({ runs: rows.map(mapRun) });
  });
}

export async function POST(req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const user = await requireUser();
    const architecture = await requireOwnedArchitecture(id, user);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const circuit = parseGates(body.circuit);
    const shots = Math.round(asOptionalNumber(body.shots, 4096, { min: 1, max: 100000 }));
    const persist = asBoolean(body.persist, true);
    const name = body.name !== undefined ? asString(body.name, "Run name", { min: 2, max: 80 }) : "Untitled run";

    const linkRows = await db.select().from(couplers).where(eq(couplers.architectureId, id));
    const graphCouplers = linkRows.map(mapCoupler);

    const started = Date.now();
    const result = simulateCircuit({
      gates: circuit,
      numQubits: architecture.qubitCount,
      shots,
      specs: architecture,
      couplers: graphCouplers,
    });
    const durationMs = Date.now() - started;

    if (!persist) return json({ run: null, result, durationMs });

    const [row] = await db
      .insert(runs)
      .values({
        architectureId: id,
        userId: user.id,
        name,
        circuit,
        shots: result.shots,
        qubitsUsed: result.qubitsUsed,
        depth: result.depth,
        gateCount: result.gateCount,
        status: result.gateCount === 0 ? "empty" : "completed",
        results: result,
        idealFidelity: result.idealFidelity,
        noisyFidelity: result.noisyFidelity,
        durationMs,
        notes: asOptionalString(body.notes, 600),
      })
      .returning();

    await touch(id);
    return json({ run: mapRun(row), result, durationMs }, 201);
  });
}
