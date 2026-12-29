"use client";

import { useMemo, useState } from "react";

import { Badge, ConfirmDialog, EmptyState, Field, Modal, Panel, ProgressBar, Spinner, TextArea, TextInput } from "@/components/ui";
import { IconHistory, IconPencil, IconPlay, IconTrash, IconWarning } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api, cn, timeAgo } from "@/lib/client";
import { formatDuration, formatPercent } from "@/lib/metrics";
import type { RunRow } from "@/lib/types";

export default function RunsPanel({
  runs,
  accent,
  readOnly = false,
  onChanged,
}: {
  runs: RunRow[];
  accent: string;
  readOnly?: boolean;
  onChanged?: () => void;
}) {
  const toast = useToast();
  const [expanded, setExpanded] = useState<string | null>(runs[0]?.id ?? null);
  const [editing, setEditing] = useState<RunRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<RunRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const summary = useMemo(() => {
    if (runs.length === 0) return { best: 0, average: 0, shots: 0, gates: 0 };
    const fidelities = runs.map((run) => run.noisyFidelity);
    return {
      best: Math.max(...fidelities),
      average: fidelities.reduce((a, b) => a + b, 0) / fidelities.length,
      shots: runs.reduce((sum, run) => sum + run.shots, 0),
      gates: runs.reduce((sum, run) => sum + run.gateCount, 0),
    };
  }, [runs]);

  async function removeRun(run: RunRow) {
    setBusyId(run.id);
    try {
      await api(`/api/runs/${run.id}`, { method: "DELETE" });
      toast.push(`Deleted run "${run.name}"`, "success");
      setPendingDelete(null);
      onChanged?.();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not delete the run", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function saveRun() {
    if (!editing) return;
    setBusyId(editing.id);
    try {
      await api(`/api/runs/${editing.id}`, { method: "PATCH", body: { name: editing.name, notes: editing.notes } });
      toast.push("Run details updated", "success");
      setEditing(null);
      onChanged?.();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not update the run", "error");
    } finally {
      setBusyId(null);
    }
  }

  if (runs.length === 0) {
    return (
      <EmptyState
        icon={<IconHistory size={26} />}
        title="No simulations logged yet"
        message="Open the simulator tab, build a circuit and hit simulate. Every saved run is stored with its full noise breakdown so you can compare calibrations over time."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Runs logged", value: String(runs.length), sub: `${summary.shots.toLocaleString("en-US")} total shots`, tone: "#22d3ee" },
          { label: "Best fidelity", value: formatPercent(summary.best, 2), sub: "highest noisy output overlap", tone: "#34d399" },
          { label: "Average fidelity", value: formatPercent(summary.average, 2), sub: "across every saved run", tone: "#a78bfa" },
          { label: "Gates executed", value: summary.gates.toLocaleString("en-US"), sub: "cumulative circuit depth", tone: "#fbbf24" },
        ].map((tile) => (
          <div key={tile.label} className="panel-tight relative overflow-hidden p-4">
            <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `linear-gradient(90deg, transparent, ${tile.tone}, transparent)` }} />
            <p className="mono text-[0.6rem] uppercase tracking-[0.2em] text-dim">{tile.label}</p>
            <p className="mono mt-1.5 text-xl font-semibold" style={{ color: tile.tone }}>
              {tile.value}
            </p>
            <p className="mt-1 text-[0.7rem] text-muted">{tile.sub}</p>
          </div>
        ))}
      </div>

      <Panel className="p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-50">Experiment log</h3>
          <span className="mono text-[0.66rem] text-dim">newest first</span>
        </div>

        <div className="space-y-2.5">
          {runs.map((run) => {
            const open = expanded === run.id;
            const tone = run.noisyFidelity > 0.9 ? "#34d399" : run.noisyFidelity > 0.6 ? "#fbbf24" : "#fb7185";
            return (
              <div key={run.id} className={cn("panel-tight overflow-hidden transition", open && "border-cyan/35")}>
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left"
                  onClick={() => setExpanded(open ? null : run.id)}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg" style={{ background: `${tone}1f`, color: tone }}>
                    <IconPlay size={14} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-100">{run.name}</span>
                      {run.status !== "completed" ? <Badge tone="amber">{run.status}</Badge> : null}
                    </span>
                    <span className="mono mt-0.5 block text-[0.66rem] text-dim">
                      {timeAgo(run.createdAt)} · {run.qubitsUsed}Q · depth {run.depth} · {run.gateCount} gates ·{" "}
                      {run.shots.toLocaleString("en-US")} shots
                    </span>
                  </span>
                  <span className="w-28 shrink-0">
                    <ProgressBar value={run.noisyFidelity * 100} tone={tone} />
                    <span className="mono mt-1 block text-right text-[0.64rem]" style={{ color: tone }}>
                      F = {(run.noisyFidelity * 100).toFixed(2)}%
                    </span>
                  </span>
                </button>

                {open && run.results ? (
                  <div className="border-t border-hairline/60 px-4 py-4">
                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
                      <div>
                        <p className="mono mb-2 text-[0.6rem] uppercase tracking-[0.2em] text-dim">measurement histogram</p>
                        <div className="space-y-1.5">
                          {run.results.probabilities.slice(0, 8).map((row) => {
                            const max = Math.max(...run.results!.probabilities.slice(0, 8).map((r) => r.noisy), 0.0001);
                            return (
                              <div key={row.bitstring} className="grid grid-cols-[3.4rem_minmax(0,1fr)_5.5rem] items-center gap-2">
                                <span className="mono text-[0.7rem] text-slate-300">|{row.bitstring}⟩</span>
                                <div className="relative h-4 overflow-hidden rounded bg-[rgba(148,163,184,0.1)]">
                                  <div className="absolute inset-y-0 left-0" style={{ width: `${(row.ideal / max) * 100}%`, background: `${accent}44` }} />
                                  <div className="absolute inset-y-[2px] left-0 rounded" style={{ width: `${(row.noisy / max) * 100}%`, background: accent }} />
                                </div>
                                <span className="mono text-right text-[0.64rem] text-dim">{row.counts} shots</span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="mono mt-4 grid grid-cols-2 gap-2 text-[0.68rem] sm:grid-cols-4">
                          <span className="panel-tight px-2 py-1.5 text-center text-slate-300">wall {formatDuration(run.results.durationNs)}</span>
                          <span className="panel-tight px-2 py-1.5 text-center text-slate-300">T₂ factor {formatPercent(run.results.coherenceFactor, 2)}</span>
                          <span className="panel-tight px-2 py-1.5 text-center text-slate-300">entropy {run.results.entropy.toFixed(2)} bits</span>
                          <span className="panel-tight px-2 py-1.5 text-center text-slate-300">2Q × {run.results.twoQubitGates}</span>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <p className="mono mb-1.5 text-[0.6rem] uppercase tracking-[0.2em] text-dim">circuit</p>
                          <p className="mono rounded-xl border border-hairline/60 bg-[rgba(4,8,16,0.6)] p-3 text-[0.7rem] leading-relaxed text-slate-300">
                            {run.circuit.map((gate) => `${gate.name.toUpperCase()}${gate.params?.length ? `(${gate.params.map((p) => p.toFixed(2)).join(",")})` : ""}[${gate.targets.join(",")}]`).join(" → ")}
                          </p>
                        </div>
                        {run.notes ? (
                          <div>
                            <p className="mono mb-1.5 text-[0.6rem] uppercase tracking-[0.2em] text-dim">lab notes</p>
                            <p className="text-[0.78rem] leading-relaxed text-muted">{run.notes}</p>
                          </div>
                        ) : null}
                        {run.results.warnings.length > 0 ? (
                          <div>
                            <p className="mono mb-1.5 text-[0.6rem] uppercase tracking-[0.2em] text-amber/80">engine notes</p>
                            <ul className="space-y-1">
                              {run.results.warnings.map((warning) => (
                                <li key={warning} className="flex items-start gap-1.5 text-[0.72rem] leading-relaxed text-muted">
                                  <IconWarning size={12} className="mt-0.5 shrink-0 text-amber/80" />
                                  {warning}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        {!readOnly ? (
                          <div className="flex gap-2 pt-1">
                            <button type="button" className="btn btn-sm" onClick={() => setEditing(run)}>
                              <IconPencil size={13} />
                              Rename
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              onClick={() => setPendingDelete(run)}
                              disabled={busyId === run.id}
                            >
                              {busyId === run.id ? <Spinner size={13} /> : <IconTrash size={13} />}
                              Delete
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </Panel>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Edit run details"
        description="Rename the experiment or annotate what changed since the last calibration."
        footer={
          <>
            <button type="button" className="btn" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveRun} disabled={!editing || editing.name.trim().length < 2 || busyId === editing?.id}>
              {busyId === editing?.id ? <Spinner size={14} /> : null}
              Save run
            </button>
          </>
        }
      >
        {editing ? (
          <div className="space-y-3">
            <Field label="Run name">
              <TextInput value={editing.name} onChange={(value) => setEditing({ ...editing, name: value })} />
            </Field>
            <Field label="Lab notes">
              <TextArea value={editing.notes} onChange={(value) => setEditing({ ...editing, notes: value })} rows={4} placeholder="Recalibrated flux pulses, fridge at 12 mK…" />
            </Field>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete run "${pendingDelete?.name ?? ""}"?`}
        message="The stored circuit, histogram and noise breakdown for this run will be removed permanently."
        confirmLabel="Delete run"
        busy={busyId === pendingDelete?.id}
        onConfirm={() => pendingDelete && removeRun(pendingDelete)}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
