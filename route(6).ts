import { requireUser } from "@/lib/auth";
import { ApiError, asOptionalNumber, asOptionalString, json, safeRoute } from "@/lib/http";
import { requireOwnedArchitecture, replaceGraph, touch } from "@/lib/server/architectures";
import { COUPLER_KINDS, QUBIT_STATUSES } from "@/lib/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const KINDS = new Set(COUPLER_KINDS.map((k) => k.value));
const STATUSES = new Set(QUBIT_STATUSES.map((s) => s.value));

export async function PUT(req: Request, { params }: Params) {
  return safeRoute(async () => {
    const { id } = await params;
    const user = await requireUser();
    const architecture = await requireOwnedArchitecture(id, user);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    const rawQubits = Array.isArray(body.qubits) ? body.qubits : [];
    if (rawQubits.length === 0) throw new ApiError(400, "A quantum computer needs at least one qubit");
    if (rawQubits.length > 64) throw new ApiError(400, "The canvas register is capped at 64 qubits");

    const nextQubits = rawQubits.map((raw, index) => {
      const q = (raw ?? {}) as Record<string, unknown>;
      const status = String(q.status ?? "online");
      return {
        qubitIndex: index,
        label: asOptionalString(q.label, 12) || `Q${index}`,
        x: asOptionalNumber(q.x, 50, { min: -20, max: 120 }),
        y: asOptionalNumber(q.y, 50, { min: -20, max: 120 }),
        frequencyGhz: asOptionalNumber(q.frequencyGhz, 5 + index * 0.1, { min: 0.01, max: 500 }),
        t1Us: asOptionalNumber(q.t1Us, architecture.coherenceT1Us, { min: 0.0001, max: 1e9 }),
        t2Us: asOptionalNumber(q.t2Us, architecture.coherenceT2Us, { min: 0.0001, max: 1e9 }),
        oneQubitError: asOptionalNumber(q.oneQubitError, architecture.oneQubitError, { min: 0, max: 0.5 }),
        twoQubitError: asOptionalNumber(q.twoQubitError, architecture.twoQubitError, { min: 0, max: 0.5 }),
        readoutError: asOptionalNumber(q.readoutError, architecture.readoutError, { min: 0, max: 0.5 }),
        status: STATUSES.has(status as never) ? status : "online",
      };
    });

    const rawCouplers = Array.isArray(body.couplers) ? body.couplers : [];
    const nextCouplers = rawCouplers.slice(0, 1000).map((raw) => {
      const link = (raw ?? {}) as Record<string, unknown>;
      const kind = String(link.kind ?? "fixed");
      return {
        qubitA: Math.trunc(asOptionalNumber(link.qubitA, 0, { min: 0, max: 63 })),
        qubitB: Math.trunc(asOptionalNumber(link.qubitB, 1, { min: 0, max: 63 })),
        kind: KINDS.has(kind as never) ? kind : "fixed",
        couplingMhz: asOptionalNumber(link.couplingMhz, 12, { min: 0, max: 1000 }),
        errorRate: asOptionalNumber(link.errorRate, architecture.twoQubitError, { min: 0, max: 0.5 }),
      };
    });

    await replaceGraph(id, nextQubits, nextCouplers);
    await touch(id);

    return json({ ok: true, qubitCount: nextQubits.length, couplerCount: nextCouplers.length });
  });
}
