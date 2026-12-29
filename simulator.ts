import { estimateCircuitTimeNs } from "./metrics";
import type { CouplerSpec, Gate, GateName, RunResult } from "./types";

export const MAX_SIM_QUBITS = 12;
const INV_SQRT2 = 1 / Math.sqrt(2);

export interface SimSpecs {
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
}

export interface SimulateOptions {
  gates: Gate[];
  numQubits: number;
  shots: number;
  specs: SimSpecs;
  couplers?: CouplerSpec[];
}

/** Row-major complex matrix, flattened as [re, im] pairs. */
type Matrix = number[];

const mat1 = (a: [number, number], b: [number, number], cc: [number, number], d: [number, number]): Matrix => [
  a[0], a[1], b[0], b[1],
  cc[0], cc[1], d[0], d[1],
];

/** Two-qubit matrix in basis order |00>, |01>, |10>, |11> given as complex rows/cols. */
const mat2 = (rows: [number, number][][]): Matrix => {
  const out: number[] = new Array(32).fill(0);
  for (let r = 0; r < 4; r += 1) {
    for (let k = 0; k < 4; k += 1) {
      const [re, im] = rows[r][k];
      out[r * 8 + k * 2] = re;
      out[r * 8 + k * 2 + 1] = im;
    }
  }
  return out;
};

const zero: [number, number] = [0, 0];
const one: [number, number] = [1, 0];

const GATES_1Q: Record<string, Matrix> = {
  h: mat1([INV_SQRT2, 0], [INV_SQRT2, 0], [INV_SQRT2, 0], [-INV_SQRT2, 0]),
  x: mat1(zero, one, one, zero),
  y: mat1(zero, [0, -1], [0, 1], zero),
  z: mat1(one, zero, zero, [-1, 0]),
  s: mat1(one, zero, zero, [0, 1]),
  sdg: mat1(one, zero, zero, [0, -1]),
  t: mat1(one, zero, zero, [INV_SQRT2, INV_SQRT2]),
  tdg: mat1(one, zero, zero, [INV_SQRT2, -INV_SQRT2]),
};

const CX: Matrix = mat2([
  [one, zero, zero, zero],
  [zero, one, zero, zero],
  [zero, zero, zero, one],
  [zero, zero, one, zero],
]);

const CY: Matrix = mat2([
  [one, zero, zero, zero],
  [zero, one, zero, zero],
  [zero, zero, zero, [0, -1]],
  [zero, zero, [0, 1], zero],
]);

const CZ: Matrix = mat2([
  [one, zero, zero, zero],
  [zero, one, zero, zero],
  [zero, zero, one, zero],
  [zero, zero, zero, [-1, 0]],
]);

const SWAP: Matrix = mat2([
  [one, zero, zero, zero],
  [zero, zero, one, zero],
  [zero, one, zero, zero],
  [zero, zero, zero, one],
]);

export function gateArity(name: GateName): number {
  if (name === "ccx") return 3;
  if (name === "cx" || name === "cy" || name === "cz" || name === "swap") return 2;
  return 1;
}

function matrixFor(gate: Gate): Matrix | null {
  if (gate.targets.length === 2) {
    switch (gate.name) {
      case "cx":
        return CX;
      case "cy":
        return CY;
      case "cz":
        return CZ;
      case "swap":
        return SWAP;
      default:
        return null;
    }
  }
  if (gate.name === "rx" || gate.name === "ry" || gate.name === "rz") {
    const theta = Number.isFinite(gate.params?.[0]) ? (gate.params?.[0] as number) : 0;
    const cos = Math.cos(theta / 2);
    const sin = Math.sin(theta / 2);
    if (gate.name === "rx") return mat1([cos, 0], [0, -sin], [0, -sin], [cos, 0]);
    if (gate.name === "ry") return mat1([cos, 0], [-sin, 0], [sin, 0], [cos, 0]);
    return mat1([cos, -sin], zero, zero, [cos, sin]);
  }
  return GATES_1Q[gate.name] ?? null;
}

export function circuitDepth(gates: Gate[], numQubits: number): number {
  const layerOf = new Array(Math.max(numQubits, 1)).fill(0);
  for (const gate of gates) {
    const start = gate.targets.reduce((acc, q) => Math.max(acc, layerOf[q] ?? 0), 0);
    for (const q of gate.targets) layerOf[q] = start + 1;
  }
  return layerOf.reduce((a: number, b: number) => Math.max(a, b), 0);
}

