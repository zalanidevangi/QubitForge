"use client";

import { useMemo, useState } from "react";

import TopologyCanvas from "@/components/TopologyCanvas";
import { Badge, Field, KeyValue, Panel, SelectInput, TextInput } from "@/components/ui";
import { IconGrid, IconLink, IconPlus } from "@/components/icons";
import { couplerLabel, topologyLabel } from "@/lib/client";
import { formatNumber, formatPercent } from "@/lib/metrics";
import { autoCouplers } from "@/lib/simulator";
import { COUPLER_KINDS, QUBIT_STATUSES, type CouplerSpec, type QubitSpec } from "@/lib/types";

export default function RegisterPanel({
  qubits,
  couplers,
  topology,
  accent,
  readOnly = false,
  onChange,
}: {
  qubits: QubitSpec[];
  couplers: CouplerSpec[];
  topology: string;
  accent: string;
  readOnly?: boolean;
  onChange: (next: { qubits: QubitSpec[]; couplers: CouplerSpec[] }) => void;
}) {
  const [selected, setSelected] = useState<number | null>(qubits.length > 0 ? 0 : null);
  const selectedQubit = selected !== null ? qubits[selected] : null;

  const selectedLinks = useMemo(
    () => couplers.filter((link) => link.qubitA === selected || link.qubitB === selected),
    [couplers, selected],
  );

  const unconnected = useMemo(
    () => qubits.filter((_, index) => !couplers.some((link) => link.qubitA === index || link.qubitB === index)),
    [qubits, couplers],
  );

  function patchQubit(patch: Partial<QubitSpec>) {
    if (selected === null) return;
    onChange({
      qubits: qubits.map((q, i) => (i === selected ? { ...q, ...patch } : q)),
      couplers,
    });
  }

  function patchCoupler(index: number, patch: Partial<CouplerSpec>) {
    onChange({ couplers: couplers.map((c, i) => (i === index ? { ...c, ...patch } : c)), qubits });
  }

  function rewire(preset: string) {
    const links = autoCouplers(preset, qubits.length).map((link, i) => ({
      qubitA: Math.min(link.qubitA, link.qubitB),
      qubitB: Math.max(link.qubitA, link.qubitB),
      kind: link.kind,
      couplingMhz: couplers[i]?.couplingMhz ?? 12,
      errorRate: couplers[i]?.errorRate ?? 0.006,
    }));
    onChange({ qubits, couplers: links });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Panel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-50">Register canvas</h3>
            <p className="mt-1 text-[0.78rem] text-muted">
              {topologyLabel(topology)} layout · drag qubits, wire couplers, cut a link by clicking it.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone="cyan">{qubits.length} qubits</Badge>
            <Badge tone="violet">{couplers.length} couplers</Badge>
          </div>
        </div>

        <TopologyCanvas
          qubits={qubits}
          couplers={couplers}
          topology={topology}
          accent={accent}
          readOnly={readOnly}
          selected={selected}
          onSelect={setSelected}
          onChange={onChange}
        />

        {!readOnly ? (
          <div className="mt-4 border-t border-hairline/60 pt-4">
            <p className="mono mb-2 text-[0.6rem] uppercase tracking-[0.2em] text-dim">rewire graph from topology</p>
            <div className="flex flex-wrap gap-1.5">
              {["grid", "heavy-hex", "linear", "ring", "star", "all-to-all"].map((preset) => (
                <button key={preset} type="button" className="btn btn-sm" onClick={() => rewire(preset)}>
                  <IconGrid size={13} />
                  {topologyLabel(preset)}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => onChange({ qubits, couplers: [] })}
                title="Remove every coupler"
              >
                Disconnect all
              </button>
            </div>
          </div>
        ) : null}
      </Panel>

      <div className="space-y-5">
        <Panel className="xl:sticky xl:top-24">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-50">Qubit inspector</h3>
            {selectedQubit ? (
              <span className="mono rounded-lg px-2 py-1 text-[0.7rem]" style={{ background: `${accent}1f`, color: accent }}>
                {selectedQubit.label}
              </span>
            ) : null}
          </div>

          {!selectedQubit ? (
            <p className="hint mt-3">Select a qubit on the canvas to tune its calibration parameters.</p>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Label">
                  <TextInput
                    value={selectedQubit.label}
                    onChange={(value) => patchQubit({ label: value })}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="Status">
                  <SelectInput
                    value={selectedQubit.status}
                    onChange={(value) => patchQubit({ status: value })}
                    options={QUBIT_STATUSES.map((s) => ({ value: s.value, label: s.label }))}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="Frequency (GHz)">
                  <TextInput
                    value={selectedQubit.frequencyGhz}
                    onChange={(value) => patchQubit({ frequencyGhz: Number(value) || 0 })}
                    type="number"
                    step="any"
                    min={0.01}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="Coupling neighbours">
                  <TextInput value={selectedLinks.length} onChange={() => undefined} type="number" disabled />
                </Field>
                <Field label="T₁ (µs)">
                  <TextInput
                    value={selectedQubit.t1Us}
                    onChange={(value) => patchQubit({ t1Us: Number(value) || 0 })}
                    type="number"
                    step="any"
                    min={0.0001}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="T₂ (µs)">
                  <TextInput
                    value={selectedQubit.t2Us}
                    onChange={(value) => patchQubit({ t2Us: Number(value) || 0 })}
                    type="number"
                    step="any"
                    min={0.0001}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="1Q error">
                  <TextInput
                    value={selectedQubit.oneQubitError}
                    onChange={(value) => patchQubit({ oneQubitError: Number(value) || 0 })}
                    type="number"
                    step="any"
                    min={0}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="2Q error">
                  <TextInput
                    value={selectedQubit.twoQubitError}
                    onChange={(value) => patchQubit({ twoQubitError: Number(value) || 0 })}
                    type="number"
                    step="any"
                    min={0}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="Readout error" className="col-span-2">
                  <TextInput
                    value={selectedQubit.readoutError}
                    onChange={(value) => patchQubit({ readoutError: Number(value) || 0 })}
                    type="number"
                    step="any"
                    min={0}
                    disabled={readOnly}
                  />
                </Field>
              </div>

              <div className="border-t border-hairline/60 pt-3">
                <KeyValue label="Position" value={`(${formatNumber(selectedQubit.x, 1)}, ${formatNumber(selectedQubit.y, 1)})`} />
                <KeyValue label="1Q fidelity" value={formatPercent(1 - selectedQubit.oneQubitError, 3)} />
                <KeyValue label="2Q fidelity" value={formatPercent(1 - selectedQubit.twoQubitError, 2)} />
                <KeyValue
                  label="T₁ / T₂ ratio"
                  value={formatNumber(selectedQubit.t1Us / Math.max(1e-6, selectedQubit.t2Us), 2)}
                />
              </div>
            </div>
          )}
        </Panel>

        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-slate-50">
              Couplers {selectedQubit ? `on ${selectedQubit.label}` : ""}
            </h3>
            <span className="mono text-[0.66rem] text-dim">{selectedLinks.length} link(s)</span>
          </div>

          {selectedLinks.length === 0 ? (
            <p className="hint mt-3">
              No couplers on this qubit. Use the coupler tool on the canvas to wire it to a neighbour.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {selectedLinks.map((link) => {
                const index = couplers.indexOf(link);
                const other = link.qubitA === selected ? link.qubitB : link.qubitA;
                return (
                  <div key={`${link.qubitA}-${link.qubitB}`} className="panel-tight p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="mono flex items-center gap-1.5 text-[0.78rem] text-slate-200">
                        <IconLink size={13} className="text-cyan" />Q{link.qubitA} ↔ Q{link.qubitB}
                        <span className="text-dim">({qubits[other]?.label ?? `Q${other}`})</span>
                      </span>
                      <span className="mono text-[0.68rem]" style={{ color: link.errorRate < 0.01 ? "#34d399" : link.errorRate < 0.02 ? "#fbbf24" : "#fb7185" }}>
                        ε {formatPercent(link.errorRate, 2)}
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <select
                        className="select px-2 py-1 text-[0.72rem]"
                        value={link.kind}
                        disabled={readOnly}
                        onChange={(event) => patchCoupler(index, { kind: event.target.value })}
                      >
                        {COUPLER_KINDS.map((kind) => (
                          <option key={kind.value} value={kind.value}>
                            {kind.label}
                          </option>
                        ))}
                      </select>
                      <input
                        className="input mono px-2 py-1 text-[0.72rem]"
                        type="number"
                        step="any"
                        min={0}
                        value={link.couplingMhz}
                        disabled={readOnly}
                        title="Coupling strength in MHz"
                        onChange={(event) => patchCoupler(index, { couplingMhz: Number(event.target.value) || 0 })}
                      />
                      <input
                        className="input mono px-2 py-1 text-[0.72rem]"
                        type="number"
                        step="any"
                        min={0}
                        value={link.errorRate}
                        disabled={readOnly}
                        title="Two-qubit gate error rate on this link"
                        onChange={(event) => patchCoupler(index, { errorRate: Number(event.target.value) || 0 })}
                      />
                    </div>
                    {!readOnly ? (
                      <div className="mt-2 flex items-center justify-between">
                        <span className="hint">{couplerLabel(link.kind)}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm text-rose"
                          onClick={() => onChange({ qubits, couplers: couplers.filter((_, i) => i !== index) })}
                        >
                          Cut link
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {unconnected.length > 0 ? (
            <div className="mt-4 border-t border-hairline/60 pt-3">
              <p className="mono mb-1.5 flex items-center gap-1.5 text-[0.6rem] uppercase tracking-[0.2em] text-amber/80">
                <IconPlus size={11} /> unconnected qubits ({unconnected.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {unconnected.map((qubit) => (
                  <button
                    key={qubit.label}
                    type="button"
                    className="chip mono hover:border-amber/50"
                    onClick={() => setSelected(qubit.qubitIndex)}
                  >
                    {qubit.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
