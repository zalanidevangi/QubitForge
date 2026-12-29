import type { Metadata } from "next";
import Link from "next/link";

import SiteHeader from "@/components/SiteHeader";
import { Badge, Panel } from "@/components/ui";
import { IconArrowRight, IconBolt, IconLayers, IconSparkle, IconThermo, IconWave } from "@/components/icons";
import { getCurrentUser, publicUser } from "@/lib/auth";
import { SURFACE_CODE_THRESHOLD, TARGET_LOGICAL_ERROR } from "@/lib/metrics";
import { GATE_LIBRARY, MODALITIES } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Field notes" };

const METRICS = [
  {
    icon: <IconWave size={16} />,
    name: "Quantum volume (modelled)",
    formula: "success(k) = exp[ −( k·d·ε₁ + (k/2)·d·ε₂ + k·ε_read + t_circuit / T₂ ) ] , d = k",
    body: "QubitForge walks k from 1 up to your register size, modelling a k-qubit, depth-k random circuit. The largest k whose modelled success probability stays above 2/3 is reported as QV = 2^k. It is a heuristic — real quantum volume uses heavy-output sampling on hardware — but it tracks the same trade-off between gate fidelity, connectivity and coherence.",
  },
  {
    icon: <IconLayers size={16} />,
    name: "Surface-code distance",
    formula: `p_L ≈ 0.1 · (p_phys / p_th)^((d+1)/2) ,  p_th = ${SURFACE_CODE_THRESHOLD}`,
    body: `Given your two-qubit error rate, the code distance needed to reach a logical error rate of ${TARGET_LOGICAL_ERROR} per round is solved from the standard surface-code scaling law. If ε₂ is above the ~1% threshold, no distance helps and the machine is flagged as not error-correctable.`,
  },
  {
    icon: <IconBolt size={16} />,
    name: "Logical qubits",
    formula: "N_logical = floor( N_physical / (2d² − 1) )",
    body: "A rotated surface-code patch costs 2d² − 1 physical qubits (data plus syndrome measurement qubits). Because the full fault-tolerant distance rarely fits on a small register, QubitForge reports the largest distance that still yields at least one logical qubit, alongside the distance required for the 1e-6 target.",
  },
  {
    icon: <IconThermo size={16} />,
    name: "Operations inside T₂",
    formula: "ops = T₂ / t_gate(2Q)",
    body: "How many two-qubit gate cycles fit inside one coherence window. It is the single most useful sanity check on a design: below ~100 you will not run meaningful algorithms, above ~10,000 you are in trapped-ion territory.",
  },
  {
    icon: <IconSparkle size={16} />,
    name: "Readiness grade",
    formula: "score = 30·fidelity + 20·coherence + 15·scale + 15·QV + 10·readout + 10·build",
    body: "A composite 0–100 score across log-scaled fidelity, coherence ratio, register size, modelled quantum volume, readout error and build progress (installed hardware plus logged runs). Grades: S ≥ 85, A ≥ 70, B ≥ 55, C ≥ 40, D ≥ 25.",
  },
];

const NOISE_STEPS = [
  {
    step: "01",
    title: "Ideal statevector",
    body: "The circuit is applied to a 2^n complex amplitude vector (up to 12 qubits, 4096 amplitudes) with exact unitary matrices for H, X, Y, Z, S, T, RX, RY, RZ, CNOT, CY, CZ, SWAP and Toffoli.",
  },
  {
    step: "02",
    title: "Gate noise",
    body: "Every single-qubit gate consumes ε₁, every entangling gate ε₂ and every measured qubit ε_read. Toffoli counts as three two-qubit gates. The error-free survival probability is the product of (1 − ε) over all of them.",
  },
  {
    step: "03",
    title: "Connectivity & SWAPs",
    body: "Your coupler graph is treated as the device topology. A two-qubit gate between uncoupled qubits is routed along the shortest path, adding 2·(distance − 1) SWAPs to the error and time budget. Disconnected islands are reported as warnings.",
  },
  {
    step: "04",
    title: "Decoherence",
    body: "The scheduler computes the wall-clock duration of the circuit from your gate times, then applies a T₂ decay factor exp(−t / T₂) to the survival probability.",
  },
  {
    step: "05",
    title: "Measurement",
    body: "The noisy distribution is a depolarising mix: p = s·p_ideal + (1 − s)/2^n. Shots are sampled from it by inverse-CDF, and fidelity is reported as the Bhattacharyya overlap (Σ√(p_ideal·p_noisy))².",
  },
];

