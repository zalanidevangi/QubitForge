"use client";

import { useMemo } from "react";

import { Badge, KeyValue, Panel, ProgressBar, StatTile } from "@/components/ui";
import { IconBolt, IconChip, IconLayers, IconThermo, IconWave } from "@/components/icons";
import { cn, couplerLabel, modalityMeta, statusMeta, topologyLabel } from "@/lib/client";
import { computeMetrics, formatDuration, formatNumber, formatPercent, formatSci, formatUsd } from "@/lib/metrics";
import { QUBIT_STATUSES, type ArchitectureWithRelations } from "@/lib/types";

export default function OverviewPanel({ machine }: { machine: ArchitectureWithRelations }) {
  const meta = modalityMeta(machine.modality);
  const status = statusMeta(machine.status);

  const bomTotal = useMemo(
    () => machine.components.reduce((sum, part) => sum + part.quantity * part.unitCostUsd, 0),
    [machine.components],
  );
  const installedRatio = machine.components.length
    ? machine.components.filter((part) => part.installed).length / machine.components.length
    : 0;

  const metrics = useMemo(
    () =>
      computeMetrics({
        qubitCount: machine.qubitCount,
        coherenceT1Us: machine.coherenceT1Us,
        coherenceT2Us: machine.coherenceT2Us,
        oneQubitGateNs: machine.oneQubitGateNs,
        twoQubitGateNs: machine.twoQubitGateNs,
        oneQubitError: machine.oneQubitError,
        twoQubitError: machine.twoQubitError,
        readoutError: machine.readoutError,
        operatingTemperatureMk: machine.operatingTemperatureMk,
        budgetUsd: machine.budgetUsd,
        couplerCount: machine.couplers.length,
        bomTotalUsd: bomTotal,
        installedRatio,
        runCount: machine.runs.length,
      }),
    [machine, bomTotal, installedRatio],
  );

  const couplerStats = useMemo(() => {
    if (machine.couplers.length === 0) return { average: 0, worst: 0, best: 0, averageCoupling: 0 };
    const errors = machine.couplers.map((c) => c.errorRate);
    return {
      average: errors.reduce((a, b) => a + b, 0) / errors.length,
      worst: Math.max(...errors),
      best: Math.min(...errors),
      averageCoupling: machine.couplers.reduce((sum, c) => sum + c.couplingMhz, 0) / machine.couplers.length,
    };
  }, [machine.couplers]);

  const qubitStats = useMemo(() => {
    if (machine.qubits.length === 0) return { t1: 0, t2: 0, freqSpread: 0, faulty: 0 };
    const t1 = machine.qubits.map((q) => q.t1Us);
    const t2 = machine.qubits.map((q) => q.t2Us);
    const freqs = machine.qubits.map((q) => q.frequencyGhz);
    return {
      t1: t1.reduce((a, b) => a + b, 0) / t1.length,
      t2: t2.reduce((a, b) => a + b, 0) / t2.length,
      freqSpread: Math.max(...freqs) - Math.min(...freqs),
      faulty: machine.qubits.filter((q) => q.status === "faulty").length,
    };
  }, [machine.qubits]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Readiness grade"
          value={`${metrics.grade} · ${metrics.readinessScore}`}
          sub="composite of fidelity, coherence, scale and build progress"
          tone={metrics.readinessScore >= 70 ? "good" : metrics.readinessScore >= 45 ? "warn" : "bad"}
          icon={<IconBolt size={15} />}
        />
        <StatTile
          label="Quantum volume"
          value={metrics.quantumVolumeLog2 > 0 ? `2^${metrics.quantumVolumeLog2}` : "—"}
          sub="modelled random-circuit survival above 2/3"
          tone="cyan"
          icon={<IconWave size={15} />}
        />
        <StatTile
          label="Logical qubits"
          value={metrics.logicalQubits > 0 ? String(metrics.logicalQubits) : "none"}
          sub={
            metrics.belowThreshold
              ? `surface code d=${metrics.surfaceCodeDistance} · ${metrics.physicalPerLogical} physical each`
              : "2Q error is above the 1% surface-code threshold"
          }
          tone={metrics.logicalQubits > 0 ? "violet" : "bad"}
          icon={<IconLayers size={15} />}
        />
        <StatTile
          label="Ops inside T₂"
          value={formatNumber(metrics.opsPerCoherence, 0)}
          sub={`${formatDuration(machine.twoQubitGateNs)} two-qubit gates per coherence window`}
          tone="amber"
          icon={<IconThermo size={15} />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-50">Figures of merit</h3>
              <p className="mt-1 text-[0.78rem] text-muted">
                Derived live from the specs of this machine — the same numbers used by the simulator noise model.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="cyan">{meta.label.split(" ")[0]}</Badge>
              <span className="chip" style={{ borderColor: `${status.color}66`, color: status.color }}>
                {status.label}
              </span>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            {metrics.highlights.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 rounded-xl border border-hairline/60 bg-[rgba(4,8,16,0.45)] px-3.5 py-2.5"
              >
                <span className="text-[0.8rem] text-muted">{item.label}</span>
                <span
                  className={cn("mono text-[0.85rem] font-semibold")}
                  style={{
                    color:
                      item.tone === "good"
                        ? "#34d399"
                        : item.tone === "warn"
                          ? "#fbbf24"
                          : item.tone === "bad"
                            ? "#fb7185"
                            : "#e2e8f0",
                  }}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <ProgressBar value={metrics.readinessScore} tone={meta.accent} label="Readiness score" />
            </div>
            <div>
              <ProgressBar
                value={Math.min(100, (bomTotal / Math.max(machine.budgetUsd, 1)) * 100)}
                tone={bomTotal > machine.budgetUsd ? "#fb7185" : "#fbbf24"}
                label="Budget consumed"
              />
            </div>
            <div>
              <ProgressBar value={installedRatio * 100} tone="#34d399" label="Hardware installed" />
            </div>
            <div>
              <ProgressBar
                value={Math.min(100, ((machine.qubits.length > 0 ? (machine.qubits.length - qubitStats.faulty) / machine.qubits.length : 0) * 100))}
                tone="#22d3ee"
                label="Qubits healthy"
              />
            </div>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel>
            <h3 className="text-base font-semibold text-slate-50">Hardware specification</h3>
            <div className="mt-3">
              <KeyValue label="Modality" value={meta.label} mono={false} />
              <KeyValue label="Coupler topology" value={`${topologyLabel(machine.topology)} · ${machine.couplers.length} links`} mono={false} />
              <KeyValue label="Physical qubits" value={`${machine.qubits.length} placed / ${machine.qubitCount} target`} />
              <KeyValue label="T₁ relaxation" value={`${formatNumber(machine.coherenceT1Us)} µs`} />
              <KeyValue label="T₂ coherence" value={`${formatNumber(machine.coherenceT2Us)} µs`} />
              <KeyValue label="1Q gate time" value={`${formatNumber(machine.oneQubitGateNs)} ns`} />
              <KeyValue label="2Q gate time" value={`${formatNumber(machine.twoQubitGateNs)} ns`} />
              <KeyValue label="1Q error rate" value={formatSci(machine.oneQubitError, 3)} />
              <KeyValue label="2Q error rate" value={formatSci(machine.twoQubitError, 3)} />
              <KeyValue label="Readout error" value={formatSci(machine.readoutError, 3)} />
              <KeyValue
                label="Operating temperature"
                value={machine.operatingTemperatureMk >= 1e6 ? "room temperature" : `${formatNumber(machine.operatingTemperatureMk)} mK`}
              />
              <KeyValue label="Control channels" value={String(metrics.controlChannels)} />
              <KeyValue label="Cryogenic load (est.)" value={`${metrics.cryoLoadUw} µW`} />
              <KeyValue label="Budget envelope" value={formatUsd(machine.budgetUsd)} />
              <KeyValue label="BOM total" value={formatUsd(bomTotal)} />
              <KeyValue
                label="Cost per logical qubit"
                value={metrics.logicalQubits > 0 ? formatUsd(metrics.costPerLogicalQubit) : "n/a"}
              />
            </div>
          </Panel>

          <Panel>
            <h3 className="text-base font-semibold text-slate-50">Register health</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="panel-tight p-3">
                <p className="mono text-[0.6rem] uppercase tracking-[0.18em] text-dim">mean T₁</p>
                <p className="mono mt-1 text-sm text-cyan">{formatNumber(qubitStats.t1)} µs</p>
              </div>
              <div className="panel-tight p-3">
                <p className="mono text-[0.6rem] uppercase tracking-[0.18em] text-dim">mean T₂</p>
                <p className="mono mt-1 text-sm text-violet">{formatNumber(qubitStats.t2)} µs</p>
              </div>
              <div className="panel-tight p-3">
                <p className="mono text-[0.6rem] uppercase tracking-[0.18em] text-dim">freq. spread</p>
                <p className="mono mt-1 text-sm text-amber">{formatNumber(qubitStats.freqSpread, 3)} GHz</p>
              </div>
              <div className="panel-tight p-3">
                <p className="mono text-[0.6rem] uppercase tracking-[0.18em] text-dim">mean coupler ε</p>
                <p className="mono mt-1 text-sm text-emerald">{formatPercent(couplerStats.average, 2)}</p>
              </div>
            </div>
            <p className="mt-3 text-[0.75rem] leading-relaxed text-muted">
              Best link {formatPercent(couplerStats.best, 2)} · worst link {formatPercent(couplerStats.worst, 2)} · mean
              coupling strength {formatNumber(couplerStats.averageCoupling, 1)} MHz
              {qubitStats.faulty > 0 ? (
                <span className="text-rose"> · {qubitStats.faulty} qubit(s) flagged faulty</span>
              ) : null}
            </p>
          </Panel>
        </div>
      </div>

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-50">Physical qubit register</h3>
            <p className="mt-1 text-[0.78rem] text-muted">
              Per-qubit calibration data. Edit any of it from the Register tab.
            </p>
          </div>
          <Badge tone="cyan">
            <IconChip size={12} />
            {machine.qubits.length} qubits
          </Badge>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse text-left">
            <thead>
              <tr className="mono text-[0.6rem] uppercase tracking-[0.16em] text-dim">
                {["Qubit", "Frequency", "T₁ (µs)", "T₂ (µs)", "ε 1Q", "ε 2Q", "ε read", "Couplers", "Status"].map((head) => (
                  <th key={head} className="border-b border-hairline/60 px-2 py-2 font-medium">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {machine.qubits.map((qubit, index) => {
                const qubitStatus = QUBIT_STATUSES.find((s) => s.value === qubit.status) ?? QUBIT_STATUSES[0];
                const degree = machine.couplers.filter((c) => c.qubitA === index || c.qubitB === index).length;
                return (
                  <tr key={`${qubit.label}-${index}`} className="mono text-[0.75rem] hover:bg-[rgba(148,163,184,0.05)]">
                    <td className="border-b border-hairline/40 px-2 py-2 font-semibold text-slate-100">{qubit.label}</td>
                    <td className="border-b border-hairline/40 px-2 py-2 text-cyan">{qubit.frequencyGhz.toFixed(3)} GHz</td>
                    <td className="border-b border-hairline/40 px-2 py-2 text-slate-300">{formatNumber(qubit.t1Us, 1)}</td>
                    <td className="border-b border-hairline/40 px-2 py-2 text-slate-300">{formatNumber(qubit.t2Us, 1)}</td>
                    <td className="border-b border-hairline/40 px-2 py-2 text-slate-300">{formatPercent(qubit.oneQubitError, 3)}</td>
                    <td className="border-b border-hairline/40 px-2 py-2 text-slate-300">{formatPercent(qubit.twoQubitError, 2)}</td>
                    <td className="border-b border-hairline/40 px-2 py-2 text-slate-300">{formatPercent(qubit.readoutError, 2)}</td>
                    <td className="border-b border-hairline/40 px-2 py-2 text-slate-300">{degree}</td>
                    <td className="border-b border-hairline/40 px-2 py-2">
                      <span className="chip" style={{ borderColor: `${qubitStatus.color}55`, color: qubitStatus.color }}>
                        <span className="size-1.5 rounded-full" style={{ background: qubitStatus.color }} />
                        {qubitStatus.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {machine.couplers.length > 0 ? (
          <div className="mt-5">
            <p className="mono mb-2 text-[0.6rem] uppercase tracking-[0.2em] text-dim">coupler graph</p>
            <div className="flex flex-wrap gap-1.5">
              {machine.couplers.slice(0, 48).map((link) => (
                <span
                  key={`${link.qubitA}-${link.qubitB}`}
                  className="chip mono"
                  title={`${couplerLabel(link.kind)} · ${formatNumber(link.couplingMhz, 1)} MHz · ε ${formatPercent(link.errorRate, 2)}`}
                >
                  Q{link.qubitA}↔Q{link.qubitB}
                </span>
              ))}
              {machine.couplers.length > 48 ? (
                <span className="chip mono text-dim">+{machine.couplers.length - 48} more</span>
              ) : null}
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
