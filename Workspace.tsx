"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import CircuitPanel from "@/components/CircuitPanel";
import HardwarePanel from "@/components/HardwarePanel";
import OverviewPanel from "@/components/OverviewPanel";
import RegisterPanel from "@/components/RegisterPanel";
import RunsPanel from "@/components/RunsPanel";
import type { HeaderUser } from "@/components/SiteHeader";
import { Badge, ConfirmDialog, Panel, Spinner, Tabs } from "@/components/ui";
import {
  IconArrowLeft,
  IconBolt,
  IconGlobe,
  IconGrid,
  IconHistory,
  IconLayers,
  IconLock,
  IconPencil,
  IconRefresh,
  IconSave,
  IconStar,
  IconTrash,
} from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api, cn, modalityMeta, statusMeta, timeAgo, topologyLabel } from "@/lib/client";
import { computeMetrics, formatPercent, formatUsd } from "@/lib/metrics";
import type { ArchitectureWithRelations, CouplerSpec, QubitSpec } from "@/lib/types";

type TabKey = "overview" | "register" | "hardware" | "simulate" | "runs";

export default function Workspace({ id, viewer }: { id: string; viewer: HeaderUser | null }) {
  const router = useRouter();
  const toast = useToast();

  const [machine, setMachine] = useState<ArchitectureWithRelations | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");
  const [graph, setGraph] = useState<{ qubits: QubitSpec[]; couplers: CouplerSpec[] }>({ qubits: [], couplers: [] });
  const [dirty, setDirty] = useState(false);
  const [savingGraph, setSavingGraph] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api<{ architecture: ArchitectureWithRelations }>(`/api/architectures/${id}`);
      setMachine(data.architecture);
      setGraph({ qubits: data.architecture.qubits, couplers: data.architecture.couplers });
      setDirty(false);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load this machine");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api<{ architecture: ArchitectureWithRelations }>(`/api/architectures/${id}`);
        if (!active) return;
        setMachine(data.architecture);
        setGraph({ qubits: data.architecture.qubits, couplers: data.architecture.couplers });
        setDirty(false);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Could not load this machine");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const readOnly = !machine?.isOwner;
  const accent = machine ? modalityMeta(machine.modality).accent : "#22d3ee";

  const metrics = useMemo(() => {
    if (!machine) return null;
    const bomTotal = machine.components.reduce((sum, part) => sum + part.quantity * part.unitCostUsd, 0);
    return computeMetrics({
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
      installedRatio: machine.components.length
        ? machine.components.filter((part) => part.installed).length / machine.components.length
        : 0,
      runCount: machine.runs.length,
    });
  }, [machine]);

  async function saveGraph() {
    if (!machine) return;
    setSavingGraph(true);
    try {
      await api(`/api/architectures/${machine.id}/graph`, {
        method: "PUT",
        body: { qubits: graph.qubits, couplers: graph.couplers },
      });
      toast.push(
        `Register saved · ${graph.qubits.length} qubits · ${graph.couplers.length} couplers`,
        "success",
      );
      await load();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not save the register", "error");
    } finally {
      setSavingGraph(false);
    }
  }

  async function togglePublic() {
    if (!machine) return;
    setBusy(true);
    try {
      const data = await api<{ architecture: ArchitectureWithRelations }>(`/api/architectures/${machine.id}`, {
        method: "PATCH",
        body: { isPublic: !machine.isPublic },
      });
      setMachine(data.architecture);
      toast.push(
        data.architecture.isPublic
          ? "Published — this machine is now visible in the public gallery."
          : "Unpublished — this machine is private again.",
        "success",
      );
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not change visibility", "error");
    } finally {
      setBusy(false);
    }
  }

  async function toggleStar() {
    if (!machine) return;
    setBusy(true);
    try {
      const data = await api<{ starred: boolean; starCount: number }>(`/api/architectures/${machine.id}/star`, {
        method: "POST",
      });
      setMachine({ ...machine, starred: data.starred, starCount: data.starCount });
      toast.push(data.starred ? "Starred this design." : "Star removed.", "success");
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not star this machine", "error");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMachine() {
    if (!machine) return;
    setBusy(true);
    try {
      await api(`/api/architectures/${machine.id}`, { method: "DELETE" });
      toast.push(`${machine.name} was deleted along with its runs.`, "success");
      router.push("/dashboard");
      router.refresh();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not delete the machine", "error");
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="flex items-center gap-3 text-muted">
          <Spinner size={18} />
          Connecting to the cryostat…
        </div>
      </div>
    );
  }

  if (loadError || !machine) {
    return (
      <Panel className="mx-auto max-w-lg py-14 text-center">
        <span className="text-rose/80">
          <IconLock size={24} />
        </span>
        <h1 className="mt-3 text-lg font-semibold text-slate-50">Machine unavailable</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
          {loadError ?? "This design does not exist or is private to its owner."}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/dashboard" className="btn">
            <IconArrowLeft size={15} />
            Back to workshop
          </Link>
          <Link href="/explore" className="btn btn-primary">
            Browse the gallery
          </Link>
        </div>
      </Panel>
    );
  }

  const meta = modalityMeta(machine.modality);
  const status = statusMeta(machine.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href={machine.isOwner ? "/dashboard" : "/explore"} className="btn btn-ghost btn-sm -ml-2">
            <IconArrowLeft size={14} />
            {machine.isOwner ? "Workshop" : "Gallery"}
          </Link>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <h1 className="text-[clamp(1.5rem,3.6vw,2.3rem)] font-semibold leading-tight tracking-tight text-slate-50">
              {machine.name}
            </h1>
            {machine.codename ? (
              <span className="mono rounded-lg px-2 py-1 text-[0.68rem]" style={{ background: `${meta.accent}1f`, color: meta.accent }}>
                {machine.codename}
              </span>
            ) : null}
            <span className="chip" style={{ borderColor: `${status.color}66`, color: status.color }}>
              <span className="size-1.5 rounded-full" style={{ background: status.color }} />
              {status.label}
            </span>
            {machine.isPublic ? (
              <Badge tone="cyan">
                <IconGlobe size={12} /> public
              </Badge>
            ) : (
              <Badge tone="slate">
                <IconLock size={12} /> private
              </Badge>
            )}
          </div>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
            {machine.summary || "No design intent recorded yet."}
          </p>
          <p className="mono mt-2 text-[0.68rem] text-dim">
            {meta.label} · {topologyLabel(machine.topology)} · owned by {machine.ownerName} · updated{" "}
            {timeAgo(machine.updatedAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics ? (
            <div className="panel-tight hidden px-3.5 py-2 text-center sm:block">
              <p className="mono text-[0.58rem] uppercase tracking-[0.18em] text-dim">readiness</p>
              <p className="mono text-lg font-semibold" style={{ color: meta.accent }}>
                {metrics.grade}
                <span className="text-[0.7rem] text-slate-400"> {metrics.readinessScore}/100</span>
              </p>
            </div>
          ) : null}
          {machine.isOwner ? (
            <>
              <Link href={`/architectures/${machine.id}/edit`} className="btn btn-sm">
                <IconPencil size={14} />
                Edit specs
              </Link>
              <button type="button" className="btn btn-sm" onClick={togglePublic} disabled={busy}>
                {machine.isPublic ? <IconLock size={14} /> : <IconGlobe size={14} />}
                {machine.isPublic ? "Unpublish" : "Publish"}
              </button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <IconTrash size={14} />
                Delete
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-sm"
              onClick={toggleStar}
              disabled={busy}
              style={machine.starred ? { borderColor: "rgba(251,191,36,0.55)", background: "rgba(251,191,36,0.12)", color: "#fde68a" } : undefined}
            >
              <IconStar size={14} />
              <span className="mono">{machine.starCount}</span>
              {machine.starred ? "starred" : "star"}
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={load} disabled={loading} title="Reload from server">
            <IconRefresh size={14} />
          </button>
        </div>
      </div>

      {metrics ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Qubits", value: String(machine.qubits.length), sub: `${machine.couplers.length} couplers`, icon: <IconGrid size={14} /> },
            { label: "Quantum volume", value: metrics.quantumVolumeLog2 > 0 ? `2^${metrics.quantumVolumeLog2}` : "—", sub: "modelled estimate", icon: <IconBolt size={14} /> },
            { label: "2Q fidelity", value: formatPercent(metrics.twoQubitFidelity, 2), sub: `ε₂ = ${machine.twoQubitError.toExponential(1)}`, icon: <IconLayers size={14} /> },
            { label: "Logical qubits", value: String(metrics.logicalQubits), sub: metrics.belowThreshold ? `surface code d=${metrics.surfaceCodeDistance}` : "above ECC threshold", icon: <IconHistory size={14} /> },
            { label: "Hardware spend", value: formatUsd(metrics.bomTotalUsd), sub: `of ${formatUsd(machine.budgetUsd)} budget`, icon: <IconSave size={14} /> },
          ].map((tile) => (
            <div key={tile.label} className="panel-tight relative overflow-hidden p-3.5">
              <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `linear-gradient(90deg, transparent, ${meta.accent}, transparent)` }} />
              <div className="flex items-center justify-between">
                <p className="mono text-[0.58rem] uppercase tracking-[0.18em] text-dim">{tile.label}</p>
                <span style={{ color: meta.accent }}>{tile.icon}</span>
              </div>
              <p className="mono mt-1.5 text-lg font-semibold text-slate-50">{tile.value}</p>
              <p className="mt-0.5 text-[0.68rem] text-muted">{tile.sub}</p>
            </div>
          ))}
        </div>
      ) : null}

      <Tabs<TabKey>
        active={tab}
        onChange={setTab}
        tabs={[
          { value: "overview", label: "Overview", icon: <IconBolt size={14} /> },
          { value: "register", label: "Register", icon: <IconGrid size={14} />, count: machine.qubits.length },
          { value: "hardware", label: "Hardware", icon: <IconLayers size={14} />, count: machine.components.length },
          { value: "simulate", label: "Simulator", icon: <IconBolt size={14} /> },
          { value: "runs", label: "Run log", icon: <IconHistory size={14} />, count: machine.runs.length },
        ]}
      />

      {tab === "register" && dirty && !readOnly ? (
        <div className="sticky top-20 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber/40 bg-[rgba(20,16,6,0.92)] px-4 py-3 backdrop-blur">
          <p className="text-sm text-amber">
            Unsaved register changes · {graph.qubits.length} qubits · {graph.couplers.length} couplers
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setGraph({ qubits: machine.qubits, couplers: machine.couplers });
                setDirty(false);
              }}
              disabled={savingGraph}
            >
              Discard
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={saveGraph} disabled={savingGraph}>
              {savingGraph ? <Spinner size={13} /> : <IconSave size={14} />}
              Save register
            </button>
          </div>
        </div>
      ) : null}

      <div key={tab} className="fade-up">
        {tab === "overview" ? <OverviewPanel machine={machine} /> : null}
        {tab === "register" ? (
          <RegisterPanel
            qubits={graph.qubits}
            couplers={graph.couplers}
            topology={machine.topology}
            accent={meta.accent}
            readOnly={readOnly}
            onChange={(next) => {
              setGraph(next);
              setDirty(true);
            }}
          />
        ) : null}
        {tab === "hardware" ? (
          <HardwarePanel
            architectureId={machine.id}
            components={machine.components}
            budgetUsd={machine.budgetUsd}
            accent={meta.accent}
            readOnly={readOnly}
            onChanged={load}
          />
        ) : null}
        {tab === "simulate" ? (
          <CircuitPanel
            architectureId={machine.id}
            qubitCount={machine.qubitCount}
            accent={meta.accent}
            runs={machine.runs}
            readOnly={readOnly}
            onRunsChanged={load}
          />
        ) : null}
        {tab === "runs" ? (
          <RunsPanel runs={machine.runs} accent={meta.accent} readOnly={readOnly} onChanged={load} />
        ) : null}
      </div>

      {readOnly ? (
        <Panel className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-slate-100">Viewing a published design</p>
            <p className="mt-1 text-[0.8rem] text-muted">
              Read-only copy owned by {machine.ownerName}. Build your own machine to edit registers, budgets and run
              simulations.
            </p>
          </div>
          <Link href={viewer ? "/architectures/new" : "/register"} className={cn("btn btn-primary btn-sm")}>
            {viewer ? "Design my own" : "Create account"}
          </Link>
        </Panel>
      ) : null}

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${machine.name}?`}
        message={
          <>
            This permanently deletes the register ({machine.qubits.length} qubits, {machine.couplers.length} couplers),{" "}
            {machine.components.length} hardware line items and {machine.runs.length} saved simulation runs. There is no
            undo.
          </>
        }
        confirmLabel="Delete machine"
        busy={busy}
        onConfirm={deleteMachine}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