function adjacency(numQubits: number, couplers: CouplerSpec[]): Map<number, number[]> {
  const map = new Map<number, number[]>();
  for (let i = 0; i < numQubits; i += 1) map.set(i, []);
  for (const coupler of couplers) {
    if (coupler.qubitA < 0 || coupler.qubitB < 0) continue;
    if (coupler.qubitA >= numQubits || coupler.qubitB >= numQubits) continue;
    if (coupler.qubitA === coupler.qubitB) continue;
    map.get(coupler.qubitA)?.push(coupler.qubitB);
    map.get(coupler.qubitB)?.push(coupler.qubitA);
  }
  return map;
}

function bfsDistance(numQubits: number, map: Map<number, number[]>, from: number, to: number): number {
  if (from === to) return 0;
  const dist = new Array(numQubits).fill(-1);
  dist[from] = 0;
  const queue = [from];
  while (queue.length) {
    const current = queue.shift() as number;
    for (const next of map.get(current) ?? []) {
      if (dist[next] === -1) {
        dist[next] = dist[current] + 1;
        if (next === to) return dist[next];
        queue.push(next);
      }
    }
  }
  return -1;
}

interface State {
  re: Float64Array;
  im: Float64Array;
}

function applyOne(state: State, numQubits: number, qubit: number, m: Matrix) {
  const bit = 1 << (numQubits - 1 - qubit);
  const size = 1 << numQubits;
  for (let i = 0; i < size; i += 1) {
    if (i & bit) continue;
    const j = i | bit;
    const ar = state.re[i];
    const ai = state.im[i];
    const br = state.re[j];
    const bi = state.im[j];
    state.re[i] = m[0] * ar - m[1] * ai + m[2] * br - m[3] * bi;
    state.im[i] = m[0] * ai + m[1] * ar + m[2] * bi + m[3] * br;
    state.re[j] = m[4] * ar - m[5] * ai + m[6] * br - m[7] * bi;
    state.im[j] = m[4] * ai + m[5] * ar + m[6] * bi + m[7] * br;
  }
}

function applyTwo(state: State, numQubits: number, q0: number, q1: number, m: Matrix) {
  const b0 = 1 << (numQubits - 1 - q0);
  const b1 = 1 << (numQubits - 1 - q1);
  const size = 1 << numQubits;
  for (let i = 0; i < size; i += 1) {
    if (i & b0 || i & b1) continue;
    const idx = [i, i | b1, i | b0, i | b0 | b1];
    const re = [state.re[idx[0]], state.re[idx[1]], state.re[idx[2]], state.re[idx[3]]];
    const im = [state.im[idx[0]], state.im[idx[1]], state.im[idx[2]], state.im[idx[3]]];
    for (let r = 0; r < 4; r += 1) {
      let accRe = 0;
      let accIm = 0;
      for (let k = 0; k < 4; k += 1) {
        const mre = m[r * 8 + k * 2];
        const mim = m[r * 8 + k * 2 + 1];
        accRe += mre * re[k] - mim * im[k];
        accIm += mre * im[k] + mim * re[k];
      }
      state.re[idx[r]] = accRe;
      state.im[idx[r]] = accIm;
    }
  }
}

function applyToffoli(state: State, numQubits: number, targets: number[]) {
  const [c1, c2, t] = targets;
  const b1 = 1 << (numQubits - 1 - c1);
  const b2 = 1 << (numQubits - 1 - c2);
  const bt = 1 << (numQubits - 1 - t);
  const size = 1 << numQubits;
  for (let i = 0; i < size; i += 1) {
    if ((i & b1) === 0 || (i & b2) === 0) continue;
    if (i & bt) continue;
    const j = i | bt;
    const re = state.re[i];
    const im = state.im[i];
    state.re[i] = state.re[j];
    state.im[i] = state.im[j];
    state.re[j] = re;
    state.im[j] = im;
  }
}

