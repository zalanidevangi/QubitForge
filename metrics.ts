import type { Gate } from "./types";

export interface MetricsInput {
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
  couplerCount?: number;
  bomTotalUsd?: number;
  installedRatio?: number;
  runCount?: number;
}

export interface MachineMetrics {
  oneQubitFidelity: number;
  twoQubitFidelity: number;
  readoutFidelity: number;
  opsPerCoherence: number;
  quantumVolumeLog2: number;
  quantumVolumeLabel: string;
  logicalQubits: number;
  surfaceCodeDistance: number;
  targetCodeDistance: number;
  logicalErrorRate: number;
  physicalPerLogical: number;
  costPerLogicalQubit: number;
  controlChannels: number;
  cryoLoadUw: number;
  readinessScore: number;
  bomTotalUsd: number;
  budgetDelta: number;
  belowThreshold: boolean;
  grade: string;
  highlights: { label: string; value: string; tone: "good" | "warn" | "bad" | "neutral" }[];
}

export const SURFACE_CODE_THRESHOLD = 0.01;
export const TARGET_LOGICAL_ERROR = 1e-6;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** How deep a k x k random circuit can go before the model output falls under the 2/3 QV bar. */
export function estimateQuantumVolumeLog2(input: MetricsInput): number {
  const n = Math.max(1, Math.min(input.qubitCount, 20));
  let best = 0;
  for (let k = 1; k <= n; k += 1) {
    const depth = k;
    const oneQ = k * depth * input.oneQubitError;
    const twoQ = (k / 2) * depth * input.twoQubitError;
    const readout = k * input.readoutError;
    const wallNs = depth * (input.oneQubitGateNs + (k / 2 / Math.max(1, k)) * input.twoQubitGateNs);
    const decoherence = wallNs / Math.max(1e-6, input.coherenceT2Us * 1000);
    const success = Math.exp(-(oneQ + twoQ + readout + decoherence));
    if (success > 2 / 3) best = k;
    else break;
  }
  return best;
}

/**
 * Surface-code maths: the distance needed for a 1e-6 logical error rate, and the largest
 * distance that still yields at least one logical qubit on this register (the "practical" code).
 */
export function estimateErrorCorrection(input: MetricsInput) {
  const p = clamp(input.twoQubitError, 1e-9, 0.5);
  if (p >= SURFACE_CODE_THRESHOLD) {
    return {
      targetDistance: 0,
      practicalDistance: 0,
      physicalPerLogical: 0,
      logicalQubits: 0,
      logicalErrorRate: 0,
      belowThreshold: false,
    };
  }
  const k = Math.max(1, Math.ceil(Math.log(0.1 / TARGET_LOGICAL_ERROR) / Math.log(SURFACE_CODE_THRESHOLD / p)));
  const targetDistance = 2 * k - 1;
  const qubitsPerLogical = (d: number) => 2 * d * d - 1;

  let practicalDistance = 0;
  for (let d = targetDistance; d >= 3; d -= 2) {
    if (Math.floor(input.qubitCount / qubitsPerLogical(d)) >= 1) {
      practicalDistance = d;
      break;
    }
  }
  if (practicalDistance === 0 && input.qubitCount >= qubitsPerLogical(3)) practicalDistance = 3;

  const physicalPerLogical = practicalDistance > 0 ? qubitsPerLogical(practicalDistance) : 0;
  const logicalQubits = practicalDistance > 0 ? Math.floor(input.qubitCount / physicalPerLogical) : 0;
  const logicalErrorRate =
    practicalDistance > 0 ? 0.1 * Math.pow(p / SURFACE_CODE_THRESHOLD, (practicalDistance + 1) / 2) : p;

  return { targetDistance, practicalDistance, physicalPerLogical, logicalQubits, logicalErrorRate, belowThreshold: true };
}

/** Wall-clock duration (ns) of a gate list on this hardware, with a greedy qubit scheduler. */
export function estimateCircuitTimeNs(gates: Gate[], input: MetricsInput): number {
  const finishAt: number[] = new Array(Math.max(input.qubitCount, 1)).fill(0);
  for (const gate of gates) {
    const duration =
      gate.targets.length === 1
        ? input.oneQubitGateNs
        : gate.targets.length === 2
          ? input.twoQubitGateNs
          : input.twoQubitGateNs * 1.6;
    const start = gate.targets.reduce((acc, q) => Math.max(acc, finishAt[q] ?? 0), 0);
    for (const q of gate.targets) finishAt[q] = start + duration;
  }
  return finishAt.reduce((a, b) => Math.max(a, b), 0);
}

