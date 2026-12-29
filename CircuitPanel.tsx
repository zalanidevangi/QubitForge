"use client";

import { useMemo, useState } from "react";

import { Badge, Field, Panel, Spinner, StatTile, TextInput } from "@/components/ui";
import { IconBolt, IconPlay, IconPlus, IconSave, IconSparkle, IconTrash, IconWarning } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api, cn } from "@/lib/client";
import { formatDuration, formatPercent } from "@/lib/metrics";
import { MAX_SIM_QUBITS } from "@/lib/simulator";
import {
  CIRCUIT_PRESETS,
  GATE_LIBRARY,
  type Gate,
  type GateName,
  type RunResult,
  type RunRow,
} from "@/lib/types";

const LANE_H = 34;
const STEP_W = 48;
const PAD = 26;

function gateSteps(gates: Gate[], lanes: number) {
  const nextStep = new Array(Math.max(lanes, 1)).fill(0);
  return gates.map((gate) => {
    const start = gate.targets.reduce((acc, q) => Math.max(acc, nextStep[q] ?? 0), 0);
    for (const q of gate.targets) nextStep[q] = start + 1;
    return start;
  });
}

function CircuitDiagram({ gates, lanes, accent }: { gates: Gate[]; lanes: number; accent: string }) {
  const steps = useMemo(() => gateSteps(gates, lanes), [gates, lanes]);
  const width = PAD * 2 + Math.max(steps.length ? Math.max(...steps) + 1 : 1, 1) * STEP_W;
  const height = lanes * LANE_H + 24;

  return (
    <div className="panel-tight overflow-x-auto p-3">
      <svg width={width} height={height} className="min-w-full" role="img" aria-label="Circuit diagram">
        {Array.from({ length: lanes }).map((_, lane) => (
          <g key={lane}>
            <line
              x1={PAD}
              y1={lane * LANE_H + LANE_H / 2 + 12}
              x2={width - PAD}
              y2={lane * LANE_H + LANE_H / 2 + 12}
              stroke="rgba(148,163,184,0.3)"
              strokeWidth="1"
            />
            <text x={4} y={lane * LANE_H + LANE_H / 2 + 16} fontSize="10" className="mono" fill="#64748b">
              q{lane}
            </text>
          </g>
        ))}

        {gates.map((gate, index) => {
          const step = steps[index];
          const x = PAD + step * STEP_W + STEP_W / 2;
          const yFor = (q: number) => q * LANE_H + LANE_H / 2 + 12;
          const meta = GATE_LIBRARY.find((g) => g.name === gate.name);
          const isControlled = gate.name === "cx" || gate.name === "cy" || gate.name === "ccx";
          const controls = isControlled ? gate.targets.slice(0, -1) : [];
          const main = isControlled ? gate.targets[gate.targets.length - 1] : gate.targets[0];

          return (
            <g key={`${gate.name}-${index}`}>
              <title>{`${gate.name.toUpperCase()} on ${gate.targets.join(", ")}${gate.params?.length ? ` (${gate.params.map((p) => p.toFixed(2)).join(", ")})` : ""}`}</title>
              {gate.name === "cz" || gate.name === "swap" ? (
                <line
                  x1={x}
                  y1={yFor(gate.targets[0])}
                  x2={x}
                  y2={yFor(gate.targets[1])}
                  stroke={accent}
                  strokeWidth="1.6"
                />
              ) : null}
              {isControlled ? (
                <>
                  <line x1={x} y1={yFor(controls[0])} x2={x} y2={yFor(main)} stroke={accent} strokeWidth="1.6" />
                  {controls.map((control) => (
                    <circle key={control} cx={x} cy={yFor(control)} r="3.6" fill={accent} />
                  ))}
                </>
              ) : null}

              {gate.name === "cx" || gate.name === "ccx" ? (
                <g>
                  <circle cx={x} cy={yFor(main)} r="8" fill="rgba(4,8,16,0.9)" stroke={accent} strokeWidth="1.5" />
                  <line x1={x - 8} y1={yFor(main)} x2={x + 8} y2={yFor(main)} stroke={accent} strokeWidth="1.4" />
                  <line x1={x} y1={yFor(main) - 8} x2={x} y2={yFor(main) + 8} stroke={accent} strokeWidth="1.4" />
                </g>
              ) : gate.name === "cz" ? (
                gate.targets.map((q) => <circle key={q} cx={x} cy={yFor(q)} r="4" fill={accent} />)
              ) : gate.name === "swap" ? (
                gate.targets.map((q) => (
                  <g key={q} stroke={accent} strokeWidth="1.6">
                    <line x1={x - 5} y1={yFor(q) - 5} x2={x + 5} y2={yFor(q) + 5} />
                    <line x1={x - 5} y1={yFor(q) + 5} x2={x + 5} y2={yFor(q) - 5} />
                  </g>
                ))
              ) : (
                <g>
                  <rect
                    x={x - 13}
                    y={yFor(gate.targets[0]) - 11}
                    width="26"
                    height="22"
                    rx="5"
                    fill="rgba(9,14,26,0.95)"
                    stroke={accent}
                    strokeWidth="1.4"
                  />
                  <text
                    x={x}
                    y={yFor(gate.targets[0]) + 4}
                    textAnchor="middle"
                    fontSize="10"
                    className="mono"
                    fill="#e2e8f0"
                  >
                    {meta?.label ?? gate.name}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {gates.length === 0 ? (
          <text x={width / 2} y={height / 2} textAnchor="middle" fontSize="11" fill="#475569" className="mono">
            empty circuit — add gates from the palette
          </text>
        ) : null}
      </svg>
    </div>
  );
}

function ResultChart({ result, accent }: { result: RunResult; accent: string }) {
  const rows = result.probabilities.slice(0, 12);
  const max = Math.max(...rows.map((row) => Math.max(row.ideal, row.noisy)), 0.0001);
  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div key={row.bitstring} className="grid grid-cols-[3.6rem_minmax(0,1fr)_6.5rem] items-center gap-3">
          <span className="mono text-[0.72rem] text-slate-300">|{row.bitstring}⟩</span>
          <div className="relative h-5 overflow-hidden rounded-md bg-[rgba(148,163,184,0.1)]">
            <div
              className="absolute inset-y-0 left-0 rounded-md"
              style={{ width: `${(row.ideal / max) * 100}%`, background: `${accent}55` }}
            />
            <div
              className="absolute inset-y-[3px] left-0 rounded-md"
              style={{ width: `${(row.noisy / max) * 100}%`, background: accent, boxShadow: `0 0 12px ${accent}88` }}
            />
          </div>
          <span className="mono text-right text-[0.68rem] text-dim">
            <span className="text-slate-200">{(row.noisy * 100).toFixed(2)}%</span> · {row.counts} shots
          </span>
        </div>
      ))}
    </div>
  );
}

export default function CircuitPanel({
  architectureId,
  qubitCount,
  accent,
  runs,
  readOnly = false,
  onRunsChanged,
}: {
  architectureId: string;
  qubitCount: number;
  accent: string;
  runs: RunRow[];
  readOnly?: boolean;
  onRunsChanged?: () => void;
}) {
  const toast = useToast();
  const lanes = Math.max(1, Math.min(qubitCount, MAX_SIM_QUBITS));
  const [gates, setGates] = useState<Gate[]>(() =>
    CIRCUIT_PRESETS[0].build(Math.max(qubitCount, 2)),
  );
  const [shots, setShots] = useState(4096);
  const [runName, setRunName] = useState("GHZ benchmark");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedRun, setSelectedRun] = useState<RunRow | null>(null);

  function addGate(name: GateName) {
    const meta = GATE_LIBRARY.find((g) => g.name === name);
    if (!meta) return;
    const targets =
      meta.qubits === 1
        ? [gates.length % lanes]
        : meta.qubits === 2
          ? [0, Math.min(1, lanes - 1)]
          : [0, Math.min(1, lanes - 1), Math.min(2, lanes - 1)];
    setGates((current) => [...current, { name, targets, params: meta.params ? [Math.PI / 2] : [] }]);
  }

  function updateGate(index: number, patch: Partial<Gate>) {
    setGates((current) => current.map((gate, i) => (i === index ? { ...gate, ...patch } : gate)));
  }

  function removeGate(index: number) {
    setGates((current) => current.filter((_, i) => i !== index));
  }

  function moveGate(index: number, delta: number) {
    setGates((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  async function execute(persist: boolean) {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ run: RunRow | null; result: RunResult; durationMs: number }>(
        `/api/architectures/${architectureId}/runs`,
        { method: "POST", body: { name: runName || "Untitled run", circuit: gates, shots, notes, persist } },
      );
      setResult(data.result);
      setSelectedRun(data.run);
      toast.push(
        persist
          ? `Run saved · fidelity ${(data.result.noisyFidelity * 100).toFixed(2)}% in ${data.durationMs} ms`
          : `Simulated in ${data.durationMs} ms · fidelity ${(data.result.noisyFidelity * 100).toFixed(2)}%`,
        "success",
      );
      if (persist) onRunsChanged?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Simulation failed";
      setError(message);
      toast.push(message, "error");
    } finally {
      setBusy(false);
    }
  }

  const grouped = useMemo(() => {
    const map = new Map<string, typeof GATE_LIBRARY>();
    for (const gate of GATE_LIBRARY) {
      map.set(gate.kind, [...(map.get(gate.kind) ?? []), gate]);
    }
    return [...map.entries()];
  }, []);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-50">Gate palette</h3>
              <p className="mt-1 text-[0.78rem] text-muted">
                Click a gate to append it. Rotations take an angle in radians (multiples of π work best).
              </p>
            </div>
            <Badge tone="cyan">{gates.length} gates</Badge>
          </div>

          <div className="mt-4 space-y-3">
            {grouped.map(([kind, list]) => (
              <div key={kind}>
                <p className="mono mb-1.5 text-[0.6rem] uppercase tracking-[0.2em] text-dim">{kind}</p>
                <div className="flex flex-wrap gap-1.5">
                  {list.map((gate) => (
                    <button
                      key={gate.name}
                      type="button"
                      className={cn("btn btn-sm mono", readOnly && "pointer-events-none opacity-50")}
                      onClick={() => addGate(gate.name)}
                      title={`${gate.label} · ${gate.qubits} qubit${gate.qubits === 1 ? "" : "s"}${gate.params ? " · parameterised" : ""}`}
                    >
                      {gate.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="rule my-4" />

          <p className="mono mb-2 text-[0.6rem] uppercase tracking-[0.2em] text-dim">presets</p>
          <div className="flex flex-wrap gap-1.5">
            {CIRCUIT_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className={cn("btn btn-sm", readOnly && "pointer-events-none opacity-50")}
                onClick={() => {
                  setGates(preset.build(Math.max(qubitCount, 3)));
                  setRunName(preset.name);
                  toast.push(`Loaded ${preset.name} — ${preset.description}`, "info");
                }}
                title={preset.description}
              >
                <IconSparkle size={13} />
                {preset.name}
              </button>
            ))}
            <button
              type="button"
              className={cn("btn btn-sm btn-danger", readOnly && "pointer-events-none opacity-50")}
              onClick={() => {
                setGates([]);
                setResult(null);
              }}
            >
              <IconTrash size={13} />
              Clear circuit
            </button>
          </div>
        </Panel>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-slate-50">Circuit</h3>
            <span className="mono text-[0.68rem] text-dim">
              {lanes} lane{lanes === 1 ? "" : "s"} · depth {gateSteps(gates, lanes).length ? Math.max(...gateSteps(gates, lanes)) + 1 : 0}
            </span>
          </div>
          {qubitCount > MAX_SIM_QUBITS ? (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber/35 bg-[rgba(251,191,36,0.08)] px-3 py-2 text-[0.78rem] text-amber">
              <IconWarning size={14} className="mt-0.5 shrink-0" />
              Your register has {qubitCount} qubits; the statevector engine simulates the first {MAX_SIM_QUBITS}.
            </p>
          ) : null}
          <div className="mt-3">
            <CircuitDiagram gates={gates} lanes={lanes} accent={accent} />
          </div>

          <div className="mt-4 space-y-2">
            {gates.map((gate, index) => {
              const meta = GATE_LIBRARY.find((g) => g.name === gate.name);
              return (
                <div key={`${gate.name}-${index}`} className="panel-tight flex flex-wrap items-center gap-2 px-3 py-2">
                  <span className="mono w-8 text-[0.68rem] text-dim">#{index + 1}</span>
                  <span
                    className="mono rounded-md px-2 py-1 text-[0.72rem] font-semibold"
                    style={{ background: `${accent}1f`, color: accent }}
                  >
                    {meta?.label ?? gate.name}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {gate.targets.map((target, position) => (
                      <select
                        key={position}
                        className="select w-auto px-2 py-1 text-[0.72rem]"
                        value={target}
                        disabled={readOnly}
                        onChange={(event) => {
                          const next = [...gate.targets];
                          next[position] = Number(event.target.value);
                          updateGate(index, { targets: next });
                        }}
                      >
                        {Array.from({ length: qubitCount }).map((_, q) => (
                          <option key={q} value={q}>
                            q{q}
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                  {meta?.params ? (
                    <div className="flex items-center gap-1.5">
                      <span className="mono text-[0.68rem] text-dim">{meta.params[0]}=</span>
                      <input
                        className="input mono w-24 px-2 py-1 text-[0.72rem]"
                        type="number"
                        step="any"
                        value={gate.params?.[0] ?? 0}
                        disabled={readOnly}
                        onChange={(event) => updateGate(index, { params: [Number(event.target.value)] })}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={readOnly}
                        onClick={() => updateGate(index, { params: [Math.PI] })}
                        title="Set to π"
                      >
                        π
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={readOnly}
                        onClick={() => updateGate(index, { params: [Math.PI / 2] })}
                        title="Set to π/2"
                      >
                        π/2
                      </button>
                    </div>
                  ) : null}
                  <div className="ml-auto flex items-center gap-1">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={readOnly} onClick={() => moveGate(index, -1)} title="Move earlier">
                      ←
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={readOnly} onClick={() => moveGate(index, 1)} title="Move later">
                      →
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={readOnly} onClick={() => removeGate(index)} title="Remove gate">
                      <IconTrash size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
            {gates.length === 0 ? (
              <p className="hint py-3 text-center">No gates yet — build a circuit from the palette or load a preset.</p>
            ) : null}
          </div>
        </Panel>
      </div>

      <div className="space-y-5">
        <Panel>
          <h3 className="text-base font-semibold text-slate-50">Run on this machine</h3>
          <p className="mt-1 text-[0.78rem] text-muted">
            The simulator applies your gate error rates, readout error, T₂ decay and coupler-graph connectivity.
          </p>
          <div className="mt-4 space-y-3">
            <Field label="Run name">
              <TextInput value={runName} onChange={setRunName} placeholder="GHZ benchmark" disabled={readOnly} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Shots" hint="1 – 100,000">
                <TextInput value={shots} onChange={(v) => setShots(Math.round(Number(v) || 0))} type="number" min={1} max={100000} step="1024" disabled={readOnly} />
              </Field>
              <Field label="Notes" hint="Optional lab-notebook entry">
                <TextInput value={notes} onChange={setNotes} placeholder="after recalibration" disabled={readOnly} />
              </Field>
            </div>
            {error ? (
              <p className="rounded-xl border border-rose/40 bg-[rgba(251,113,133,0.1)] px-3 py-2 text-[0.8rem] text-rose">
                {error}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" onClick={() => execute(true)} disabled={busy || readOnly || gates.length === 0}>
                {busy ? <Spinner size={14} /> : <IconPlay size={15} />}
                Simulate &amp; save
              </button>
              <button type="button" className="btn" onClick={() => execute(false)} disabled={busy || readOnly || gates.length === 0}>
                <IconBolt size={14} />
                Dry run
              </button>
              {!readOnly ? (
                <span className="hint flex items-center gap-1.5">
                  <IconSave size={13} /> saved runs appear in the log
                </span>
              ) : null}
            </div>
          </div>
        </Panel>

        {result ? (
          <Panel className="fade-up">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-50">
                {selectedRun ? selectedRun.name : "Dry run"} results
              </h3>
              <Badge tone="violet">{result.shots.toLocaleString("en-US")} shots</Badge>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <StatTile
                label="Output fidelity"
                value={formatPercent(result.noisyFidelity, 2)}
                sub="overlap of noisy vs ideal distribution"
                tone={result.noisyFidelity > 0.9 ? "good" : result.noisyFidelity > 0.6 ? "warn" : "bad"}
              />
              <StatTile
                label="Error-free run prob."
                value={formatPercent(result.idealFidelity, 2)}
                sub="gate + readout survival"
                tone={result.idealFidelity > 0.9 ? "good" : result.idealFidelity > 0.5 ? "warn" : "bad"}
              />
              <StatTile label="Circuit depth" value={result.depth} sub={`${result.gateCount} gates total`} tone="cyan" />
              <StatTile
                label="Wall time"
                value={formatDuration(result.durationNs)}
                sub={`T₂ decay factor ${formatPercent(result.coherenceFactor, 2)}`}
                tone="amber"
              />
            </div>

            <div className="mono mt-4 grid grid-cols-3 gap-2 text-[0.68rem]">
              <span className="panel-tight px-2 py-1.5 text-center text-slate-300">1Q × {result.oneQubitGates}</span>
              <span className="panel-tight px-2 py-1.5 text-center text-slate-300">2Q × {result.twoQubitGates}</span>
              <span className="panel-tight px-2 py-1.5 text-center text-slate-300">entropy {result.entropy.toFixed(2)} bits</span>
            </div>

            <div className="mt-5">
              <p className="mono mb-2 text-[0.6rem] uppercase tracking-[0.2em] text-dim">measurement histogram</p>
              <ResultChart result={result} accent={accent} />
            </div>

            {result.warnings.length > 0 ? (
              <div className="mt-5 space-y-1.5 border-t border-hairline/60 pt-4">
                <p className="mono text-[0.6rem] uppercase tracking-[0.2em] text-amber/80">engine notes</p>
                {result.warnings.map((warning) => (
                  <p key={warning} className="flex items-start gap-2 text-[0.76rem] leading-relaxed text-muted">
                    <IconWarning size={13} className="mt-0.5 shrink-0 text-amber/80" />
                    {warning}
                  </p>
                ))}
              </div>
            ) : null}
          </Panel>
        ) : (
          <Panel className="text-center">
            <span className="text-cyan/60">
              <IconPlus size={22} />
            </span>
            <p className="mt-2 text-sm font-semibold text-slate-100">No results yet</p>
            <p className="mt-1 text-[0.78rem] text-muted">
              Build a circuit and hit <span className="text-cyan">Simulate &amp; save</span> to see the histogram,
              fidelity and noise breakdown.
            </p>
            {runs.length > 0 ? (
              <p className="mono mt-3 text-[0.68rem] text-dim">
                {runs.length} saved run{runs.length === 1 ? "" : "s"} in the log below
              </p>
            ) : null}
          </Panel>
        )}
      </div>
    </div>
  );
}
