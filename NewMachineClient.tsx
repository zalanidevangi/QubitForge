"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { Badge, Field, Panel, SelectInput, Spinner, StatTile, TextArea, TextInput, Toggle } from "@/components/ui";
import { IconArrowRight, IconBolt, IconChip, IconSparkle, IconThermo } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api, cn } from "@/lib/client";
import { computeMetrics, formatNumber, formatPercent, formatUsd } from "@/lib/metrics";
import { MODALITIES, STATUSES, TOPOLOGIES, type ArchitectureSpecs } from "@/lib/types";

export default function NewMachineClient() {
  const router = useRouter();
  const toast = useToast();

  const [modality, setModality] = useState<string>(MODALITIES[0].value);
  const [specs, setSpecs] = useState<ArchitectureSpecs>(MODALITIES[0].specs);
  const [name, setName] = useState("");
  const [codename, setCodename] = useState("");
  const [topology, setTopology] = useState<string>("grid");
  const [status, setStatus] = useState<string>("draft");
  const [summary, setSummary] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeModality = MODALITIES.find((m) => m.value === modality) ?? MODALITIES[0];

  const metrics = useMemo(
    () =>
      computeMetrics({
        ...specs,
        couplerCount: Math.max(specs.qubitCount - 1, 0) * (topology === "all-to-all" ? specs.qubitCount / 2 : 1),
        bomTotalUsd: 0,
        installedRatio: 0,
        runCount: 0,
      }),
    [specs, topology],
  );

  function chooseModality(value: string) {
    const preset = MODALITIES.find((m) => m.value === value);
    if (!preset) return;
    setModality(value);
    setSpecs(preset.specs);
    if (value === "trapped-ion") setTopology("linear");
    else if (value === "neutral-atom") setTopology("grid");
    else if (value === "photonic") setTopology("all-to-all");
    else setTopology("grid");
  }

  function update<K extends keyof ArchitectureSpecs>(key: K, raw: string) {
    const value = Number(raw);
    setSpecs((current) => ({ ...current, [key]: Number.isFinite(value) ? value : current[key] }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError("Give the machine a name of at least two characters.");
      return;
    }
    setBusy(true);
    try {
      const data = await api<{ id: string }>("/api/architectures", {
        method: "POST",
        body: { name, codename, modality, topology, status, summary, isPublic, ...specs },
      });
      toast.push(`${name} is on the bench. Register generated with ${specs.qubitCount} qubits.`, "success");
      router.push(`/architectures/${data.id}`);
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not create the machine";
      setError(message);
      toast.push(message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={submit}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mono text-[0.66rem] uppercase tracking-[0.28em] text-cyan/80">new machine</p>
          <h1 className="mt-2 text-[clamp(1.7rem,4vw,2.6rem)] font-semibold leading-tight tracking-tight text-slate-50">
            Provision a quantum computer
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Pick the physical platform, size the register and set the noise budget. QubitForge generates the qubit
            lattice, coupler graph and a seed hardware line item — you can rewrite all of it afterwards.
          </p>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? <Spinner size={15} /> : <IconSparkle size={16} />}
          {busy ? "Provisioning…" : "Create machine"}
          {!busy ? <IconArrowRight size={16} /> : null}
        </button>
      </div>

      <Panel>
        <div className="flex items-center gap-2">
          <Badge tone="cyan">01</Badge>
          <h2 className="text-base font-semibold text-slate-50">Choose the qubit platform</h2>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODALITIES.map((option) => {
            const selected = option.value === modality;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => chooseModality(option.value)}
                className={cn(
                  "panel-tight p-4 text-left transition duration-200 hover:-translate-y-0.5",
                  selected ? "border-transparent" : "opacity-80 hover:opacity-100",
                )}
                style={
                  selected
                    ? { boxShadow: `0 0 0 1px ${option.accent}, 0 20px 44px -28px ${option.accent}` }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span
                      className="grid size-7 place-items-center rounded-lg"
                      style={{ background: `${option.accent}1f`, color: option.accent }}
                    >
                      <IconChip size={15} />
                    </span>
                    <span className="text-sm font-semibold text-slate-100">{option.label}</span>
                  </span>
                  {selected ? (
                    <span className="mono text-[0.6rem] uppercase tracking-[0.16em]" style={{ color: option.accent }}>
                      selected
                    </span>
                  ) : null}
                </div>
                <p className="mt-2.5 text-[0.78rem] leading-relaxed text-muted">{option.blurb}</p>
                <div className="mono mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.68rem] text-dim">
                  <span>2Q {option.specs.twoQubitGateNs.toLocaleString()} ns</span>
                  <span>ε₂ {(option.specs.twoQubitError * 100).toFixed(2)}%</span>
                  <span>T₂ {formatNumber(option.specs.coherenceT2Us, 0)} µs</span>
                </div>
              </button>
            );
          })}
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel>
          <div className="flex items-center gap-2">
            <Badge tone="violet">02</Badge>
            <h2 className="text-base font-semibold text-slate-50">Identity &amp; register</h2>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Machine name" className="sm:col-span-2">
              <TextInput value={name} onChange={setName} placeholder="Helios-5 transmon array" />
            </Field>
            <Field label="Codename" hint="Optional. Shown as the machine tag.">
              <TextInput value={codename} onChange={(v) => setCodename(v.toUpperCase())} placeholder="QF-042" />
            </Field>
            <Field label="Qubit count" hint="1–64 physical qubits on the canvas.">
              <TextInput
                value={specs.qubitCount}
                onChange={(v) => update("qubitCount", v)}
                type="number"
                min={1}
                max={64}
                step="1"
              />
            </Field>
            <Field label="Coupler topology" hint={TOPOLOGIES.find((t) => t.value === topology)?.hint}>
              <SelectInput
                value={topology}
                onChange={setTopology}
                options={TOPOLOGIES.map((t) => ({ value: t.value, label: t.label }))}
              />
            </Field>
            <Field label="Build status">
              <SelectInput
                value={status}
                onChange={setStatus}
                options={STATUSES.map((s) => ({ value: s.value, label: s.label }))}
              />
            </Field>
            <Field label="Design intent" className="sm:col-span-2" hint="What is this machine for? Shown in the gallery.">
              <TextArea
                value={summary}
                onChange={setSummary}
                placeholder="A five-qubit superconducting bench for rehearsing surface-code patches before scaling to 49 qubits…"
              />
            </Field>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm mt-4"
            onClick={() => setAdvanced((current) => !current)}
          >
            <IconBolt size={14} />
            {advanced ? "Hide" : "Tune"} hardware specs
          </button>

          {advanced ? (
            <div className="mt-4 grid gap-4 border-t border-hairline/60 pt-4 sm:grid-cols-2">
              <Field label="T₁ relaxation (µs)">
                <TextInput value={specs.coherenceT1Us} onChange={(v) => update("coherenceT1Us", v)} type="number" step="any" min={0.001} />
              </Field>
              <Field label="T₂ coherence (µs)">
                <TextInput value={specs.coherenceT2Us} onChange={(v) => update("coherenceT2Us", v)} type="number" step="any" min={0.001} />
              </Field>
              <Field label="1Q gate time (ns)">
                <TextInput value={specs.oneQubitGateNs} onChange={(v) => update("oneQubitGateNs", v)} type="number" step="any" min={0.1} />
              </Field>
              <Field label="2Q gate time (ns)">
                <TextInput value={specs.twoQubitGateNs} onChange={(v) => update("twoQubitGateNs", v)} type="number" step="any" min={0.1} />
              </Field>
              <Field label="1Q gate error rate" hint="e.g. 0.0005 = 99.95% fidelity">
                <TextInput value={specs.oneQubitError} onChange={(v) => update("oneQubitError", v)} type="number" step="any" min={0} max={0.5} />
              </Field>
              <Field label="2Q gate error rate">
                <TextInput value={specs.twoQubitError} onChange={(v) => update("twoQubitError", v)} type="number" step="any" min={0} max={0.5} />
              </Field>
              <Field label="Readout error rate">
                <TextInput value={specs.readoutError} onChange={(v) => update("readoutError", v)} type="number" step="any" min={0} max={0.5} />
              </Field>
              <Field label="Operating temperature (mK)">
                <TextInput value={specs.operatingTemperatureMk} onChange={(v) => update("operatingTemperatureMk", v)} type="number" step="any" min={0.0001} />
              </Field>
              <Field label="Budget envelope (USD)" className="sm:col-span-2">
                <TextInput value={specs.budgetUsd} onChange={(v) => update("budgetUsd", v)} type="number" step="any" min={0} />
              </Field>
            </div>
          ) : null}

          <div className="mt-5">
            <Toggle
              checked={isPublic}
              onChange={setIsPublic}
              label="Publish to the public gallery"
              description="Anyone can open this machine read-only, see its metrics and star it. You can change this later."
            />
          </div>

          {error ? (
            <p className="mt-4 rounded-xl border border-rose/40 bg-[rgba(251,113,133,0.1)] px-3.5 py-2.5 text-sm text-rose">
              {error}
            </p>
          ) : null}
        </Panel>

        <div className="space-y-4">
          <Panel className="relative overflow-hidden">
            <div
              className="absolute inset-x-0 top-0 h-[2px]"
              style={{ background: `linear-gradient(90deg, transparent, ${activeModality.accent}, transparent)` }}
            />
            <div className="flex items-center gap-2">
              <Badge tone="emerald">03</Badge>
              <h2 className="text-base font-semibold text-slate-50">Predicted performance</h2>
            </div>
            <p className="mt-2 text-[0.78rem] leading-relaxed text-muted">
              Live figures of merit for the specs on the left, using the same equations the workspace uses.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <StatTile label="Readiness" value={`${metrics.readinessScore}/100`} sub={`Grade ${metrics.grade}`} tone="good" />
              <StatTile label="Quantum volume" value={metrics.quantumVolumeLabel.replace("QV ", "")} sub="random-circuit estimate" tone="cyan" />
              <StatTile
                label="2Q fidelity"
                value={formatPercent(metrics.twoQubitFidelity, 3)}
                sub={metrics.belowThreshold ? "below surface-code threshold" : "above threshold — ECC impossible"}
                tone={metrics.belowThreshold ? "violet" : "bad"}
              />
              <StatTile
                label="Ops inside T₂"
                value={formatNumber(metrics.opsPerCoherence, 0)}
                sub="two-qubit gate cycles per coherence window"
                tone="amber"
                icon={<IconThermo size={14} />}
              />
            </div>
            <div className="mt-4 space-y-1.5 border-t border-hairline/60 pt-4">
              {metrics.highlights.slice(3).map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3 text-[0.78rem]">
                  <span className="text-dim">{item.label}</span>
                  <span
                    className="mono"
                    style={{ color: item.tone === "good" ? "#34d399" : item.tone === "warn" ? "#fbbf24" : item.tone === "bad" ? "#fb7185" : "#e2e8f0" }}
                  >
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
            <p className="mono mt-4 text-[0.68rem] text-dim">
              budget envelope {formatUsd(specs.budgetUsd)} · register {specs.qubitCount} qubits
            </p>
          </Panel>
        </div>
      </div>
    </form>
  );
}
