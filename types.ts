export type Modality =
  | "superconducting"
  | "trapped-ion"
  | "neutral-atom"
  | "photonic"
  | "silicon-spin"
  | "topological";

export type ArchitectureStatus = "draft" | "assembling" | "calibrating" | "running" | "retired";

export type GateName =
  | "h"
  | "x"
  | "y"
  | "z"
  | "s"
  | "sdg"
  | "t"
  | "tdg"
  | "rx"
  | "ry"
  | "rz"
  | "cx"
  | "cy"
  | "cz"
  | "swap"
  | "ccx";

export interface Gate {
  name: GateName;
  targets: number[];
  params?: number[];
}

export interface QubitSpec {
  qubitIndex: number;
  label: string;
  x: number;
  y: number;
  frequencyGhz: number;
  t1Us: number;
  t2Us: number;
  oneQubitError: number;
  twoQubitError: number;
  readoutError: number;
  status: string;
}

export interface CouplerSpec {
  qubitA: number;
  qubitB: number;
  kind: string;
  couplingMhz: number;
  errorRate: number;
}

export interface Outcome {
  bitstring: string;
  ideal: number;
  noisy: number;
  counts: number;
}

export interface RunResult {
  qubitsUsed: number;
  depth: number;
  gateCount: number;
  oneQubitGates: number;
  twoQubitGates: number;
  threeQubitGates: number;
  durationNs: number;
  shots: number;
  noiseSurvival: number;
  coherenceFactor: number;
  idealFidelity: number;
  noisyFidelity: number;
  entropy: number;
  probabilities: { bitstring: string; ideal: number; noisy: number; counts: number }[];
  topOutcomes: Outcome[];
  warnings: string[];
}

