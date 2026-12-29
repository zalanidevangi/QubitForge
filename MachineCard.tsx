"use client";

import Link from "next/link";

import { IconGlobe, IconLock, IconPencil, IconStar, IconTrash } from "@/components/icons";
import { Badge } from "@/components/ui";
import { cn, modalityMeta, statusMeta, timeAgo, topologyLabel } from "@/lib/client";
import { computeMetrics, formatPercent, formatUsd } from "@/lib/metrics";
import type { ArchitectureSummary } from "@/lib/server/summarise";

function ReadinessRing({ score, grade, accent }: { score: number; grade: string; accent: string }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, score)) / 100) * circumference;
  return (
    <div className="relative grid size-14 shrink-0 place-items-center">
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90">
        <circle cx="28" cy="28" r={radius} fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="4" />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={accent}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          style={{ filter: `drop-shadow(0 0 6px ${accent}aa)`, transition: "stroke-dasharray 600ms ease" }}
        />
      </svg>
      <span className="mono text-sm font-bold" style={{ color: accent }}>
        {grade}
      </span>
    </div>
  );
}

export default function MachineCard({
  machine,
  onDelete,
  onTogglePublic,
  onStar,
  busyId,
}: {
  machine: ArchitectureSummary;
  onDelete?: (machine: ArchitectureSummary) => void;
  onTogglePublic?: (machine: ArchitectureSummary) => void;
  onStar?: (machine: ArchitectureSummary) => void;
  busyId?: string | null;
}) {
  const meta = modalityMeta(machine.modality);
  const status = statusMeta(machine.status);
  const metrics = computeMetrics({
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
    couplerCount: machine.couplerCount,
    bomTotalUsd: machine.bomTotalUsd,
    installedRatio: machine.componentCount > 0 ? 0.5 : 0,
    runCount: machine.runCount,
  });

  const busy = busyId === machine.id;

  return (
    <article
      className="panel group relative flex flex-col overflow-hidden p-5 transition duration-300 hover:-translate-y-1"
      style={{ boxShadow: `0 26px 60px -44px ${meta.accent}` }}
    >
      <div
        className="absolute inset-x-0 top-0 h-[2px] opacity-80"
        style={{ background: `linear-gradient(90deg, transparent, ${meta.accent}, transparent)` }}
      />

      <div className="flex items-start gap-3">
        <ReadinessRing score={metrics.readinessScore} grade={metrics.grade} accent={meta.accent} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="mono truncate text-[0.6rem] uppercase tracking-[0.2em]" style={{ color: meta.accent }}>
              {machine.codename || meta.label}
            </p>
            {machine.isPublic ? (
              <span className="text-cyan/70" title="Published to the gallery">
                <IconGlobe size={13} />
              </span>
            ) : (
              <span className="text-dim" title="Private">
                <IconLock size={13} />
              </span>
            )}
          </div>
          <h3 className="mt-0.5 truncate text-[1.05rem] font-semibold tracking-tight text-slate-50">
            <Link href={`/architectures/${machine.id}`} className="hover:text-cyan">
              {machine.name}
            </Link>
          </h3>
          <p className="mt-1 text-[0.72rem] text-dim">
            {machine.isOwner ? "yours" : `by ${machine.ownerName}`} · updated {timeAgo(machine.updatedAt)}
          </p>
        </div>
      </div>

      <p className="mt-3 line-clamp-2 text-[0.82rem] leading-relaxed text-muted">
        {machine.summary || "No description yet — open the machine to document the design intent."}
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5">
        <Badge tone="cyan">{machine.qubitCount} qubits</Badge>
        <span className="chip" style={{ borderColor: `${status.color}66`, color: status.color }}>
          <span className="size-1.5 rounded-full" style={{ background: status.color }} />
          {status.label}
        </span>
        <span className="chip">{topologyLabel(machine.topology)}</span>
      </div>

      <dl className="mono mt-4 grid grid-cols-2 gap-2 text-[0.7rem] sm:grid-cols-4">
        {[
          { label: "QV est.", value: metrics.quantumVolumeLog2 > 0 ? `2^${metrics.quantumVolumeLog2}` : "—" },
          { label: "2Q fidelity", value: formatPercent(metrics.twoQubitFidelity, 2) },
          { label: "Couplers", value: String(machine.couplerCount) },
          { label: "BOM", value: formatUsd(metrics.bomTotalUsd) },
        ].map((item) => (
          <div key={item.label} className="panel-tight px-2.5 py-2">
            <dt className="text-[0.58rem] uppercase tracking-[0.16em] text-dim">{item.label}</dt>
            <dd className="mt-0.5 text-slate-100">{item.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-hairline/50 pt-4">
        <Link href={`/architectures/${machine.id}`} className="btn btn-sm">
          Open bench
        </Link>
        {machine.isOwner ? (
          <>
            <Link href={`/architectures/${machine.id}/edit`} className="btn btn-sm">
              <IconPencil size={14} />
              Edit
            </Link>
            {onTogglePublic ? (
              <button
                type="button"
                className={cn("btn btn-sm", machine.isPublic && "btn-ghost")}
                onClick={() => onTogglePublic(machine)}
                disabled={busy}
                title={machine.isPublic ? "Make private" : "Publish to gallery"}
              >
                {machine.isPublic ? <IconLock size={14} /> : <IconGlobe size={14} />}
                {machine.isPublic ? "Unpublish" : "Publish"}
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                className="btn btn-sm btn-danger ml-auto"
                onClick={() => onDelete(machine)}
                disabled={busy}
                title="Delete machine"
              >
                <IconTrash size={14} />
              </button>
            ) : null}
          </>
        ) : onStar ? (
          <button
            type="button"
            className={cn("btn btn-sm ml-auto", machine.starred && "text-amber")}
            onClick={() => onStar(machine)}
            disabled={busy}
            style={machine.starred ? { borderColor: "rgba(251,191,36,0.5)", background: "rgba(251,191,36,0.12)" } : undefined}
          >
            <IconStar size={14} />
            <span className="mono">{machine.starCount}</span>
          </button>
        ) : null}
      </div>
    </article>
  );
}
