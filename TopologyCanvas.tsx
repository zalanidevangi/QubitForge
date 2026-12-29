"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { IconGrid, IconLink, IconPlus, IconScissors, IconSparkle } from "@/components/icons";
import { Badge } from "@/components/ui";
import { cn, couplerLabel } from "@/lib/client";
import { autoLayout } from "@/lib/simulator";
import { QUBIT_STATUSES, type CouplerSpec, type QubitSpec } from "@/lib/types";

function errorTone(rate: number): string {
  if (rate < 0.004) return "#34d399";
  if (rate < 0.015) return "#fbbf24";
  return "#fb7185";
}

export default function TopologyCanvas({
  qubits,
  couplers,
  topology,
  accent,
  readOnly = false,
  selected,
  onSelect,
  onChange,
}: {
  qubits: QubitSpec[];
  couplers: CouplerSpec[];
  topology: string;
  accent: string;
  readOnly?: boolean;
  selected: number | null;
  onSelect: (index: number | null) => void;
  onChange: (next: { qubits: QubitSpec[]; couplers: CouplerSpec[] }) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [linkMode, setLinkMode] = useState(false);
  const [linkStart, setLinkStart] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const toCanvas = useCallback((event: { clientX: number; clientY: number }) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 50, y: 50 };
    return {
      x: Math.max(2, Math.min(98, ((event.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(2, Math.min(98, ((event.clientY - rect.top) / rect.height) * 100)),
    };
  }, []);

  const neighbours = useMemo(() => {
    const map = new Map<number, number[]>();
    for (const link of couplers) {
      map.set(link.qubitA, [...(map.get(link.qubitA) ?? []), link.qubitB]);
      map.set(link.qubitB, [...(map.get(link.qubitB) ?? []), link.qubitA]);
    }
    return map;
  }, [couplers]);

  function handlePointerDown(event: React.PointerEvent, index: number) {
    event.stopPropagation();
    if (readOnly) {
      onSelect(index);
      return;
    }
    if (linkMode) {
      if (linkStart === null) {
        setLinkStart(index);
        onSelect(index);
        return;
      }
      if (linkStart === index) {
        setLinkStart(null);
        return;
      }
      const a = Math.min(linkStart, index);
      const b = Math.max(linkStart, index);
      const exists = couplers.some((c) => c.qubitA === a && c.qubitB === b);
      onChange({
        qubits,
        couplers: exists
          ? couplers.filter((c) => !(c.qubitA === a && c.qubitB === b))
          : [...couplers, { qubitA: a, qubitB: b, kind: "fixed", couplingMhz: 12, errorRate: 0.006 }],
      });
      setLinkStart(null);
      onSelect(index);
      return;
    }
    onSelect(index);
    setDragging(index);
    (event.target as Element).setPointerCapture?.(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent) {
    if (dragging === null || readOnly) return;
    const point = toCanvas(event);
    onChange({
      qubits: qubits.map((q, i) => (i === dragging ? { ...q, x: Number(point.x.toFixed(2)), y: Number(point.y.toFixed(2)) } : q)),
      couplers,
    });
  }

  function endDrag() {
    setDragging(null);
  }

  function addQubit() {
    const index = qubits.length;
    if (index >= 64) return;
    const angle = index * 2.399;
    const radius = 8 + index * 1.4;
    onChange({
      qubits: [
        ...qubits,
        {
          qubitIndex: index,
          label: `Q${index}`,
          x: Number((50 + radius * Math.cos(angle)).toFixed(2)),
          y: Number((50 + radius * Math.sin(angle) * 0.8).toFixed(2)),
          frequencyGhz: Number((4.9 + (index % 9) * 0.13).toFixed(3)),
          t1Us: 80,
          t2Us: 60,
          oneQubitError: 0.0005,
          twoQubitError: 0.006,
          readoutError: 0.012,
          status: "calibrating",
        },
      ],
      couplers,
    });
    onSelect(index);
  }

  function removeSelected() {
    if (selected === null) return;
    onChange({
      qubits: qubits.filter((_, i) => i !== selected).map((q, i) => ({ ...q, qubitIndex: i })),
      couplers: couplers
        .filter((c) => c.qubitA !== selected && c.qubitB !== selected)
        .map((c) => ({
          ...c,
          qubitA: c.qubitA > selected ? c.qubitA - 1 : c.qubitA,
          qubitB: c.qubitB > selected ? c.qubitB - 1 : c.qubitB,
        })),
    });
    onSelect(null);
  }

  function relayout() {
    const positions = autoLayout(topology === "custom" ? "grid" : topology, qubits.length);
    onChange({
      qubits: qubits.map((q, i) => ({ ...q, x: positions[i]?.x ?? q.x, y: positions[i]?.y ?? q.y })),
      couplers,
    });
  }

  const selectedQubit = selected !== null ? qubits[selected] : null;

  return (
    <div className="space-y-3">
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className="btn btn-sm" onClick={addQubit} disabled={qubits.length >= 64}>
            <IconPlus size={14} />
            Add qubit
          </button>
          <button
            type="button"
            className={cn("btn btn-sm", linkMode && "btn-primary")}
            onClick={() => {
              setLinkMode((current) => !current);
              setLinkStart(null);
            }}
          >
            <IconLink size={14} />
            {linkMode ? (linkStart === null ? "Pick qubit A" : `Link from Q${linkStart}`) : "Coupler tool"}
          </button>
          <button type="button" className="btn btn-sm" onClick={relayout} title="Re-run the auto layout for this topology">
            <IconGrid size={14} />
            Auto-layout
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={removeSelected}
            disabled={selected === null}
            title="Remove selected qubit and its couplers"
          >
            <IconScissors size={14} />
            Remove qubit
          </button>
          <span className="mono ml-auto text-[0.66rem] text-dim">
            {qubits.length} qubits · {couplers.length} couplers
          </span>
        </div>
      ) : null}

      <div className={cn("relative mx-auto w-full", linkMode && !readOnly ? "cursor-crosshair" : "")}>
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          className="panel aspect-square w-full touch-none select-none"
          style={{ padding: "0.5rem" }}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onPointerDown={() => {
            if (!linkMode) onSelect(null);
          }}
        >
          <defs>
            <radialGradient id="qv-node" cx="35%" cy="30%">
              <stop offset="0%" stopColor="#f0fdff" />
              <stop offset="55%" stopColor={accent} />
              <stop offset="100%" stopColor="rgba(8,20,34,1)" />
            </radialGradient>
          </defs>

          <g opacity="0.35">
            {Array.from({ length: 11 }).map((_, i) => (
              <line key={`gx${i}`} x1={i * 10} y1="0" x2={i * 10} y2="100" stroke="#1e293b" strokeWidth="0.2" />
            ))}
            {Array.from({ length: 11 }).map((_, i) => (
              <line key={`gy${i}`} x1="0" y1={i * 10} x2="100" y2={i * 10} stroke="#1e293b" strokeWidth="0.2" />
            ))}
          </g>

          {couplers.map((link, index) => {
            const a = qubits[link.qubitA];
            const b = qubits[link.qubitB];
            if (!a || !b) return null;
            const tone = errorTone(link.errorRate);
            const active = selected !== null && (selected === link.qubitA || selected === link.qubitB);
            return (
              <g key={`${link.qubitA}-${link.qubitB}-${index}`}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="transparent"
                  strokeWidth="3.4"
                  className={readOnly ? "" : "cursor-pointer"}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    if (readOnly) return;
                    onChange({
                      qubits,
                      couplers: couplers.filter((_, i) => i !== index),
                    });
                  }}
                >
                  <title>{`Click to remove · ${couplerLabel(link.kind)} · ${(link.errorRate * 100).toFixed(2)}% error · ${link.couplingMhz} MHz`}</title>
                </line>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={tone}
                  strokeWidth={active ? 0.75 : 0.42}
                  strokeDasharray={link.kind === "tunable" ? "1.6 1.2" : link.kind === "photonic-link" ? "0.6 1.1" : undefined}
                  opacity={active ? 0.95 : 0.6}
                  pointerEvents="none"
                />
                <circle
                  cx={(a.x + b.x) / 2}
                  cy={(a.y + b.y) / 2}
                  r={active ? 1.1 : 0.75}
                  fill={tone}
                  opacity={active ? 0.95 : 0.55}
                  pointerEvents="none"
                />
              </g>
            );
          })}

          {linkStart !== null && qubits[linkStart] && hover !== null && qubits[hover] && hover !== linkStart ? (
            <line
              x1={qubits[linkStart].x}
              y1={qubits[linkStart].y}
              x2={qubits[hover].x}
              y2={qubits[hover].y}
              stroke={accent}
              strokeWidth="0.5"
              strokeDasharray="1.5 1.5"
              opacity="0.85"
              pointerEvents="none"
            />
          ) : null}

          {qubits.map((qubit, index) => {
            const status = QUBIT_STATUSES.find((s) => s.value === qubit.status) ?? QUBIT_STATUSES[0];
            const isSelected = selected === index;
            const degree = neighbours.get(index)?.length ?? 0;
            return (
              <g
                key={`${qubit.label}-${index}`}
                className="canvas-node"
                onPointerDown={(event) => handlePointerDown(event, index)}
                onPointerEnter={() => setHover(index)}
                onPointerLeave={() => setHover((current) => (current === index ? null : current))}
              >
                <title>
                  {`${qubit.label} · ${qubit.frequencyGhz} GHz · T1 ${qubit.t1Us} µs · T2 ${qubit.t2Us} µs · ε2 ${(qubit.twoQubitError * 100).toFixed(2)}% · ${degree} coupler(s)`}
                </title>
                {isSelected ? (
                  <circle cx={qubit.x} cy={qubit.y} r="6.4" fill="none" stroke={accent} strokeWidth="0.5" opacity="0.9" className="pulse-dot" />
                ) : null}
                <circle cx={qubit.x} cy={qubit.y} r="5" fill={accent} opacity="0.1" />
                <circle cx={qubit.x} cy={qubit.y} r="3.1" fill="url(#qv-node)" />
                <circle cx={qubit.x} cy={qubit.y} r="3.1" fill="none" stroke={status.color} strokeWidth="0.42" opacity="0.9" />
                <text
                  x={qubit.x}
                  y={qubit.y - 4.6}
                  textAnchor="middle"
                  fontSize="2.4"
                  className="mono"
                  fill={isSelected ? accent : "#94a3b8"}
                  pointerEvents="none"
                >
                  {qubit.label}
                </text>
                <text
                  x={qubit.x}
                  y={qubit.y + 7}
                  textAnchor="middle"
                  fontSize="1.9"
                  className="mono"
                  fill="#475569"
                  pointerEvents="none"
                >
                  {qubit.frequencyGhz.toFixed(2)} GHz
                </text>
              </g>
            );
          })}
        </svg>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
          <Badge tone="cyan">{topology}</Badge>
          {linkMode && !readOnly ? <Badge tone="amber">coupler tool active</Badge> : null}
        </div>
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2.5 text-[0.62rem] text-dim">
          {[
            { color: "#34d399", label: "<0.4% ε₂" },
            { color: "#fbbf24", label: "<1.5% ε₂" },
            { color: "#fb7185", label: "≥1.5% ε₂" },
          ].map((item) => (
            <span key={item.label} className="mono flex items-center gap-1">
              <span className="inline-block h-[2px] w-4 rounded-full" style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
        </div>
        {!readOnly ? (
          <div className="pointer-events-none absolute bottom-3 right-3 mono text-[0.6rem] text-dim">
            <IconSparkle size={11} className="mr-1 inline" />
            drag to move · click a coupler to cut it
          </div>
        ) : null}
      </div>

      {selectedQubit ? (
        <p className="hint">
          <span className="mono text-cyan">{selectedQubit.label}</span> selected · position (
          {selectedQubit.x.toFixed(1)}, {selectedQubit.y.toFixed(1)}) · {neighbours.get(selected ?? -1)?.length ?? 0} coupler
          {(neighbours.get(selected ?? -1)?.length ?? 0) === 1 ? "" : "s"} · tune its parameters in the inspector.
        </p>
      ) : (
        <p className="hint">
          {readOnly
            ? "Read-only view of a published design."
            : "Select a qubit to inspect and tune it, drag to reposition, or use the coupler tool to wire two qubits together."}
        </p>
      )}
    </div>
  );
}