export interface ArchitectureSpecs {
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

export interface ArchitectureWithRelations {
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
  ownerName: string;
  ownerEmail: string;
  ownerId: string;
  qubits: QubitSpec[];
  couplers: CouplerSpec[];
  components: ComponentRow[];
  runs: RunRow[];
  isOwner: boolean;
  starred: boolean;
}

export interface ComponentRow {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unitCostUsd: number;
  supplier: string;
  notes: string;
  installed: boolean;
  createdAt: string;
}

export interface RunRow {
  id: string;
  name: string;
  circuit: Gate[];
  shots: number;
  qubitsUsed: number;
  depth: number;
  gateCount: number;
  status: string;
  results: RunResult | null;
  idealFidelity: number;
  noisyFidelity: number;
  durationMs: number;
  notes: string;
  createdAt: string;
}

export const MODALITIES: {
  value: Modality;
  label: string;
  blurb: string;
  specs: ArchitectureSpecs;
  accent: string;
}[] = [
  {
    value: "superconducting",
    label: "Superconducting transmon",
    blurb: "Josephson junction qubits milled on sapphire, driven by microwave pulses inside a dilution refrigerator.",
    accent: "#22d3ee",
    specs: {
      qubitCount: 5,
      coherenceT1Us: 85,
      coherenceT2Us: 60,
      oneQubitGateNs: 35,
      twoQubitGateNs: 320,
      oneQubitError: 0.0005,
      twoQubitError: 0.006,
      readoutError: 0.012,
      operatingTemperatureMk: 15,
      budgetUsd: 4_200_000,
    },
  },
  {
    value: "trapped-ion",
    label: "Trapped ion chain",
    blurb: "Ytterbium or calcium ions held in a Paul trap, entangled with Raman beams. Slow gates, superb fidelity.",
    accent: "#a78bfa",
    specs: {
      qubitCount: 5,
      coherenceT1Us: 600_000,
      coherenceT2Us: 400_000,
      oneQubitGateNs: 1_000,
      twoQubitGateNs: 200_000,
      oneQubitError: 0.0001,
      twoQubitError: 0.002,
      readoutError: 0.004,
      operatingTemperatureMk: 1_000_000,
      budgetUsd: 2_800_000,
    },
  },
  {
    value: "neutral-atom",
    label: "Neutral atom array",
    blurb: "Rydberg atoms in optical tweezers. Rearrangeable geometry and naturally large registers.",
    accent: "#f472b6",
    specs: {
      qubitCount: 5,
      coherenceT1Us: 2_000,
      coherenceT2Us: 900,
      oneQubitGateNs: 400,
      twoQubitGateNs: 2_500,
      oneQubitError: 0.001,
      twoQubitError: 0.01,
      readoutError: 0.02,
      operatingTemperatureMk: 0.0001,
      budgetUsd: 1_900_000,
    },
  },
  {
    value: "photonic",
    label: "Photonic / linear optical",
    blurb: "Single photons in interferometers. Room temperature operation, probabilistic entangling gates.",
    accent: "#fbbf24",
    specs: {
      qubitCount: 5,
      coherenceT1Us: 50,
      coherenceT2Us: 40,
      oneQubitGateNs: 5,
      twoQubitGateNs: 25,
      oneQubitError: 0.002,
      twoQubitError: 0.03,
      readoutError: 0.03,
      operatingTemperatureMk: 293_000_000,
      budgetUsd: 1_400_000,
    },
  },
  {
    value: "silicon-spin",
    label: "Silicon spin qubit",
    blurb: "Single electron spins in CMOS-compatible quantum dots. Tiny footprints, dense integration.",
    accent: "#34d399",
    specs: {
      qubitCount: 5,
      coherenceT1Us: 12_000,
      coherenceT2Us: 500,
      oneQubitGateNs: 20,
      twoQubitGateNs: 200,
      oneQubitError: 0.0008,
      twoQubitError: 0.011,
      readoutError: 0.015,
      operatingTemperatureMk: 100,
      budgetUsd: 950_000,
    },
  },
  {
    value: "topological",
    label: "Topological / Majorana",
    blurb: "Non-abelian anyons braided in hybrid nanowires. Experimental, but hardware-protected from noise.",
    accent: "#60a5fa",
    specs: {
      qubitCount: 5,
      coherenceT1Us: 300,
      coherenceT2Us: 280,
      oneQubitGateNs: 60,
      twoQubitGateNs: 900,
      oneQubitError: 0.00005,
      twoQubitError: 0.0009,
      readoutError: 0.008,
      operatingTemperatureMk: 30,
      budgetUsd: 6_500_000,
    },
  },
];

export const TOPOLOGIES = [
  { value: "grid", label: "Square grid", hint: "Nearest-neighbour couplers on a 2D lattice" },
  { value: "heavy-hex", label: "Heavy-hex", hint: "Reduced-frequency-collision lattice" },
  { value: "linear", label: "Linear chain", hint: "Ion-trap style all-in-a-row coupling" },
  { value: "ring", label: "Ring", hint: "Closed loop of couplers" },
  { value: "all-to-all", label: "All-to-all", hint: "Every qubit coupled to every other" },
  { value: "star", label: "Star / bus", hint: "One central coupler qubit fans out" },
  { value: "custom", label: "Custom canvas", hint: "Hand-placed qubits and couplers" },
] as const;

export const STATUSES: { value: ArchitectureStatus; label: string; color: string }[] = [
  { value: "draft", label: "Draft", color: "#94a3b8" },
  { value: "assembling", label: "Assembling", color: "#fbbf24" },
  { value: "calibrating", label: "Calibrating", color: "#a78bfa" },
  { value: "running", label: "Running experiments", color: "#34d399" },
  { value: "retired", label: "Retired", color: "#f87171" },
];

export const COMPONENT_CATEGORIES = [
  { value: "qubit-chip", label: "Qubit chip / register" },
  { value: "cryostat", label: "Cryostat & cooling" },
  { value: "control", label: "Control electronics" },
  { value: "readout", label: "Readout chain" },
  { value: "wiring", label: "Wiring & RF" },
  { value: "laser", label: "Lasers & optics" },
  { value: "vacuum", label: "Vacuum system" },
  { value: "software", label: "Software & compute" },
  { value: "other", label: "Other" },
] as const;

export const COUPLER_KINDS = [
  { value: "fixed", label: "Fixed coupler" },
  { value: "tunable", label: "Tunable coupler" },
  { value: "resonator", label: "Bus resonator" },
  { value: "photonic-link", label: "Photonic link" },
  { value: "rydberg", label: "Rydberg blockade" },
] as const;

export const QUBIT_STATUSES = [
  { value: "online", label: "Online", color: "#34d399" },
  { value: "calibrating", label: "Calibrating", color: "#a78bfa" },
  { value: "idle", label: "Idle", color: "#94a3b8" },
  { value: "faulty", label: "Faulty", color: "#f87171" },
] as const;

export const GATE_LIBRARY: { name: GateName; label: string; qubits: number; params?: string[]; kind: string }[] = [
  { name: "h", label: "H", qubits: 1, kind: "Single qubit" },
  { name: "x", label: "X", qubits: 1, kind: "Single qubit" },
  { name: "y", label: "Y", qubits: 1, kind: "Single qubit" },
  { name: "z", label: "Z", qubits: 1, kind: "Single qubit" },
  { name: "s", label: "S", qubits: 1, kind: "Single qubit" },
  { name: "sdg", label: "S†", qubits: 1, kind: "Single qubit" },
  { name: "t", label: "T", qubits: 1, kind: "Single qubit" },
  { name: "tdg", label: "T†", qubits: 1, kind: "Single qubit" },
  { name: "rx", label: "RX", qubits: 1, params: ["θ"], kind: "Rotation" },
  { name: "ry", label: "RY", qubits: 1, params: ["θ"], kind: "Rotation" },
  { name: "rz", label: "RZ", qubits: 1, params: ["θ"], kind: "Rotation" },
  { name: "cx", label: "CNOT", qubits: 2, kind: "Two qubit" },
  { name: "cy", label: "CY", qubits: 2, kind: "Two qubit" },
  { name: "cz", label: "CZ", qubits: 2, kind: "Two qubit" },
  { name: "swap", label: "SWAP", qubits: 2, kind: "Two qubit" },
  { name: "ccx", label: "Toffoli", qubits: 3, kind: "Multi qubit" },
];

export const CIRCUIT_PRESETS: { name: string; description: string; build: (n: number) => Gate[] }[] = [
  {
    name: "GHZ state",
    description: "Maximally entangled cat state across the register",
    build: (n) => {
      const gates: Gate[] = [{ name: "h", targets: [0] }];
      for (let i = 0; i < Math.min(n - 1, 11); i += 1) gates.push({ name: "cx", targets: [i, i + 1] });
      return gates;
    },
  },
  {
    name: "Bell pair",
    description: "The canonical two-qubit entangled state",
    build: () => [
      { name: "h", targets: [0] },
      { name: "cx", targets: [0, 1] },
    ],
  },
  {
    name: "Quantum Fourier transform",
    description: "QFT ladder with Hadamards and controlled phase kicks",
    build: (n) => {
      const q = Math.min(n, 6);
      const gates: Gate[] = [];
      for (let i = 0; i < q; i += 1) {
        gates.push({ name: "h", targets: [i] });
        for (let j = i + 1; j < q; j += 1) {
          gates.push({ name: "rz", targets: [j], params: [Math.PI / 2 ** (j - i)] });
          gates.push({ name: "cx", targets: [j, i] });
          gates.push({ name: "rz", targets: [j], params: [-Math.PI / 2 ** (j - i)] });
          gates.push({ name: "cx", targets: [j, i] });
        }
      }
      return gates;
    },
  },
  {
    name: "Grover search (2 qubit)",
    description: "One amplitude-amplification iteration",
    build: () => [
      { name: "h", targets: [0] },
      { name: "h", targets: [1] },
      { name: "cz", targets: [0, 1] },
      { name: "h", targets: [0] },
      { name: "x", targets: [0] },
      { name: "h", targets: [1] },
      { name: "x", targets: [1] },
      { name: "cz", targets: [0, 1] },
      { name: "x", targets: [0] },
      { name: "h", targets: [0] },
      { name: "x", targets: [1] },
      { name: "h", targets: [1] },
    ],
  },
  {
    name: "Teleportation",
    description: "Move a state from q0 to q2 using a Bell pair",
    build: (n) => [
      { name: "ry", targets: [0], params: [1.1] },
      { name: "h", targets: [1] },
      { name: "cx", targets: [1, 2] },
      { name: "cx", targets: [0, 1] },
      { name: "h", targets: [0] },
      { name: "cx", targets: [1, Math.min(2, Math.max(0, n - 1))] },
      { name: "cz", targets: [0, Math.min(2, Math.max(0, n - 1))] },
    ],
  },
  {
    name: "Random Clifford soup",
    description: "Stress test: pseudo-random single and two-qubit layers",
    build: (n) => {
      const q = Math.min(n, 8);
      const gates: Gate[] = [];
      let seed = 1337;
      const rand = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      for (let layer = 0; layer < 4; layer += 1) {
        for (let i = 0; i < q; i += 1) {
          const pick = (["h", "s", "x", "t"] as GateName[])[Math.floor(rand() * 4)];
          gates.push({ name: pick, targets: [i] });
        }
        for (let i = 0; i + 1 < q; i += 2) gates.push({ name: "cx", targets: [i, i + 1] });
      }
      return gates;
    },
  },
];
