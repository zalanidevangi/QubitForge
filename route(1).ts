import { eq, like, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { architectures, components, runs, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { ApiError, json, safeRoute } from "@/lib/http";
import { buildDefaultGraph, parseGates, replaceGraph } from "@/lib/server/architectures";
import { simulateCircuit } from "@/lib/simulator";
import { CIRCUIT_PRESETS, MODALITIES } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Optional demo-data loader. Disabled unless ENABLE_SEED_ROUTE="true" is set in the
 * environment, so a production deployment on Vercel never exposes it by accident.
 * Idempotent: re-running replaces the previous demo rows.
 */

const DEMO_PASSWORD = "quantum-demo";

interface SeedMachine {
  name: string;
  codename: string;
  modality: string;
  topology: string;
  status: string;
  qubitCount: number;
  summary: string;
  budgetScale: number;
  parts: { name: string; category: string; quantity: number; unitCostUsd: number; supplier: string; notes: string; installed: boolean }[];
  experiments: { preset: number; name: string; shots: number; notes: string }[];
  tune?: Record<string, number>;
}

const RESEARCHERS: {
  name: string;
  email: string;
  title: string;
  machines: SeedMachine[];
}[] = [
  {
    name: "Dr. Amara Osei",
    email: "demo@qubitforge.lab",
    title: "Independent superconducting-circuit researcher",
    machines: [
      {
        name: "Helios-24 Heavy-Hex",
        codename: "QF-HEL24",
        modality: "superconducting",
        topology: "heavy-hex",
        status: "running",
        qubitCount: 24,
        summary:
          "A 24-transmon heavy-hex lattice on sapphire with tunable couplers. Built to rehearse distance-3 surface-code patches before scaling the fridge to 49 qubits.",
        budgetScale: 1.35,
        tune: { twoQubitError: 0.0042, readoutError: 0.009, coherenceT2Us: 95, twoQubitGateNs: 280 },
        parts: [
          { name: "Dilution refrigerator, 400 µW @ 100 mK", category: "cryostat", quantity: 1, unitCostUsd: 1_340_000, supplier: "Bluefors XLD", notes: "Base temperature 10 mK, six still stages.", installed: true },
          { name: "24-qubit heavy-hex transmon chip", category: "qubit-chip", quantity: 1, unitCostUsd: 265_000, supplier: "In-house e-beam fab", notes: "Tantalum junctions, frequency-collision aware placement.", installed: true },
          { name: "Tunable coupler control lines", category: "wiring", quantity: 33, unitCostUsd: 1_450, supplier: "Coax GmbH", notes: "Stainless semi-rigid, 0.141 inch, attenuated at each stage.", installed: true },
          { name: "Arbitrary waveform generator rack", category: "control", quantity: 6, unitCostUsd: 68_000, supplier: "Zurich Instruments SHFQC", notes: "8 channels each, phase-coherent triggering.", installed: true },
          { name: "Cryogenic HEMT amplifier chain", category: "readout", quantity: 4, unitCostUsd: 43_500, supplier: "Low Noise Factory", notes: "4 K HEMT, ~1.5 dB noise figure.", installed: false },
          { name: "Pulse-level calibration suite", category: "software", quantity: 1, unitCostUsd: 24_000, supplier: "Internal", notes: "Randomised benchmarking, DRAG tuning, resonator spectroscopy.", installed: true },
        ],
        experiments: [
          { preset: 0, name: "GHZ across the lattice", shots: 8192, notes: "Post-coupler recalibration, fridge at 11 mK." },
          { preset: 2, name: "QFT ladder, 6 qubits", shots: 4096, notes: "Phase kicks compiled to RZ virtual-Z." },
          { preset: 5, name: "Clifford soup stress test", shots: 2048, notes: "Used for randomised benchmarking estimates." },
        ],
      },
      {
        name: "Ytterbium Ladder",
        codename: "QF-YB8",
        modality: "trapped-ion",
        topology: "linear",
        status: "calibrating",
        qubitCount: 8,
        summary:
          "Eight ¹⁷⁴Yb⁺ ions in a surface-electrode Paul trap with all-to-all Molmer-Sorensen coupling. Slow gates, excellent fidelity, ideal for algorithm rehearsal.",
        budgetScale: 1.1,
        tune: { twoQubitError: 0.0016, oneQubitError: 0.00008, readoutError: 0.0035 },
        parts: [
          { name: "Ultra-high vacuum chamber", category: "vacuum", quantity: 1, unitCostUsd: 310_000, supplier: "MDC Vacuum", notes: "10⁻¹¹ mbar, viewports for 355 nm and 935 nm.", installed: true },
          { name: "Surface-electrode ion trap chip", category: "qubit-chip", quantity: 2, unitCostUsd: 88_000, supplier: "Sandia-style fab run", notes: "One spare kept for trap-loading failures.", installed: true },
          { name: "355 nm mode-locked Raman laser", category: "laser", quantity: 1, unitCostUsd: 210_000, supplier: "Coherent", notes: "Pulse width 10 ps, repetition 80 MHz.", installed: true },
          { name: "EMCCD state-detection camera", category: "readout", quantity: 1, unitCostUsd: 46_000, supplier: "Teledyne Princeton", notes: "99.65% single-shot readout fidelity.", installed: true },
          { name: "FPGA real-time sequencer", category: "control", quantity: 1, unitCostUsd: 32_000, supplier: "Internal", notes: "Feedback latency under 10 µs.", installed: false },
        ],
        experiments: [
          { preset: 3, name: "Grover, one iteration", shots: 4096, notes: "Oracle marks |11⟩ on the first two ions." },
          { preset: 1, name: "Bell pair verification", shots: 2048, notes: "Baseline entanglement check after trap bake-out." },
        ],
      },
      {
        name: "Rydberg Tessera",
        codename: "QF-RYD16",
        modality: "neutral-atom",
        topology: "grid",
        status: "assembling",
        qubitCount: 16,
        summary:
          "Sixteen strontium atoms in a 4×4 tweezer array. Rearrangeable geometry makes it a good sandbox for analogue simulation before digital gate sets are calibrated.",
        budgetScale: 0.95,
        tune: { twoQubitError: 0.0085, readoutError: 0.018 },
        parts: [
          { name: "813 nm optical tweezer SLM", category: "laser", quantity: 1, unitCostUsd: 175_000, supplier: "Meadowlark", notes: "Phase-only, 512×512, traps spaced 4 µm.", installed: true },
          { name: "Ultra-high vacuum science chamber", category: "vacuum", quantity: 1, unitCostUsd: 198_000, supplier: "Custom", notes: "Strontium dispenser plus Zeeman slower.", installed: true },
          { name: "461 nm + 316 nm Rydberg laser system", category: "laser", quantity: 1, unitCostUsd: 420_000, supplier: "Toptica", notes: "Linewidth below 100 kHz at 461 nm.", installed: false },
          { name: "sCMOS atom imaging camera", category: "readout", quantity: 2, unitCostUsd: 38_000, supplier: "Hamamatsu", notes: "Single-atom resolved fluorescence detection.", installed: true },
          { name: "Tweezer AOD deflector pair", category: "other", quantity: 1, unitCostUsd: 52_000, supplier: "AA Optoelectronic", notes: "Enables mid-experiment atom rearrangement.", installed: false },
        ],
        experiments: [{ preset: 5, name: "Random Clifford layers", shots: 2048, notes: "Early gate calibration, blockade strength still being tuned." }],
      },
    ],
  },
  {
    name: "Kenji Watanabe",
    email: "kenji@qubitforge.lab",
    title: "Photonic quantum engineering, hobbyist lab",
    machines: [
      {
        name: "Interferometer Mk II",
        codename: "QF-PHO6",
        modality: "photonic",
        topology: "all-to-all",
        status: "draft",
        qubitCount: 6,
        summary:
          "A six-mode fused-fibre interferometer with probabilistic CZ gates. Room-temperature operation, loss-dominated noise budget, honest about its limits.",
        budgetScale: 1.0,
        tune: { twoQubitError: 0.026, readoutError: 0.031 },
        parts: [
          { name: "Fused-fibre 6×6 beam splitter mesh", category: "other", quantity: 1, unitCostUsd: 96_000, supplier: "University workshop", notes: "Thermo-optic phase shifters on each arm.", installed: true },
          { name: "Heralded single-photon source", category: "laser", quantity: 2, unitCostUsd: 145_000, supplier: "Quandela-style SPDC", notes: "Pair generation at 810/1550 nm.", installed: true },
          { name: "Superconducting nanowire detectors", category: "readout", quantity: 4, unitCostUsd: 62_000, supplier: "SingleQuantum", notes: "92% system efficiency, 30 ps jitter.", installed: false },
          { name: "Cryostat for SNSPD array", category: "cryostat", quantity: 1, unitCostUsd: 84_000, supplier: "Cryomech", notes: "Closed-cycle 4 K, detector stage only.", installed: true },
        ],
        experiments: [{ preset: 4, name: "Teleportation rehearsal", shots: 2048, notes: "Post-selected on successful heralding." }],
      },
    ],
  },
];

export async function POST() {
  return safeRoute(async () => {
    if (process.env.ENABLE_SEED_ROUTE !== "true") {
      throw new ApiError(404, "Demo seeding is disabled. Set ENABLE_SEED_ROUTE=true to enable it.");
    }

    const emails = RESEARCHERS.map((researcher) => researcher.email);
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(or(...emails.map((email) => eq(users.email, email))));
    for (const row of existing) await db.delete(users).where(eq(users.id, row.id));

    const passwordHash = hashPassword(DEMO_PASSWORD);
    const created: { researcher: string; email: string; machines: string[] }[] = [];

    for (const researcher of RESEARCHERS) {
      const [user] = await db
        .insert(users)
        .values({ name: researcher.name, email: researcher.email, passwordHash, title: researcher.title })
        .returning();

      const machineNames: string[] = [];

      for (const design of researcher.machines) {
        const preset = MODALITIES.find((m) => m.value === design.modality) ?? MODALITIES[0];
        const specs = { ...preset.specs, qubitCount: design.qubitCount, budgetUsd: preset.specs.budgetUsd * design.budgetScale };
        const tuned = { ...specs, ...(design.tune ?? {}) };

        const [arch] = await db
          .insert(architectures)
          .values({
            userId: user.id,
            name: design.name,
            codename: design.codename,
            modality: design.modality,
            topology: design.topology,
            summary: design.summary,
            status: design.status,
            qubitCount: design.qubitCount,
            coherenceT1Us: tuned.coherenceT1Us,
            coherenceT2Us: tuned.coherenceT2Us,
            oneQubitGateNs: tuned.oneQubitGateNs,
            twoQubitGateNs: tuned.twoQubitGateNs,
            oneQubitError: tuned.oneQubitError,
            twoQubitError: tuned.twoQubitError,
            readoutError: tuned.readoutError,
            operatingTemperatureMk: tuned.operatingTemperatureMk,
            budgetUsd: Math.round(tuned.budgetUsd),
            isPublic: true,
          })
          .returning();

        const graph = buildDefaultGraph(design.topology, design.qubitCount, arch);
        await replaceGraph(arch.id, graph.qubits, graph.couplers);

        await db.insert(components).values(
          design.parts.map((part) => ({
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

        for (const experiment of design.experiments) {
          const gates = parseGates(CIRCUIT_PRESETS[experiment.preset].build(design.qubitCount));
          const result = simulateCircuit({
            gates,
            numQubits: arch.qubitCount,
            shots: experiment.shots,
            specs: arch,
            couplers: graph.couplers,
          });
          await db.insert(runs).values({
            architectureId: arch.id,
            userId: user.id,
            name: experiment.name,
            circuit: gates,
            shots: result.shots,
            qubitsUsed: result.qubitsUsed,
            depth: result.depth,
            gateCount: result.gateCount,
            status: "completed",
            results: result,
            idealFidelity: result.idealFidelity,
            noisyFidelity: result.noisyFidelity,
            durationMs: 8 + Math.round(Math.random() * 20),
            notes: experiment.notes,
          });
        }

        machineNames.push(design.name);
      }

      created.push({ researcher: researcher.name, email: researcher.email, machines: machineNames });
    }

    const totals = await db
      .select({ machines: sql<number>`count(*)::int` })
      .from(architectures)
      .where(like(architectures.codename, "QF-%"));

    return json({
      ok: true,
      password: DEMO_PASSWORD,
      researchers: created,
      demoMachines: totals[0]?.machines ?? 0,
    });
  });
}
