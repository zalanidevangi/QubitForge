"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { Badge, ConfirmDialog, Field, Panel, SelectInput, Spinner, StatTile, TextArea, TextInput, Toggle } from "@/components/ui";
import { IconArrowLeft, IconBolt, IconGrid, IconLock, IconSave, IconSparkle, IconTrash, IconWarning } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/client";
import { computeMetrics, formatNumber, formatPercent } from "@/lib/metrics";
import { MODALITIES, STATUSES, TOPOLOGIES, type ArchitectureWithRelations } from "@/lib/types";

interface FormState {
  name: string;
  codename: string;
  summary: string;
  modality: string;
  topology: string;
  status: string;
  qubitCount: number;
  coherenceT1Us: string;
  coherenceT2Us: string;
  oneQubitGateNs: string;
  twoQubitGateNs: string;
  oneQubitError: string;
  twoQubitError: string;
  readoutError: string;
  operatingTemperatureMk: string;
  budgetUsd: string;
  isPublic: boolean;
  regenerateGraph: boolean;
}

function toForm(machine: ArchitectureWithRelations): FormState {
  return {
    name: machine.name,
    codename: machine.codename,
    summary: machine.summary,
    modality: machine.modality,
    topology: machine.topology,
    status: machine.status,
    qubitCount: machine.qubitCount,
    coherenceT1Us: String(machine.coherenceT1Us),
    coherenceT2Us: String(machine.coherenceT2Us),
    oneQubitGateNs: String(machine.oneQubitGateNs),
    twoQubitGateNs: String(machine.twoQubitGateNs),
    oneQubitError: String(machine.oneQubitError),
    twoQubitError: String(machine.twoQubitError),
    readoutError: String(machine.readoutError),
    operatingTemperatureMk: String(machine.operatingTemperatureMk),
    budgetUsd: String(machine.budgetUsd),
    isPublic: machine.isPublic,
    regenerateGraph: false,
  };
}