export function simulateCircuit(options: SimulateOptions): RunResult {
  const warnings: string[] = [];
  const requestedQubits = Math.max(1, Math.trunc(options.numQubits) || 1);
  const numQubits = Math.min(requestedQubits, MAX_SIM_QUBITS);
  if (requestedQubits > MAX_SIM_QUBITS) {
    warnings.push(
      `Register truncated to ${MAX_SIM_QUBITS} qubits — a full statevector simulation of ${requestedQubits} qubits needs 2^${requestedQubits} complex amplitudes.`,
    );
  }

  const valid: Gate[] = [];
  for (const gate of options.gates ?? []) {
    const arity = gateArity(gate.name);
    const targets = (gate.targets ?? []).map((t) => Math.trunc(Number(t)));
    if (targets.length !== arity || targets.some((t) => Number.isNaN(t))) {
      warnings.push(`Skipped ${String(gate.name).toUpperCase()}: expected ${arity} target qubit(s), received ${targets.length}.`);
      continue;
    }
    if (targets.some((t) => t < 0 || t >= numQubits)) {
      warnings.push(`Skipped ${String(gate.name).toUpperCase()}: target qubit outside the simulated register.`);
      continue;
    }
    if (new Set(targets).size !== targets.length) {
      warnings.push(`Skipped ${String(gate.name).toUpperCase()}: repeated target qubit.`);
      continue;
    }
    valid.push({ name: gate.name, targets, params: gate.params ?? [] });
  }

  const size = 1 << numQubits;
  const state: State = { re: new Float64Array(size), im: new Float64Array(size) };
  state.re[0] = 1;

  let oneQubitGates = 0;
  let twoQubitGates = 0;
  let threeQubitGates = 0;

  for (const gate of valid) {
    if (gate.name === "ccx") {
      applyToffoli(state, numQubits, gate.targets);
      threeQubitGates += 1;
      continue;
    }
    const matrix = matrixFor(gate);
    if (!matrix) {
      warnings.push(`Unknown gate "${gate.name}" — skipped.`);
      continue;
    }
    if (gate.targets.length === 1) {
      applyOne(state, numQubits, gate.targets[0], matrix);
      oneQubitGates += 1;
    } else {
      applyTwo(state, numQubits, gate.targets[0], gate.targets[1], matrix);
      twoQubitGates += 1;
    }
  }

  const ideal = new Float64Array(size);
  for (let i = 0; i < size; i += 1) ideal[i] = state.re[i] * state.re[i] + state.im[i] * state.im[i];

  // --- Connectivity & transpilation overhead ---------------------------------
  const couplers = options.couplers ?? [];
  let swapOverhead = 0;
  let unreachable = 0;
  if (couplers.length > 0) {
    const map = adjacency(numQubits, couplers);
    for (const gate of valid) {
      if (gate.targets.length !== 2) continue;
      const [a, b] = gate.targets;
      if ((map.get(a) ?? []).includes(b)) continue;
      const distance = bfsDistance(numQubits, map, a, b);
      if (distance < 0) unreachable += 1;
      else swapOverhead += 2 * (distance - 1);
    }
    if (swapOverhead > 0) {
      warnings.push(
        `Transpiler would insert ${swapOverhead} SWAP gate(s): some entangling gates act on qubits that are not physically coupled.`,
      );
    }
    if (unreachable > 0) {
      warnings.push(`${unreachable} entangling gate(s) reach a disconnected island of the coupler graph.`);
    }
  } else {
    warnings.push("No couplers defined on the layout — assuming ideal all-to-all connectivity.");
  }

  // --- Noise model ------------------------------------------------------------
  const specs = options.specs;
  const effectiveTwoQubit = twoQubitGates + swapOverhead + threeQubitGates * 3;
  const gateSurvival =
    Math.pow(Math.max(0, 1 - specs.oneQubitError), oneQubitGates + threeQubitGates) *
    Math.pow(Math.max(0, 1 - specs.twoQubitError), effectiveTwoQubit) *
    Math.pow(Math.max(0, 1 - specs.readoutError), numQubits);

  const durationNs =
    estimateCircuitTimeNs(valid, { ...specs, qubitCount: numQubits }) + swapOverhead * specs.twoQubitGateNs;
  const t2Ns = Math.max(1e-6, specs.coherenceT2Us * 1000);
  const coherenceFactor = Math.exp(-durationNs / t2Ns);
  const noiseSurvival = gateSurvival * coherenceFactor;

  const noisy = new Float64Array(size);
  const uniform = 1 / size;
  for (let i = 0; i < size; i += 1) noisy[i] = noiseSurvival * ideal[i] + (1 - noiseSurvival) * uniform;

  let fidelitySum = 0;
  let entropy = 0;
  for (let i = 0; i < size; i += 1) {
    fidelitySum += Math.sqrt(Math.max(0, ideal[i]) * Math.max(0, noisy[i]));
    if (noisy[i] > 1e-15) entropy -= noisy[i] * Math.log2(noisy[i]);
  }

  // --- Measurement sampling ----------------------------------------------------
  const shots = Math.max(1, Math.min(Math.trunc(options.shots) || 1024, 100_000));
  const counts = new Array<number>(size).fill(0);
  const cumulative = new Float64Array(size);
  let running = 0;
  for (let i = 0; i < size; i += 1) {
    running += noisy[i];
    cumulative[i] = running;
  }
  for (let s = 0; s < shots; s += 1) {
    const r = Math.random();
    let lo = 0;
    let hi = size - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    counts[lo] += 1;
  }

  const toBitstring = (index: number) => index.toString(2).padStart(numQubits, "0");
  const ranked = Array.from({ length: size }, (_, i) => i).sort((a, b) => noisy[b] - noisy[a] || a - b);
  const shown = ranked.slice(0, Math.min(size, 64));

  return {
    qubitsUsed: numQubits,
    depth: circuitDepth(valid, numQubits),
    gateCount: valid.length,
    oneQubitGates,
    twoQubitGates: twoQubitGates + swapOverhead,
    threeQubitGates,
    durationNs,
    shots,
    noiseSurvival,
    coherenceFactor,
    idealFidelity: gateSurvival,
    noisyFidelity: fidelitySum * fidelitySum,
    entropy,
    probabilities: shown.map((i) => ({
      bitstring: toBitstring(i),
      ideal: ideal[i],
      noisy: noisy[i],
      counts: counts[i],
    })),
    topOutcomes: ranked.slice(0, Math.min(8, size)).map((i) => ({
      bitstring: toBitstring(i),
      ideal: ideal[i],
      noisy: noisy[i],
      counts: counts[i],
    })),
    warnings,
  };
}

