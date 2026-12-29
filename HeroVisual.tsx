const NODES = [
  { x: 96, y: 118, label: "Q0" },
  { x: 178, y: 92, label: "Q1" },
  { x: 258, y: 132, label: "Q2" },
  { x: 168, y: 186, label: "Q3" },
  { x: 250, y: 218, label: "Q4" },
  { x: 336, y: 176, label: "Q5" },
];

const LINKS = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 3],
  [3, 4],
  [2, 5],
  [4, 5],
  [1, 4],
];

const BARS = [42, 8, 5, 3, 74, 9, 4, 6, 3, 2, 68, 7];

export default function HeroVisual() {
  return (
    <div className="relative">
      <div className="panel relative overflow-hidden p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-rose/70" />
            <span className="size-2 rounded-full bg-amber/70" />
            <span className="size-2 rounded-full bg-emerald/70" />
            <span className="mono ml-2 text-[0.62rem] uppercase tracking-[0.22em] text-dim">
              cryo-lab · bench 01
            </span>
          </div>
          <span className="mono text-[0.62rem] text-cyan/80">15 mK · stable</span>
        </div>

        <svg viewBox="0 0 460 300" className="mt-3 w-full" role="img" aria-label="Quantum register layout preview">
          <defs>
            <linearGradient id="hv-link" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.65" />
            </linearGradient>
            <radialGradient id="hv-node" cx="35%" cy="30%">
              <stop offset="0%" stopColor="#e0faff" />
              <stop offset="55%" stopColor="#22d3ee" />
              <stop offset="100%" stopColor="#0e7490" />
            </radialGradient>
            <linearGradient id="hv-bar" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          <g opacity="0.28">
            {Array.from({ length: 15 }).map((_, i) => (
              <line key={`v${i}`} x1={i * 32 + 8} y1="6" x2={i * 32 + 8} y2="294" stroke="#334155" strokeWidth="0.5" />
            ))}
            {Array.from({ length: 10 }).map((_, i) => (
              <line key={`h${i}`} x1="4" y1={i * 32 + 8} x2="456" y2={i * 32 + 8} stroke="#334155" strokeWidth="0.5" />
            ))}
          </g>

          <g stroke="url(#hv-link)" strokeWidth="1.6" opacity="0.75">
            {LINKS.map(([a, b], i) => (
              <line
                key={`${a}-${b}`}
                x1={NODES[a].x}
                y1={NODES[a].y}
                x2={NODES[b].x}
                y2={NODES[b].y}
                strokeDasharray="4 5"
                style={{ animation: `qf-pulse ${2.4 + i * 0.22}s ease-in-out infinite` }}
              />
            ))}
          </g>

          {NODES.map((node, i) => (
            <g key={node.label}>
              <circle
                cx={node.x}
                cy={node.y}
                r="17"
                fill="#22d3ee"
                opacity="0.12"
                style={{ animation: `qf-pulse ${3 + i * 0.3}s ease-in-out infinite` }}
              />
              <circle cx={node.x} cy={node.y} r="9.5" fill="url(#hv-node)" />
              <text
                x={node.x}
                y={node.y - 16}
                textAnchor="middle"
                className="mono"
                fontSize="8.5"
                fill="#94a3b8"
                letterSpacing="0.08em"
              >
                {node.label}
              </text>
            </g>
          ))}

          {/* Bloch sphere */}
          <g transform="translate(378 74)" className="float-slow">
            <circle r="34" fill="rgba(34,211,238,0.06)" stroke="rgba(148,163,184,0.45)" strokeWidth="1" />
            <ellipse rx="34" ry="12" fill="none" stroke="rgba(148,163,184,0.32)" strokeWidth="0.9" />
            <ellipse rx="12" ry="34" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="0.9" />
            <line x1="0" y1="-38" x2="0" y2="38" stroke="rgba(148,163,184,0.35)" strokeWidth="0.8" />
            <line x1="-38" y1="0" x2="38" y2="0" stroke="rgba(148,163,184,0.35)" strokeWidth="0.8" />
            <line x1="0" y1="0" x2="20" y2="-24" stroke="#f472b6" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="20" cy="-24" r="3.4" fill="#f472b6" />
            <text x="0" y="-42" textAnchor="middle" className="mono" fontSize="7.5" fill="#64748b">
              |0⟩
            </text>
            <text x="0" y="50" textAnchor="middle" className="mono" fontSize="7.5" fill="#64748b">
              |1⟩
            </text>
          </g>

          {/* Histogram */}
          <g transform="translate(56 236)">
            <text x="-46" y="-4" className="mono" fontSize="8" fill="#64748b" letterSpacing="0.12em">
              SHOTS
            </text>
            {BARS.map((value, i) => (
              <rect
                key={i}
                x={i * 30}
                y={-value}
                width="18"
                height={value}
                rx="3"
                fill="url(#hv-bar)"
                style={{ animation: `qf-pulse ${2 + i * 0.18}s ease-in-out infinite` }}
              />
            ))}
            <line x1="-4" y1="2" x2="360" y2="2" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
            {["000", "001", "010", "011", "100", "101", "110", "111", "000", "010", "100", "111"].map((b, i) => (
              <text key={`${b}-${i}`} x={i * 30 + 9} y="16" textAnchor="middle" className="mono" fontSize="7" fill="#475569">
                {b}
              </text>
            ))}
          </g>
        </svg>

        <div className="mt-2 grid grid-cols-3 gap-2">
          {[
            { label: "2Q fidelity", value: "99.42%" },
            { label: "T₂ window", value: "60 µs" },
            { label: "Est. QV", value: "2^8" },
          ].map((item) => (
            <div key={item.label} className="panel-tight px-3 py-2">
              <p className="mono text-[0.58rem] uppercase tracking-[0.18em] text-dim">{item.label}</p>
              <p className="mono mt-0.5 text-sm text-cyan">{item.value}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="pointer-events-none absolute -inset-6 -z-10 rounded-[2rem] bg-[radial-gradient(circle_at_50%_20%,rgba(34,211,238,0.18),transparent_65%)] blur-2xl" />
    </div>
  );
}
