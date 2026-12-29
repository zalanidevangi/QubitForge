"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import MachineCard from "@/components/MachineCard";
import type { HeaderUser } from "@/components/SiteHeader";
import { EmptyState, Panel, SelectInput } from "@/components/ui";
import { IconGlobe, IconPlus, IconSearch } from "@/components/icons";
import { useToast } from "@/components/Toast";
import { api } from "@/lib/client";
import { MODALITIES } from "@/lib/types";
import type { ArchitectureSummary } from "@/lib/server/summarise";

export default function ExploreClient({
  machines,
  viewer,
}: {
  machines: ArchitectureSummary[];
  viewer: HeaderUser | null;
}) {
  const toast = useToast();
  const [items, setItems] = useState(machines);
  const [query, setQuery] = useState("");
  const [modality, setModality] = useState("all");
  const [sort, setSort] = useState("stars");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = items.filter((machine) => {
      if (modality !== "all" && machine.modality !== modality) return false;
      if (!needle) return true;
      return (
        machine.name.toLowerCase().includes(needle) ||
        machine.codename.toLowerCase().includes(needle) ||
        machine.summary.toLowerCase().includes(needle) ||
        machine.ownerName.toLowerCase().includes(needle)
      );
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === "qubits") return b.qubitCount - a.qubitCount;
      if (sort === "recent") return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      return b.starCount - a.starCount || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
    return sorted;
  }, [items, query, modality, sort]);

  async function toggleStar(machine: ArchitectureSummary) {
    if (!viewer) {
      toast.push("Sign in to star a machine", "info");
      return;
    }
    setBusyId(machine.id);
    try {
      const data = await api<{ starred: boolean; starCount: number }>(`/api/architectures/${machine.id}/star`, {
        method: "POST",
      });
      setItems((current) =>
        current.map((item) =>
          item.id === machine.id ? { ...item, starred: data.starred, starCount: data.starCount } : item,
        ),
      );
      toast.push(
        data.starred ? `Starred ${machine.name}. Find it under Explore any time.` : `Removed your star from ${machine.name}.`,
        "success",
      );
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not star that machine", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mono text-[0.66rem] uppercase tracking-[0.28em] text-emerald/80">public gallery</p>
          <h1 className="mt-2 text-[clamp(1.7rem,4vw,2.6rem)] font-semibold leading-tight tracking-tight text-slate-50">
            Machines other researchers published
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Open any design read-only to study its register layout, coupler graph, hardware budget and simulation
            history. Star the ones worth copying.
          </p>
        </div>
        <Link href={viewer ? "/architectures/new" : "/register"} className="btn btn-primary">
          <IconPlus size={16} />
          {viewer ? "New machine" : "Create account"}
        </Link>
      </div>

      <Panel className="p-4">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_12rem_12rem]">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim">
              <IconSearch size={15} />
            </span>
            <input
              className="input pl-9"
              placeholder="Search designs, codenames, owners…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <SelectInput
            value={modality}
            onChange={setModality}
            options={[{ value: "all", label: "All modalities" }, ...MODALITIES.map((m) => ({ value: m.value, label: m.label }))]}
          />
          <SelectInput
            value={sort}
            onChange={setSort}
            options={[
              { value: "stars", label: "Most starred" },
              { value: "qubits", label: "Largest register" },
              { value: "recent", label: "Recently updated" },
            ]}
          />
        </div>
      </Panel>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<IconGlobe size={26} />}
          title={items.length === 0 ? "The gallery is empty" : "Nothing matches those filters"}
          message={
            items.length === 0
              ? "Be the first to publish a design: open one of your machines and flip the visibility switch."
              : "Try clearing the search box or switching modality."
          }
          action={
            items.length === 0 ? (
              <Link href={viewer ? "/dashboard" : "/register"} className="btn btn-primary btn-sm">
                {viewer ? "Go to my workshop" : "Create a machine"}
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setQuery("");
                  setModality("all");
                }}
              >
                Reset filters
              </button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((machine) => (
            <MachineCard key={machine.id} machine={machine} busyId={busyId} onStar={toggleStar} />
          ))}
        </div>
      )}
    </div>
  );
}
