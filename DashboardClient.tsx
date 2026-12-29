"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import type { HeaderUser } from "@/components/SiteHeader";
import MachineCard from "@/components/MachineCard";
import { ConfirmDialog, EmptyState, Panel, SelectInput, Spinner } from "@/components/ui";
import { IconAtom, IconChip, IconGrid, IconPlus, IconSearch, IconWave } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api, cn } from "@/lib/client";
import { formatUsd } from "@/lib/metrics";
import type { ArchitectureSummary } from "@/lib/server/summarise";
import { MODALITIES, STATUSES } from "@/lib/types";

type SortKey = "recent" | "qubits" | "readiness" | "name";

export default function DashboardClient({ user }: { user: HeaderUser }) {
  const toast = useToast();
  const [machines, setMachines] = useState<ArchitectureSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [modality, setModality] = useState("all");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState<SortKey>("recent");
  const [pendingDelete, setPendingDelete] = useState<ArchitectureSummary | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await api<{ items: ArchitectureSummary[] }>("/api/architectures?scope=mine");
        if (active) setMachines(data.items);
      } catch (error) {
        if (active) toast.push(error instanceof Error ? error.message : "Could not load your workshop", "error");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [toast]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = machines.filter((machine) => {
      if (modality !== "all" && machine.modality !== modality) return false;
      if (status !== "all" && machine.status !== status) return false;
      if (!needle) return true;
      return (
        machine.name.toLowerCase().includes(needle) ||
        machine.codename.toLowerCase().includes(needle) ||
        machine.summary.toLowerCase().includes(needle) ||
        machine.topology.toLowerCase().includes(needle)
      );
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === "qubits") return b.qubitCount - a.qubitCount;
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "readiness") return b.runCount * 100 + b.qubitCount - (a.runCount * 100 + a.qubitCount);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    return sorted;
  }, [machines, query, modality, status, sort]);

  const totals = useMemo(() => {
    return machines.reduce(
      (acc, machine) => ({
        qubits: acc.qubits + machine.qubitCount,
        couplers: acc.couplers + machine.couplerCount,
        runs: acc.runs + machine.runCount,
        bom: acc.bom + machine.bomTotalUsd,
        published: acc.published + (machine.isPublic ? 1 : 0),
        parts: acc.parts + machine.componentCount,
      }),
      { qubits: 0, couplers: 0, runs: 0, bom: 0, published: 0, parts: 0 },
    );
  }, [machines]);

  async function togglePublic(machine: ArchitectureSummary) {
    setBusyId(machine.id);
    try {
      await api(`/api/architectures/${machine.id}`, { method: "PATCH", body: { isPublic: !machine.isPublic } });
      setMachines((current) =>
        current.map((item) => (item.id === machine.id ? { ...item, isPublic: !item.isPublic } : item)),
      );
      toast.push(
        machine.isPublic ? `${machine.name} is private again.` : `${machine.name} is now visible in the gallery.`,
        "success",
      );
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not update visibility", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusyId(pendingDelete.id);
    try {
      await api(`/api/architectures/${pendingDelete.id}`, { method: "DELETE" });
      setMachines((current) => current.filter((item) => item.id !== pendingDelete.id));
      toast.push(`${pendingDelete.name} and all of its runs were deleted.`, "success");
      setPendingDelete(null);
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not delete the machine", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mono text-[0.66rem] uppercase tracking-[0.28em] text-cyan/80">workshop</p>
          <h1 className="mt-2 text-[clamp(1.7rem,4vw,2.6rem)] font-semibold leading-tight tracking-tight text-slate-50">
            {user.name.split(" ")[0]}&rsquo;s quantum benches
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            {machines.length === 0
              ? "Nothing on the bench yet. Spin up a machine and start laying out qubits."
              : `${machines.length} design${machines.length === 1 ? "" : "s"} stored · ${totals.runs} simulation${totals.runs === 1 ? "" : "s"} logged · ${formatUsd(totals.bom)} of hardware budgeted`}
          </p>
        </div>
        <Link href="/architectures/new" className="btn btn-primary">
          <IconPlus size={16} />
          New machine
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Physical qubits", value: totals.qubits, icon: <IconChip size={15} />, accent: "#22d3ee", sub: `${totals.couplers} couplers wired` },
          { label: "Machines", value: machines.length, icon: <IconAtom size={15} />, accent: "#a78bfa", sub: `${totals.published} published` },
          { label: "Simulations", value: totals.runs, icon: <IconWave size={15} />, accent: "#34d399", sub: "statevector runs logged" },
          { label: "Hardware budget", value: formatUsd(totals.bom), icon: <IconGrid size={15} />, accent: "#fbbf24", sub: `${totals.parts} line items` },
        ].map((tile) => (
          <div key={tile.label} className="panel-tight relative overflow-hidden p-4">
            <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `linear-gradient(90deg, transparent, ${tile.accent}, transparent)` }} />
            <div className="flex items-center justify-between">
              <p className="mono text-[0.6rem] uppercase tracking-[0.2em] text-dim">{tile.label}</p>
              <span style={{ color: tile.accent }}>{tile.icon}</span>
            </div>
            <p className="mono mt-2 text-2xl font-semibold" style={{ color: tile.accent }}>
              {tile.value}
            </p>
            <p className="mt-1 text-[0.7rem] text-muted">{tile.sub}</p>
          </div>
        ))}
      </div>

      <Panel className="p-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_11rem_12rem_11rem]">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim">
              <IconSearch size={15} />
            </span>
            <input
              className="input pl-9"
              placeholder="Search machines, codenames, summaries…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <SelectInput
            value={modality}
            onChange={(value) => setModality(value)}
            options={[{ value: "all", label: "All modalities" }, ...MODALITIES.map((m) => ({ value: m.value, label: m.label }))]}
          />
          <SelectInput
            value={status}
            onChange={(value) => setStatus(value)}
            options={[{ value: "all", label: "Any status" }, ...STATUSES.map((s) => ({ value: s.value, label: s.label }))]}
          />
          <SelectInput
            value={sort}
            onChange={(value) => setSort(value as SortKey)}
            options={[
              { value: "recent", label: "Recently updated" },
              { value: "qubits", label: "Largest register" },
              { value: "readiness", label: "Most active" },
              { value: "name", label: "Name A–Z" },
            ]}
          />
        </div>
        {(query || modality !== "all" || status !== "all") && (
          <div className="mt-3 flex items-center gap-2">
            <span className="hint">
              Showing {filtered.length} of {machines.length}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setQuery("");
                setModality("all");
                setStatus("all");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </Panel>

      {loading ? (
        <Panel className="flex items-center justify-center gap-3 py-20 text-muted">
          <Spinner size={18} />
          Warming up the cryostat…
        </Panel>
      ) : filtered.length === 0 ? (
        machines.length === 0 ? (
          <EmptyState
            icon={<IconAtom size={26} />}
            title="Your workshop is empty"
            message="Create your first machine: pick a qubit modality, choose a coupler topology and QubitForge will generate the register, seed a hardware budget and hand you a running simulator."
            action={
              <Link href="/architectures/new" className="btn btn-primary">
                <IconPlus size={16} />
                Build machine #1
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={<IconSearch size={24} />}
            title="No machines match those filters"
            message="Try a different search term, or reset the modality and status filters to see your whole workshop."
            action={
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setQuery("");
                  setModality("all");
                  setStatus("all");
                }}
              >
                Reset filters
              </button>
            }
          />
        )
      ) : (
        <div className={cn("grid gap-4", "md:grid-cols-2 xl:grid-cols-3")}>
          {filtered.map((machine) => (
            <MachineCard
              key={machine.id}
              machine={machine}
              busyId={busyId}
              onDelete={setPendingDelete}
              onTogglePublic={togglePublic}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Delete ${pendingDelete?.name ?? "machine"}?`}
        message={
          <>
            This permanently removes the register layout, every coupler, all{" "}
            <strong className="text-slate-200">{pendingDelete?.componentCount ?? 0}</strong> hardware line items and{" "}
            <strong className="text-slate-200">{pendingDelete?.runCount ?? 0}</strong> stored simulation runs. This
            cannot be undone.
          </>
        }
        confirmLabel="Delete machine"
        busy={busyId === pendingDelete?.id}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
