import { eq } from "drizzle-orm";

import { db } from "@/db";
import { architectures, components, runs, users } from "@/db/schema";
import { createSession, hashPassword, publicUser } from "@/lib/auth";
import { ApiError, asString, assertEmail, assertPassword, json, safeRoute } from "@/lib/http";
import { buildDefaultGraph, parseGates, replaceGraph } from "@/lib/server/architectures";
import { simulateCircuit } from "@/lib/simulator";
import { MODALITIES } from "@/lib/types";

export const dynamic = "force-dynamic";

const STARTER_COMPONENTS = [
  {
    name: "Dilution refrigerator (dry, 400 µW @ 100 mK)",
    category: "cryostat",
    quantity: 1,
    unitCostUsd: 1_250_000,
    supplier: "Bluefors XLD series",
    notes: "Base temperature 10 mK, four still stages, room-temperature inserts for 96 RF lines.",
    installed: true,
  },
  {
    name: "Transmon qubit chip, 5-qubit lattice",
    category: "qubit-chip",
    quantity: 1,
    unitCostUsd: 180_000,
    supplier: "In-house e-beam fab",
    notes: "Tantalum junctions on sapphire, frequency-collision aware placement.",
    installed: true,
  },
  {
    name: "Arbitrary waveform generator rack",
    category: "control",
    quantity: 4,
    unitCostUsd: 62_000,
    supplier: "Keysight / Zurich Instruments",
    notes: "8 channels each, 1 GSa/s, phase-coherent triggering.",
    installed: false,
  },
  {
    name: "Cryogenic HEMT amplifier chain",
    category: "readout",
    quantity: 2,
    unitCostUsd: 41_000,
    supplier: "Low Noise Factory",
    notes: "4 K HEMT plus room-temperature amplifier, ~1.5 dB noise figure.",
    installed: false,
  },
];

export async function POST(req: Request) {
  return safeRoute(async () => {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const name = asString(body.name, "Name", { min: 2, max: 80 });
    const email = assertEmail(body.email);
    const password = assertPassword(body.password);

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) throw new ApiError(409, "An account with that email already exists");

    const [user] = await db
      .insert(users)
      .values({ name, email, passwordHash: hashPassword(password) })
      .returning();

    await createSession(user.id);

    // Onboarding: hand every new researcher a working starter bench.
    const modality = MODALITIES[0];
    const [arch] = await db
      .insert(architectures)
      .values({
        userId: user.id,
        name: "Starter Bench",
        codename: "QF-001",
        modality: modality.value,
        topology: "grid",
        summary:
          "A five-qubit superconducting bench generated for you. Tune the specs, rewire the register, then run circuits on it.",
        status: "calibrating",
        qubitCount: modality.specs.qubitCount,
        coherenceT1Us: modality.specs.coherenceT1Us,
        coherenceT2Us: modality.specs.coherenceT2Us,
        oneQubitGateNs: modality.specs.oneQubitGateNs,
        twoQubitGateNs: modality.specs.twoQubitGateNs,
        oneQubitError: modality.specs.oneQubitError,
        twoQubitError: modality.specs.twoQubitError,
        readoutError: modality.specs.readoutError,
        operatingTemperatureMk: modality.specs.operatingTemperatureMk,
        budgetUsd: modality.specs.budgetUsd,
        isPublic: false,
      })
      .returning();

    const graph = buildDefaultGraph(arch.topology, arch.qubitCount, arch);
    await replaceGraph(arch.id, graph.qubits, graph.couplers);

    await db.insert(components).values(
      STARTER_COMPONENTS.map((part) => ({
        architectureId: arch.id,
        name: part.name,
        category: part.category,
        quantity: part.quantity,
        unitCostUsd: part.unitCostUsd,
        supplier: part.supplier,
        notes: part.notes,
        installed: part.installed,
      })),
    );

    const gates = parseGates([
      { name: "h", targets: [0] },
      { name: "cx", targets: [0, 1] },
      { name: "cx", targets: [1, 2] },
    ]);
    const result = simulateCircuit({
      gates,
      numQubits: arch.qubitCount,
      shots: 4096,
      specs: arch,
      couplers: graph.couplers,
    });
    await db.insert(runs).values({
      architectureId: arch.id,
      userId: user.id,
      name: "Onboarding GHZ",
      circuit: gates,
      shots: result.shots,
      qubitsUsed: result.qubitsUsed,
      depth: result.depth,
      gateCount: result.gateCount,
      status: "completed",
      results: result,
      idealFidelity: result.idealFidelity,
      noisyFidelity: result.noisyFidelity,
      durationMs: 12,
      notes: "Auto-generated cat state to show what the simulator reports.",
    });

    return json({ user: publicUser(user), architectureId: arch.id }, 201);
  });
}