export default async function PhysicsPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen">
      <SiteHeader user={user ? publicUser(user) : null} />
      <main className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <p className="mono text-[0.68rem] uppercase tracking-[0.28em] text-cyan/80">field notes</p>
        <h1 className="mt-3 text-[clamp(1.9rem,4.5vw,3rem)] font-semibold leading-tight tracking-tight text-slate-50">
          The maths behind your bench
        </h1>
        <p className="mt-4 max-w-3xl text-[0.98rem] leading-relaxed text-muted">
          QubitForge is a design tool, not a marketing brochure. Every number in the workspace comes from one of the
          models below — simplified, documented and reproducible. Use them to sanity-check a design before you spend
          simulated money on a dilution refrigerator.
        </p>

        <div className="mt-10 space-y-4">
          {METRICS.map((metric) => (
            <Panel key={metric.name} className="flex flex-col gap-4 sm:flex-row">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-cyan/35 bg-[rgba(34,211,238,0.1)] text-cyan">
                {metric.icon}
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-50">{metric.name}</h2>
                <p className="mono mt-2 overflow-x-auto rounded-xl border border-hairline/60 bg-[rgba(4,8,16,0.6)] px-3 py-2 text-[0.74rem] text-violet">
                  {metric.formula}
                </p>
                <p className="mt-2.5 text-[0.86rem] leading-relaxed text-muted">{metric.body}</p>
              </div>
            </Panel>
          ))}
        </div>

        <h2 className="mt-14 text-xl font-semibold tracking-tight text-slate-50">Noise model, step by step</h2>
        <ol className="mt-5 grid gap-3 md:grid-cols-2">
          {NOISE_STEPS.map((item) => (
            <li key={item.step} className="panel-tight relative overflow-hidden p-5">
              <span className="mono absolute -right-1 -top-3 text-[3rem] font-bold text-[rgba(148,163,184,0.08)]">
                {item.step}
              </span>
              <h3 className="text-sm font-semibold text-slate-100">{item.title}</h3>
              <p className="mt-2 text-[0.82rem] leading-relaxed text-muted">{item.body}</p>
            </li>
          ))}
        </ol>

        <h2 className="mt-14 text-xl font-semibold tracking-tight text-slate-50">Gate library</h2>
        <Panel className="mt-5 overflow-x-auto p-0">
          <table className="w-full min-w-[34rem] border-collapse text-left">
            <thead>
              <tr className="mono text-[0.6rem] uppercase tracking-[0.16em] text-dim">
                <th className="border-b border-hairline/60 px-4 py-3 font-medium">Gate</th>
                <th className="border-b border-hairline/60 px-4 py-3 font-medium">Family</th>
                <th className="border-b border-hairline/60 px-4 py-3 font-medium">Qubits</th>
                <th className="border-b border-hairline/60 px-4 py-3 font-medium">Parameters</th>
                <th className="border-b border-hairline/60 px-4 py-3 font-medium">Cost in the noise model</th>
              </tr>
            </thead>
            <tbody>
              {GATE_LIBRARY.map((gate) => (
                <tr key={gate.name} className="mono text-[0.76rem] hover:bg-[rgba(148,163,184,0.05)]">
                  <td className="border-b border-hairline/40 px-4 py-2.5 font-semibold text-cyan">{gate.label}</td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">{gate.kind}</td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">{gate.qubits}</td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-400">{gate.params?.join(", ") ?? "—"}</td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-400">
                    {gate.qubits === 1 ? "ε₁ + gate time" : gate.qubits === 2 ? "ε₂ + 2Q gate time" : "3 × ε₂"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <h2 className="mt-14 text-xl font-semibold tracking-tight text-slate-50">Modality reference table</h2>
        <Panel className="mt-5 overflow-x-auto p-0">
          <table className="w-full min-w-[46rem] border-collapse text-left">
            <thead>
              <tr className="mono text-[0.6rem] uppercase tracking-[0.16em] text-dim">
                {["Platform", "1Q gate", "2Q gate", "ε₂", "T₂", "Stage temperature", "Indicative budget"].map((head) => (
                  <th key={head} className="border-b border-hairline/60 px-4 py-3 font-medium">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODALITIES.map((modality) => (
                <tr key={modality.value} className="mono text-[0.75rem] hover:bg-[rgba(148,163,184,0.05)]">
                  <td className="border-b border-hairline/40 px-4 py-2.5 font-semibold" style={{ color: modality.accent }}>
                    {modality.label}
                  </td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">{modality.specs.oneQubitGateNs.toLocaleString()} ns</td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">{modality.specs.twoQubitGateNs.toLocaleString()} ns</td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">{(modality.specs.twoQubitError * 100).toFixed(2)}%</td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">
                    {modality.specs.coherenceT2Us >= 1000
                      ? `${(modality.specs.coherenceT2Us / 1000).toFixed(0)} ms`
                      : `${modality.specs.coherenceT2Us.toFixed(0)} µs`}
                  </td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">
                    {modality.specs.operatingTemperatureMk >= 1e6 ? "room temperature" : `${modality.specs.operatingTemperatureMk} mK`}
                  </td>
                  <td className="border-b border-hairline/40 px-4 py-2.5 text-slate-300">
                    ${(modality.specs.budgetUsd / 1e6).toFixed(1)}M
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel className="mt-12 flex flex-wrap items-center justify-between gap-5 border-cyan/25 bg-[linear-gradient(120deg,rgba(34,211,238,0.1),rgba(167,139,250,0.12))]">
          <div className="max-w-xl">
            <Badge tone="cyan">apply it</Badge>
            <h2 className="mt-3 text-lg font-semibold text-slate-50">Now put these numbers to work</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-200/80">
              Open a machine, drag the register, tune ε₂ and watch the quantum volume and surface-code distance respond
              in real time.
            </p>
          </div>
          <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary">
            {user ? "Open my workshop" : "Create an account"}
            <IconArrowRight size={16} />
          </Link>
        </Panel>
      </main>
    </div>
  );
}
