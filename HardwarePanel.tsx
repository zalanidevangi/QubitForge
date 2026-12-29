"use client";

import { useMemo, useState } from "react";

import {
  Badge,
  ConfirmDialog,
  Field,
  Modal,
  Panel,
  ProgressBar,
  Spinner,
  StatTile,
  TextInput,
  TextArea,
  SelectInput,
  Toggle,
} from "@/components/ui";
import { IconCheck, IconPencil, IconPlus, IconTrash } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api, categoryLabel, cn } from "@/lib/client";
import { formatUsd } from "@/lib/metrics";
import { COMPONENT_CATEGORIES, type ComponentRow } from "@/lib/types";

const EMPTY_FORM = {
  name: "",
  category: "control",
  quantity: "1",
  unitCostUsd: "0",
  supplier: "",
  notes: "",
  installed: false,
};

export default function HardwarePanel({
  architectureId,
  components,
  budgetUsd,
  accent,
  readOnly = false,
  onChanged,
}: {
  architectureId: string;
  components: ComponentRow[];
  budgetUsd: number;
  accent: string;
  readOnly?: boolean;
  onChanged?: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [editing, setEditing] = useState<ComponentRow | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ComponentRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const totals = useMemo(() => {
    const cost = components.reduce((sum, part) => sum + part.quantity * part.unitCostUsd, 0);
    const installed = components.filter((part) => part.installed).length;
    return {
      cost,
      installed,
      installedRatio: components.length > 0 ? installed / components.length : 0,
      remaining: budgetUsd - cost,
    };
  }, [components, budgetUsd]);

  const byCategory = useMemo(() => {
    const map = new Map<string, ComponentRow[]>();
    for (const part of components) map.set(part.category, [...(map.get(part.category) ?? []), part]);
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [components]);

  async function createPart(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api(`/api/architectures/${architectureId}/components`, {
        method: "POST",
        body: {
          name: form.name,
          category: form.category,
          quantity: Number(form.quantity) || 1,
          unitCostUsd: Number(form.unitCostUsd) || 0,
          supplier: form.supplier,
          notes: form.notes,
          installed: form.installed,
        },
      });
      toast.push(`${form.name} added to the bill of materials`, "success");
      setForm({ ...EMPTY_FORM });
      onChanged?.();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not add the component", "error");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setBusyId(editing.id);
    try {
      await api(`/api/components/${editing.id}`, {
        method: "PATCH",
        body: {
          name: editing.name,
          category: editing.category,
          quantity: editing.quantity,
          unitCostUsd: editing.unitCostUsd,
          supplier: editing.supplier,
          notes: editing.notes,
          installed: editing.installed,
        },
      });
      toast.push("Component updated", "success");
      setEditing(null);
      onChanged?.();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not save the component", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleInstalled(part: ComponentRow) {
    setBusyId(part.id);
    try {
      await api(`/api/components/${part.id}`, { method: "PATCH", body: { installed: !part.installed } });
      toast.push(part.installed ? `${part.name} marked as back-ordered` : `${part.name} installed on the bench`, "success");
      onChanged?.();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not update the component", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusyId(pendingDelete.id);
    try {
      await api(`/api/components/${pendingDelete.id}`, { method: "DELETE" });
      toast.push(`${pendingDelete.name} removed from the BOM`, "success");
      setPendingDelete(null);
      onChanged?.();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not delete the component", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile label="BOM total" value={formatUsd(totals.cost)} sub={`${components.length} line items`} tone="amber" />
          <StatTile
            label="Budget envelope"
            value={formatUsd(budgetUsd)}
            sub={totals.remaining >= 0 ? `${formatUsd(totals.remaining)} remaining` : `${formatUsd(-totals.remaining)} over budget`}
            tone={totals.remaining >= 0 ? "cyan" : "bad"}
          />
          <StatTile
            label="Installed"
            value={`${totals.installed}/${components.length}`}
            sub={`${(totals.installedRatio * 100).toFixed(0)}% of the rack built`}
            tone={totals.installedRatio > 0.7 ? "good" : "warn"}
          />
          <StatTile
            label="Most expensive"
            value={formatUsd(Math.max(0, ...components.map((part) => part.quantity * part.unitCostUsd)))}
            sub={components.length ? components.slice().sort((a, b) => b.quantity * b.unitCostUsd - a.quantity * a.unitCostUsd)[0].name.slice(0, 28) : "nothing budgeted"}
            tone="violet"
          />
        </div>

        <Panel>
          <div className="mb-3">
            <ProgressBar
              value={Math.min(100, (totals.cost / Math.max(budgetUsd, 1)) * 100)}
              tone={totals.cost > budgetUsd ? "#fb7185" : accent}
              label="Budget consumed"
            />
          </div>
          <div className="mb-4">
            <ProgressBar value={totals.installedRatio * 100} tone="#34d399" label="Build completion" />
          </div>

          {byCategory.length === 0 ? (
            <p className="hint py-6 text-center">
              No hardware yet. Add the cryostat, control electronics, lasers and wiring you would actually buy.
            </p>
          ) : (
            <div className="space-y-5">
              {byCategory.map(([category, parts]) => (
                <div key={category}>
                  <div className="mb-2 flex items-center gap-2">
                    <p className="mono text-[0.62rem] uppercase tracking-[0.2em] text-dim">{categoryLabel(category)}</p>
                    <span className="h-px flex-1 bg-[rgba(148,163,184,0.16)]" />
                    <span className="mono text-[0.66rem] text-slate-400">
                      {formatUsd(parts.reduce((sum, part) => sum + part.quantity * part.unitCostUsd, 0))}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {parts.map((part) => (
                      <div
                        key={part.id}
                        className={cn(
                          "panel-tight flex flex-wrap items-start gap-3 p-3.5 transition",
                          part.installed ? "border-emerald/30" : "",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => !readOnly && toggleInstalled(part)}
                          disabled={readOnly || busyId === part.id}
                          title={part.installed ? "Mark as not installed" : "Mark as installed"}
                          className={cn(
                            "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border transition",
                            part.installed
                              ? "border-emerald/60 bg-[rgba(52,211,153,0.16)] text-emerald"
                              : "border-hairline bg-[rgba(148,163,184,0.08)] text-dim hover:border-cyan/50 hover:text-cyan",
                          )}
                        >
                          {busyId === part.id ? <Spinner size={13} /> : <IconCheck size={14} />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className={cn("text-sm font-semibold", part.installed ? "text-slate-100" : "text-slate-300")}>
                              {part.name}
                            </p>
                            <Badge tone={part.installed ? "emerald" : "slate"}>{part.quantity}×</Badge>
                            {part.supplier ? <span className="chip">{part.supplier}</span> : null}
                          </div>
                          {part.notes ? <p className="mt-1 text-[0.78rem] leading-relaxed text-muted">{part.notes}</p> : null}
                          <p className="mono mt-1.5 text-[0.68rem] text-dim">
                            {formatUsd(part.unitCostUsd)} each · {formatUsd(part.quantity * part.unitCostUsd)} total
                          </p>
                        </div>

                        {!readOnly ? (
                          <div className="flex items-center gap-1">
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(part)} title="Edit component">
                              <IconPencil size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm text-rose hover:bg-[rgba(251,113,133,0.14)]"
                              onClick={() => setPendingDelete(part)}
                              title="Delete component"
                            >
                              <IconTrash size={14} />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {!readOnly ? (
        <Panel className="h-fit xl:sticky xl:top-24">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg border border-amber/40 bg-[rgba(251,191,36,0.12)] text-amber">
              <IconPlus size={16} />
            </span>
            <h3 className="text-base font-semibold text-slate-50">Add hardware</h3>
          </div>
          <form className="mt-4 space-y-3" onSubmit={createPart}>
            <Field label="Component">
              <TextInput
                value={form.name}
                onChange={(value) => setForm({ ...form, name: value })}
                placeholder="Microwave source, 8-channel"
              />
            </Field>
            <Field label="Category">
              <SelectInput
                value={form.category}
                onChange={(value) => setForm({ ...form, category: value })}
                options={COMPONENT_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Quantity">
                <TextInput
                  value={form.quantity}
                  onChange={(value) => setForm({ ...form, quantity: value })}
                  type="number"
                  min={1}
                  step="1"
                />
              </Field>
              <Field label="Unit cost (USD)">
                <TextInput
                  value={form.unitCostUsd}
                  onChange={(value) => setForm({ ...form, unitCostUsd: value })}
                  type="number"
                  min={0}
                  step="any"
                />
              </Field>
            </div>
            <Field label="Supplier" hint="Optional">
              <TextInput value={form.supplier} onChange={(value) => setForm({ ...form, supplier: value })} placeholder="Zurich Instruments" />
            </Field>
            <Field label="Notes">
              <TextArea value={form.notes} onChange={(value) => setForm({ ...form, notes: value })} rows={3} placeholder="Noise figure, channel count, lead time…" />
            </Field>
            <Toggle
              checked={form.installed}
              onChange={(next) => setForm({ ...form, installed: next })}
              label="Already installed"
              description="Counts towards build completion."
            />
            <button type="submit" className="btn btn-primary w-full" disabled={busy || form.name.trim().length < 2}>
              {busy ? <Spinner size={14} /> : <IconPlus size={15} />}
              Add to bill of materials
            </button>
          </form>
        </Panel>
      ) : null}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Edit component"
        description="Update the spec, quantity or cost of this hardware line item."
        footer={
          <>
            <button type="button" className="btn" onClick={() => setEditing(null)} disabled={busyId === editing?.id}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={saveEdit} disabled={busyId === editing?.id || !editing || editing.name.trim().length < 2}>
              {busyId === editing?.id ? <Spinner size={14} /> : null}
              Save component
            </button>
          </>
        }
      >
        {editing ? (
          <div className="space-y-3">
            <Field label="Component">
              <TextInput value={editing.name} onChange={(value) => setEditing({ ...editing, name: value })} />
            </Field>
            <Field label="Category">
              <SelectInput
                value={editing.category}
                onChange={(value) => setEditing({ ...editing, category: value })}
                options={COMPONENT_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Quantity">
                <TextInput
                  value={editing.quantity}
                  onChange={(value) => setEditing({ ...editing, quantity: Math.round(Number(value) || 1) })}
                  type="number"
                  min={1}
                  step="1"
                />
              </Field>
              <Field label="Unit cost (USD)">
                <TextInput
                  value={editing.unitCostUsd}
                  onChange={(value) => setEditing({ ...editing, unitCostUsd: Number(value) || 0 })}
                  type="number"
                  min={0}
                  step="any"
                />
              </Field>
            </div>
            <Field label="Supplier">
              <TextInput value={editing.supplier} onChange={(value) => setEditing({ ...editing, supplier: value })} />
            </Field>
            <Field label="Notes">
              <TextArea value={editing.notes} onChange={(value) => setEditing({ ...editing, notes: value })} rows={3} />
            </Field>
            <Toggle
              checked={editing.installed}
              onChange={(next) => setEditing({ ...editing, installed: next })}
              label="Installed on the bench"
            />
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Remove ${pendingDelete?.name ?? "component"}?`}
        message="This deletes the line item from the bill of materials and updates the budget totals."
        confirmLabel="Remove component"
        busy={busyId === pendingDelete?.id}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