/** Evenly spaced lattice positions used when auto-generating a register layout. */
export function autoLayout(topology: string, count: number): { x: number; y: number }[] {
  const n = Math.max(1, Math.min(count, 64));
  const points: { x: number; y: number }[] = [];
  if (topology === "linear") {
    for (let i = 0; i < n; i += 1) points.push({ x: 8 + i * (84 / Math.max(n - 1, 1)), y: 50 });
    return points;
  }
  if (topology === "ring" || topology === "star") {
    if (topology === "star") {
      points.push({ x: 50, y: 50 });
      for (let i = 1; i < n; i += 1) {
        const angle = ((i - 1) / Math.max(n - 1, 1)) * Math.PI * 2;
        points.push({ x: 50 + 36 * Math.cos(angle), y: 50 + 36 * Math.sin(angle) });
      }
      return points;
    }
    for (let i = 0; i < n; i += 1) {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      points.push({ x: 50 + 36 * Math.cos(angle), y: 50 + 36 * Math.sin(angle) });
    }
    return points;
  }
  if (topology === "all-to-all") {
    for (let i = 0; i < n; i += 1) {
      const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      points.push({ x: 50 + 34 * Math.cos(angle), y: 50 + 34 * Math.sin(angle) });
    }
    return points;
  }
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  for (let i = 0; i < n; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const offsetX = topology === "heavy-hex" && row % 2 === 1 ? (80 / cols) * 0.5 : 0;
    points.push({
      x: 12 + col * (76 / Math.max(cols - 1 || 1, 1)) + offsetX,
      y: rows === 1 ? 50 : 14 + row * (72 / Math.max(rows - 1, 1)),
    });
  }
  return points;
}

/** Default coupler list for a topology, given a qubit count. */
export function autoCouplers(topology: string, count: number): { qubitA: number; qubitB: number; kind: string }[] {
  const n = Math.max(1, Math.min(count, 64));
  const links: { qubitA: number; qubitB: number; kind: string }[] = [];
  const kindFor = topology === "photonic" ? "photonic-link" : topology === "neutral-atom" ? "rydberg" : topology === "trapped-ion" ? "resonator" : "fixed";
  if (n < 2) return links;
  if (topology === "linear") {
    for (let i = 0; i < n - 1; i += 1) links.push({ qubitA: i, qubitB: i + 1, kind: kindFor });
    return links;
  }
  if (topology === "ring") {
    for (let i = 0; i < n; i += 1) links.push({ qubitA: i, qubitB: (i + 1) % n, kind: kindFor });
    return links;
  }
  if (topology === "star") {
    for (let i = 1; i < n; i += 1) links.push({ qubitA: 0, qubitB: i, kind: kindFor });
    return links;
  }
  if (topology === "all-to-all") {
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) links.push({ qubitA: i, qubitB: j, kind: kindFor });
    return links;
  }
  const cols = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    if (col + 1 < cols && i + 1 < n) links.push({ qubitA: i, qubitB: i + 1, kind: kindFor });
    const below = i + cols;
    if (below < n) {
      if (topology === "heavy-hex" && (row + col) % 2 === 1) continue;
      links.push({ qubitA: i, qubitB: below, kind: kindFor });
    }
  }
  return links;
}