export function computeMetrics(input: MetricsInput): MachineMetrics {
  const qvLog2 = estimateQuantumVolumeLog2(input);
  const ec = estimateErrorCorrection(input);
  const opsPerCoherence = (input.coherenceT2Us * 1000) / Math.max(1e-6, input.twoQubitGateNs);
  const bomTotal = input.bomTotalUsd ?? 0;
  const installed = clamp(input.installedRatio ?? 0, 0, 1);

  const fidelityScore = clamp(
    (Math.log10(Math.max(1e-9, input.twoQubitError)) + 6) / 4,
    0,
    1,
  );
  const coherenceScore = clamp(Math.log10(Math.max(1, opsPerCoherence)) / 5, 0, 1);
  const scaleScore = clamp(Math.log10(Math.max(1, input.qubitCount)) / 2.2, 0, 1);
  const readoutScore = clamp((Math.log10(Math.max(1e-9, input.readoutError)) + 4) / 2.5, 0, 1);
  const qvScore = clamp(qvLog2 / 10, 0, 1);
  const buildScore = installed * 0.6 + clamp((input.runCount ?? 0) / 8, 0, 1) * 0.4;

  const readinessScore = Math.round(
    100 * (0.3 * fidelityScore + 0.2 * coherenceScore + 0.15 * scaleScore + 0.1 * readoutScore + 0.15 * qvScore + 0.1 * buildScore),
  );

  const grade =
    readinessScore >= 85 ? "S" : readinessScore >= 70 ? "A" : readinessScore >= 55 ? "B" : readinessScore >= 40 ? "C" : readinessScore >= 25 ? "D" : "F";

  const costPerLogicalQubit = ec.logicalQubits > 0 ? bomTotal / ec.logicalQubits : 0;

  return {
    oneQubitFidelity: 1 - input.oneQubitError,
    twoQubitFidelity: 1 - input.twoQubitError,
    readoutFidelity: 1 - input.readoutError,
    opsPerCoherence,
    quantumVolumeLog2: qvLog2,
    quantumVolumeLabel: qvLog2 > 0 ? `QV 2^${qvLog2}` : "below QV 2",
    logicalQubits: ec.logicalQubits,
    surfaceCodeDistance: ec.practicalDistance,
    targetCodeDistance: ec.targetDistance,
    logicalErrorRate: ec.logicalErrorRate,
    physicalPerLogical: Number.isFinite(ec.physicalPerLogical) ? ec.physicalPerLogical : 0,
    costPerLogicalQubit,
    controlChannels: Math.round(input.qubitCount * 2 + (input.couplerCount ?? 0)),
    cryoLoadUw: Math.round(input.qubitCount * 0.8 + (input.couplerCount ?? 0) * 0.25),
    readinessScore,
    bomTotalUsd: bomTotal,
    budgetDelta: input.budgetUsd - bomTotal,
    belowThreshold: ec.belowThreshold,
    grade,
    highlights: [
      {
        label: "Two-qubit fidelity",
        value: `${((1 - input.twoQubitError) * 100).toFixed(3)}%`,
        tone: input.twoQubitError < 0.005 ? "good" : input.twoQubitError < 0.02 ? "warn" : "bad",
      },
      {
        label: "Gate ops inside T₂",
        value: formatNumber(opsPerCoherence),
        tone: opsPerCoherence > 5_000 ? "good" : opsPerCoherence > 200 ? "warn" : "bad",
      },
      {
        label: "Quantum volume (est.)",
        value: qvLog2 > 0 ? `2^${qvLog2}` : "—",
        tone: qvLog2 >= 6 ? "good" : qvLog2 >= 3 ? "warn" : "bad",
      },
      {
        label: "Code distance (1e-6 target)",
        value: ec.belowThreshold ? `d = ${ec.targetDistance}` : "above threshold",
        tone: ec.belowThreshold ? (ec.targetDistance >= 15 ? "good" : "warn") : "bad",
      },
      {
        label: "Logical qubits at d = " + (ec.practicalDistance || "—"),
        value: ec.logicalQubits > 0 ? `${ec.logicalQubits} (${ec.physicalPerLogical} phys. each)` : "none yet",
        tone: ec.logicalQubits > 0 ? "good" : "warn",
      },
      {
        label: "Readout fidelity",
        value: `${((1 - input.readoutError) * 100).toFixed(2)}%`,
        tone: input.readoutError < 0.01 ? "good" : input.readoutError < 0.03 ? "warn" : "bad",
      },
    ],
  };
}

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "∞";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs < 1e-3 || abs >= 1e7)) return value.toExponential(digits);
  if (abs >= 1000) return value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  return value.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function formatPercent(value: number, digits = 3): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatDuration(ns: number): string {
  if (ns < 1e3) return `${formatNumber(ns, 1)} ns`;
  if (ns < 1e6) return `${formatNumber(ns / 1e3, 2)} µs`;
  if (ns < 1e9) return `${formatNumber(ns / 1e6, 2)} ms`;
  return `${formatNumber(ns / 1e9, 3)} s`;
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "$0";
  if (Math.abs(value) >= 1e6) return `$${formatNumber(value / 1e6, 2)}M`;
  if (Math.abs(value) >= 1e3) return `$${formatNumber(value / 1e3, 1)}k`;
  return `$${formatNumber(value, 0)}`;
}

export function formatSci(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "∞";
  if (value === 0) return "0";
  if (Math.abs(value) < 1e-3) return value.toExponential(digits);
  return formatNumber(value, digits);
}