export default function EditMachineClient({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [machine, setMachine] = useState<ArchitectureWithRelations | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api<{ architecture: ArchitectureWithRelations }>(`/api/architectures/${id}`);
        if (!active) return;
        setMachine(data.architecture);
        setForm(toForm(data.architecture));
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load this machine");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const metrics = useMemo(() => {
    if (!form) return null;
    return computeMetrics({
      qubitCount: form.qubitCount,
      coherenceT1Us: Number(form.coherenceT1Us) || 0,
      coherenceT2Us: Number(form.coherenceT2Us) || 0,
      oneQubitGateNs: Number(form.oneQubitGateNs) || 0,
      twoQubitGateNs: Number(form.twoQubitGateNs) || 0,
      oneQubitError: Number(form.oneQubitError) || 0,
      twoQubitError: Number(form.twoQubitError) || 0,
      readoutError: Number(form.readoutError) || 0,
      operatingTemperatureMk: Number(form.operatingTemperatureMk) || 0,
      budgetUsd: Number(form.budgetUsd) || 0,
      couplerCount: machine?.couplers.length ?? 0,
      bomTotalUsd: machine?.components.reduce((sum, part) => sum + part.quantity * part.unitCostUsd, 0) ?? 0,
      installedRatio: 0,
      runCount: machine?.runs.length ?? 0,
    });
  }, [form, machine]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  function applyPreset(modality: string) {
    const preset = MODALITIES.find((m) => m.value === modality);
    if (!preset || !form) return;
    setForm({
      ...form,
      modality,
      coherenceT1Us: String(preset.specs.coherenceT1Us),
      coherenceT2Us: String(preset.specs.coherenceT2Us),
      oneQubitGateNs: String(preset.specs.oneQubitGateNs),
      twoQubitGateNs: String(preset.specs.twoQubitGateNs),
      oneQubitError: String(preset.specs.oneQubitError),
      twoQubitError: String(preset.specs.twoQubitError),
      readoutError: String(preset.specs.readoutError),
      operatingTemperatureMk: String(preset.specs.operatingTemperatureMk),
      budgetUsd: String(preset.specs.budgetUsd),
    });
    toast.push(`${preset.label} reference specs applied — tweak anything you like.`, "info");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form || !machine) return;
    setSaving(true);
    setError(null);
    try {
      const data = await api<{ architecture: ArchitectureWithRelations }>(`/api/architectures/${machine.id}`, {
        method: "PATCH",
        body: {
          name: form.name,
          codename: form.codename,
          summary: form.summary,
          modality: form.modality,
          topology: form.topology,
          status: form.status,
          qubitCount: form.qubitCount,
          coherenceT1Us: Number(form.coherenceT1Us),
          coherenceT2Us: Number(form.coherenceT2Us),
          oneQubitGateNs: Number(form.oneQubitGateNs),
          twoQubitGateNs: Number(form.twoQubitGateNs),
          oneQubitError: Number(form.oneQubitError),
          twoQubitError: Number(form.twoQubitError),
          readoutError: Number(form.readoutError),
          operatingTemperatureMk: Number(form.operatingTemperatureMk),
          budgetUsd: Number(form.budgetUsd),
          isPublic: form.isPublic,
          regenerateGraph: form.regenerateGraph,
        },
      });
      setMachine(data.architecture);
      setForm(toForm(data.architecture));
      toast.push(
        form.regenerateGraph
          ? "Specs saved and the register layout was regenerated."
          : "Machine specs saved.",
        "success",
      );
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save the machine";
      setError(message);
      toast.push(message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!machine) return;
    setDeleting(true);
    try {
      await api(`/api/architectures/${machine.id}`, { method: "DELETE" });
      toast.push(`${machine.name} and every stored run were deleted.`, "success");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : "Could not delete the machine", "error");
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center text-muted">
        <span className="flex items-center gap-3">
          <Spinner size={18} />
          Loading machine…
        </span>
      </div>
    );
  }

  if (!machine || !form) {
    return (
      <Panel className="mx-auto max-w-lg py-14 text-center">
        <span className="text-rose/80">
          <IconLock size={22} />
        </span>
        <h1 className="mt-3 text-lg font-semibold text-slate-50">Cannot edit this machine</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
          {error ?? "Only the owner can change these specs."}
        </p>
        <Link href="/dashboard" className="btn mt-5">
          <IconArrowLeft size={15} />
          Back to workshop
        </Link>
      </Panel>
    );
  }

  return (
    <form className="space-y-6" onSubmit={save}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href={`/architectures/${machine.id}`} className="btn btn-ghost btn-sm -ml-2">
            <IconArrowLeft size={14} />
            Back to bench
          </Link>
          <p className="mono mt-3 text-[0.66rem] uppercase tracking-[0.28em] text-cyan/80">edit machine</p>
          <h1 className="mt-2 text-[clamp(1.6rem,4vw,2.4rem)] font-semibold leading-tight tracking-tight text-slate-50">
            {machine.name}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Update the identity, noise budget and hardware envelope. Every figure of merit below recalculates as you
            type.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <Spinner size={15} /> : <IconSave size={15} />}
            {saving ? "Saving…" : "Save machine"}
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)} disabled={deleting}>
            <IconTrash size={15} />
            Delete
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel>
            <h2 className="text-base font-semibold text-slate-50">Identity</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Machine name" className="sm:col-span-2">
                <TextInput value={form.name} onChange={(value) => set("name", value)} />
              </Field>
              <Field label="Codename">
                <TextInput value={form.codename} onChange={(value) => set("codename", value.toUpperCase())} placeholder="QF-042" />
              </Field>
              <Field label="Build status">
                <SelectInput
                  value={form.status}
                  onChange={(value) => set("status", value)}
                  options={STATUSES.map((s) => ({ value: s.value, label: s.label }))}
                />
              </Field>
              <Field label="Design intent" className="sm:col-span-2" hint="Shown on the card and in the public gallery.">
                <TextArea value={form.summary} onChange={(value) => set("summary", value)} rows={3} />
              </Field>
            </div>
          </Panel>

          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-50">Platform &amp; register</h2>
                <p className="mt-1 text-[0.78rem] text-muted">
                  Changing the modality does not overwrite your numbers — use the preset button if you want them.
                </p>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => applyPreset(form.modality)}>
                <IconSparkle size={14} />
                Apply reference specs
              </button>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Qubit modality">
                <SelectInput
                  value={form.modality}
                  onChange={(value) => set("modality", value)}
                  options={MODALITIES.map((m) => ({ value: m.value, label: m.label }))}
                />
              </Field>
              <Field label="Coupler topology" hint={TOPOLOGIES.find((t) => t.value === form.topology)?.hint}>
                <SelectInput
                  value={form.topology}
                  onChange={(value) => set("topology", value)}
                  options={TOPOLOGIES.map((t) => ({ value: t.value, label: t.label }))}
                />
              </Field>
              <Field label="Target qubit count" hint="Growing the register appends qubits; shrinking trims the tail.">
                <TextInput
                  value={form.qubitCount}
                  onChange={(value) => set("qubitCount", Math.max(1, Math.min(64, Math.round(Number(value) || 1))))}
                  type="number"
                  min={1}
                  max={64}
                  step="1"
                />
              </Field>
              <Field label="Budget envelope (USD)">
                <TextInput value={form.budgetUsd} onChange={(value) => set("budgetUsd", value)} type="number" min={0} step="any" />
              </Field>
            </div>

            <div className="mt-4 space-y-3">
              <Toggle
                checked={form.regenerateGraph}
                onChange={(next) => set("regenerateGraph", next)}
                label="Regenerate the register layout on save"
                description="Rebuilds every qubit position, calibration value and coupler from the topology above. Hand-placed layouts will be lost."
              />
              {form.regenerateGraph ? (
                <p className="flex items-start gap-2 rounded-xl border border-amber/35 bg-[rgba(251,191,36,0.08)] px-3 py-2 text-[0.78rem] text-amber">
                  <IconWarning size={14} className="mt-0.5 shrink-0" />
                  {machine.qubits.length} qubits and {machine.couplers.length} couplers will be replaced.
                </p>
              ) : null}
              <Toggle
                checked={form.isPublic}
                onChange={(next) => set("isPublic", next)}
                label="Publish to the public gallery"
                description="Others can open this machine read-only, study the layout and star it."
              />
            </div>
          </Panel>

          <Panel>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-50">
              <IconBolt size={16} className="text-cyan" />
              Noise &amp; timing budget
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="T₁ relaxation (µs)">
                <TextInput value={form.coherenceT1Us} onChange={(value) => set("coherenceT1Us", value)} type="number" step="any" min={0.001} />
              </Field>
              <Field label="T₂ coherence (µs)">
                <TextInput value={form.coherenceT2Us} onChange={(value) => set("coherenceT2Us", value)} type="number" step="any" min={0.001} />
              </Field>
              <Field label="Operating temp (mK)">
                <TextInput value={form.operatingTemperatureMk} onChange={(value) => set("operatingTemperatureMk", value)} type="number" step="any" min={0.0001} />
              </Field>
              <Field label="1Q gate time (ns)">
                <TextInput value={form.oneQubitGateNs} onChange={(value) => set("oneQubitGateNs", value)} type="number" step="any" min={0.1} />
              </Field>
              <Field label="2Q gate time (ns)">
                <TextInput value={form.twoQubitGateNs} onChange={(value) => set("twoQubitGateNs", value)} type="number" step="any" min={0.1} />
              </Field>
              <Field label="Readout error">
                <TextInput value={form.readoutError} onChange={(value) => set("readoutError", value)} type="number" step="any" min={0} max={0.5} />
              </Field>
              <Field label="1Q gate error" hint={`fidelity ${formatPercent(1 - (Number(form.oneQubitError) || 0), 3)}`}>
                <TextInput value={form.oneQubitError} onChange={(value) => set("oneQubitError", value)} type="number" step="any" min={0} max={0.5} />
              </Field>
              <Field label="2Q gate error" hint={`fidelity ${formatPercent(1 - (Number(form.twoQubitError) || 0), 3)}`}>
                <TextInput value={form.twoQubitError} onChange={(value) => set("twoQubitError", value)} type="number" step="any" min={0} max={0.5} />
              </Field>
              <Field label="Ops inside T₂" hint="derived, not editable">
                <TextInput
                  value={formatNumber(((Number(form.coherenceT2Us) || 0) * 1000) / Math.max(0.1, Number(form.twoQubitGateNs) || 1), 0)}
                  onChange={() => undefined}
                  disabled
                />
              </Field>
            </div>
            {error ? (
              <p className="mt-4 rounded-xl border border-rose/40 bg-[rgba(251,113,133,0.1)] px-3.5 py-2.5 text-sm text-rose">
                {error}
              </p>
            ) : null}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel className="lg:sticky lg:top-24">
            <h2 className="text-base font-semibold text-slate-50">Predicted performance</h2>
            {metrics ? (
              <>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <StatTile label="Readiness" value={`${metrics.readinessScore}/100`} sub={`Grade ${metrics.grade}`} tone="good" />
                  <StatTile label="Quantum volume" value={metrics.quantumVolumeLabel.replace("QV ", "")} sub="estimate" tone="cyan" />
                  <StatTile label="2Q fidelity" value={formatPercent(metrics.twoQubitFidelity, 3)} sub={metrics.belowThreshold ? "below ECC threshold" : "above 1% threshold"} tone={metrics.belowThreshold ? "violet" : "bad"} />
                  <StatTile label="Logical qubits" value={String(metrics.logicalQubits)} sub={metrics.belowThreshold ? `d = ${metrics.surfaceCodeDistance}` : "not error correctable"} tone="amber" />
                </div>
                <div className="mt-4 space-y-1.5 border-t border-hairline/60 pt-4">
                  {metrics.highlights.map((item) => (
                    <div key={item.label} className="flex items-center justify-between gap-3 text-[0.76rem]">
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
              </>
            ) : null}
            <div className="mt-5 flex flex-wrap gap-2 border-t border-hairline/60 pt-4">
              <Badge tone="cyan">
                <IconGrid size={12} />
                {machine.qubits.length} placed
              </Badge>
              <Badge tone="violet">{machine.components.length} parts</Badge>
              <Badge tone="emerald">{machine.runs.length} runs</Badge>
            </div>
          </Panel>

          <Panel className="border-rose/30">
            <h2 className="text-base font-semibold text-rose">Danger zone</h2>
            <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
              Deleting removes the machine, its register, couplers, hardware line items and every stored simulation run.
              Export anything you want to keep first.
            </p>
            <button type="button" className="btn btn-danger mt-4 w-full" onClick={() => setConfirmDelete(true)}>
              <IconTrash size={15} />
              Delete this machine
            </button>
          </Panel>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${machine.name}?`}
        message="This action is permanent: the register, hardware list and all saved runs are removed."
        confirmLabel="Delete forever"
        busy={deleting}
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      />
    </form>
  );
}
