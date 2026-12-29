import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";

import HeroVisual from "@/components/HeroVisual";
import SiteHeader from "@/components/SiteHeader";
import { Badge, Panel } from "@/components/ui";
import {
  IconArrowRight,
  IconAtom,
  IconBolt,
  IconChip,
  IconGlobe,
  IconGrid,
  IconLayers,
  IconSparkle,
  IconThermo,
  IconWave,
} from "@/components/icons";
import { db } from "@/db";
import { architectures, couplers, runs, users } from "@/db/schema";
import { getCurrentUser, publicUser } from "@/lib/auth";
import { formatDate, modalityMeta, topologyLabel } from "@/lib/client";
import { MODALITIES } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "QubitForge — design your own quantum computer",
};

const FEATURES = [
  {
    icon: <IconGrid size={18} />,
    title: "Register canvas",
    body: "Place physical qubits on a 2D lattice, drag them around, tune frequencies, T₁/T₂ and per-qubit error rates, then draw couplers between any pair.",
    accent: "#22d3ee",
  },
  {
    icon: <IconWave size={18} />,
    title: "Noise-aware simulator",
    body: "Build a circuit from a 16-gate library, then run a real statevector simulation through your machine's error model, coherence window and coupler graph.",
    accent: "#a78bfa",
  },
  {
    icon: <IconLayers size={18} />,
    title: "Hardware bill of materials",
    body: "Budget the cryostat, control racks, lasers and wiring. Track what is installed, what is back-ordered and how much of the budget is left.",
    accent: "#f472b6",
  },
  {
    icon: <IconBolt size={18} />,
    title: "Error-correction maths",
    body: "Surface-code distance for a 1e-6 logical error rate, physical-to-logical overhead, and how many logical qubits your register can actually host.",
    accent: "#fbbf24",
  },
  {
    icon: <IconThermo size={18} />,
    title: "Figures of merit",
    body: "Quantum volume estimate, two-qubit gate operations inside the T₂ window, readout fidelity, cryogenic load and a composite readiness grade.",
    accent: "#34d399",
  },
  {
    icon: <IconGlobe size={18} />,
    title: "Public bench gallery",
    body: "Publish a design, let other researchers star it, fork ideas and compare your noise budget against everyone else's machine.",
    accent: "#60a5fa",
  },
];

const STEPS = [
  { step: "01", title: "Pick a modality", body: "Superconducting transmons, trapped ions, neutral atoms, photonics, silicon spins or a topological bet. Each seeds realistic default specs." },
  { step: "02", title: "Lay out the register", body: "Choose grid, heavy-hex, linear, ring, star or all-to-all topology — then hand-tune individual qubits and couplers on the canvas." },
  { step: "03", title: "Buy the hardware", body: "Add cryostats, AWG racks, HEMT amplifiers and vacuum pumps to the bill of materials and watch the readiness grade move." },
  { step: "04", title: "Run circuits", body: "Fire GHZ, QFT, Grover or your own gate soup at the model and read out probabilities, fidelity and the noise that ate it." },
];

export default async function HomePage() {
  const user = await getCurrentUser();

  const [statRow] = await db
    .select({
      researchers: sql<number>`(select count(*)::int from users)`,
      machines: sql<number>`(select count(*)::int from architectures)`,
      published: sql<number>`(select count(*)::int from architectures where is_public)`,
      physicalQubits: sql<number>`(select coalesce(sum(qubit_count), 0)::int from architectures)`,
      simulations: sql<number>`(select count(*)::int from runs)`,
      links: sql<number>`(select count(*)::int from couplers)`,
    })
    .from(users)
    .limit(1);

  const stats = statRow ?? { researchers: 0, machines: 0, published: 0, physicalQubits: 0, simulations: 0, links: 0 };

  const featured = await db
    .select({ architecture: architectures, owner: users })
    .from(architectures)
    .innerJoin(users, eq(users.id, architectures.userId))
    .where(eq(architectures.isPublic, true))
    .orderBy(desc(architectures.starCount), desc(architectures.updatedAt))
    .limit(3);

  const bestRun = async (id: string) => {
    const rows = await db
      .select({ value: sql<number>`coalesce(max(noisy_fidelity), 0)::float` })
      .from(runs)
      .where(eq(runs.architectureId, id));
    return rows[0]?.value ?? 0;
  };
  const featuredWithFidelity = await Promise.all(
    featured.map(async ({ architecture, owner }) => ({
      architecture,
      owner,
      fidelity: await bestRun(architecture.id),
    })),
  );

  return (
    <div className="min-h-screen">
      <SiteHeader user={user ? publicUser(user) : null} />

      <main className="mx-auto w-full max-w-7xl px-4 pb-24 sm:px-6">
        {/* Hero */}
        <section className="grid items-center gap-12 py-14 lg:grid-cols-[1.05fr_1fr] lg:py-20">
          <div className="fade-up">
            <span className="chip mono">
              <IconAtom size={13} />
              independent quantum engineering workbench
            </span>
            <h1 className="mt-5 text-[clamp(2.4rem,6vw,4.1rem)] font-semibold leading-[1.02] tracking-tight text-slate-50">
              Design your own
              <span className="gradient-text block">quantum computer.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[1.02rem] leading-relaxed text-muted">
              QubitForge gives solo researchers, students and hardware tinkerers a real bench: choose a qubit
              modality, lay out and wire the register, budget the cryogenics, then simulate circuits against the
              noise model you just built. Everything is saved to your account.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary">
                {user ? "Open my workshop" : "Start building free"}
                <IconArrowRight size={16} />
              </Link>
              <Link href="/explore" className="btn">
                Browse public machines
              </Link>
            </div>

            <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Researchers", value: stats.researchers },
                { label: "Machines built", value: stats.machines },
                { label: "Physical qubits", value: stats.physicalQubits },
                { label: "Simulations run", value: stats.simulations },
              ].map((item) => (
                <div key={item.label} className="panel-tight px-3.5 py-3">
                  <dt className="mono text-[0.6rem] uppercase tracking-[0.2em] text-dim">{item.label}</dt>
                  <dd className="mono mt-1 text-xl font-semibold text-slate-50">
                    {Number(item.value).toLocaleString("en-US")}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="fade-up lg:pl-4" style={{ animationDelay: "120ms" }}>
            <HeroVisual />
          </div>
        </section>

        {/* Features */}
        <section className="py-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mono text-[0.68rem] uppercase tracking-[0.28em] text-cyan/80">the bench</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
                Every subsystem of a real machine, editable
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              Not a toy diagram — the numbers you type feed the same equations used to characterise real
              hardware.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, index) => (
              <Panel key={feature.title} className="fade-up group relative overflow-hidden" >
                <div style={{ animationDelay: `${index * 60}ms` }}>
                  <span
                    className="grid size-10 place-items-center rounded-xl border"
                    style={{
                      borderColor: `${feature.accent}55`,
                      background: `${feature.accent}18`,
                      color: feature.accent,
                    }}
                  >
                    {feature.icon}
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-slate-50">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{feature.body}</p>
                </div>
              </Panel>
            ))}
          </div>
        </section>

        {/* Modalities */}
        <section className="py-12">
          <p className="mono text-[0.68rem] uppercase tracking-[0.28em] text-violet/80">choose your platform</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            Six qubit modalities, six very different engineering trades
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODALITIES.map((modality) => (
              <div
                key={modality.value}
                className="panel group relative overflow-hidden p-5 transition duration-300 hover:-translate-y-1"
                style={{ boxShadow: `0 24px 60px -40px ${modality.accent}` }}
              >
                <div
                  className="absolute inset-x-0 top-0 h-[2px] opacity-70"
                  style={{ background: `linear-gradient(90deg, transparent, ${modality.accent}, transparent)` }}
                />
                <div className="flex items-center gap-2.5">
                  <span
                    className="grid size-8 place-items-center rounded-lg border"
                    style={{ borderColor: `${modality.accent}55`, background: `${modality.accent}14`, color: modality.accent }}
                  >
                    <IconChip size={16} />
                  </span>
                  <h3 className="text-[0.98rem] font-semibold text-slate-50">{modality.label}</h3>
                </div>
                <p className="mt-3 text-[0.83rem] leading-relaxed text-muted">{modality.blurb}</p>
                <dl className="mono mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[0.72rem]">
                  <div className="flex justify-between">
                    <dt className="text-dim">2Q gate</dt>
                    <dd style={{ color: modality.accent }}>{modality.specs.twoQubitGateNs.toLocaleString()} ns</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-dim">2Q error</dt>
                    <dd style={{ color: modality.accent }}>{(modality.specs.twoQubitError * 100).toFixed(2)}%</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-dim">T₂</dt>
                    <dd style={{ color: modality.accent }}>
                      {modality.specs.coherenceT2Us >= 1000
                        ? `${(modality.specs.coherenceT2Us / 1000).toFixed(0)} ms`
                        : `${modality.specs.coherenceT2Us.toFixed(0)} µs`}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-dim">Stage</dt>
                    <dd style={{ color: modality.accent }}>
                      {modality.specs.operatingTemperatureMk >= 1e6
                        ? "room T"
                        : `${modality.specs.operatingTemperatureMk} mK`}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </section>

        {/* Featured public machines */}
        <section className="py-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mono text-[0.68rem] uppercase tracking-[0.28em] text-emerald/80">from the gallery</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
                {stats.published > 0 ? "Machines other researchers published" : "Publish the first public machine"}
              </h2>
            </div>
            <Link href="/explore" className="btn btn-sm">
              Open gallery
              <IconArrowRight size={15} />
            </Link>
          </div>

          {featuredWithFidelity.length === 0 ? (
            <Panel className="mt-6 flex flex-col items-center gap-3 py-12 text-center">
              <span className="text-cyan/70">
                <IconSparkle size={22} />
              </span>
              <p className="text-base font-semibold text-slate-100">No public designs yet</p>
              <p className="max-w-md text-sm text-muted">
                {stats.machines > 0
                  ? `${stats.machines} machine${stats.machines === 1 ? "" : "s"} exist in private workshops. Flip the publish switch to share one.`
                  : "Create an account and publish a design — it shows up here with live metrics."}
              </p>
              <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary btn-sm">
                {user ? "Go to workshop" : "Create your machine"}
              </Link>
            </Panel>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {featuredWithFidelity.map(({ architecture, owner, fidelity }) => {
                const meta = modalityMeta(architecture.modality);
                return (
                  <Link key={architecture.id} href={`/architectures/${architecture.id}`} className="group">
                    <Panel className="h-full transition duration-300 group-hover:-translate-y-1 group-hover:border-cyan/40">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="mono text-[0.6rem] uppercase tracking-[0.2em]" style={{ color: meta.accent }}>
                            {architecture.codename || meta.label}
                          </p>
                          <h3 className="mt-1 text-base font-semibold text-slate-50">{architecture.name}</h3>
                        </div>
                        <Badge tone="cyan">{architecture.qubitCount}Q</Badge>
                      </div>
                      <p className="mt-3 line-clamp-3 text-[0.83rem] leading-relaxed text-muted">
                        {architecture.summary || "No description yet."}
                      </p>
                      <div className="mono mt-4 grid grid-cols-3 gap-2 text-[0.7rem]">
                        <span className="panel-tight px-2 py-1.5 text-center text-cyan">
                          ★ {architecture.starCount}
                        </span>
                        <span className="panel-tight px-2 py-1.5 text-center text-violet">
                          F {(fidelity * 100).toFixed(1)}%
                        </span>
                        <span className="panel-tight px-2 py-1.5 text-center text-slate-300">
                          {topologyLabel(architecture.topology).split(" ")[0]}
                        </span>
                      </div>
                      <p className="mt-3 text-[0.7rem] text-dim">
                        by {owner.name} · updated {formatDate(architecture.updatedAt.toISOString())}
                      </p>
                    </Panel>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* How it works */}
        <section className="py-12">
          <p className="mono text-[0.68rem] uppercase tracking-[0.28em] text-cyan/80">workflow</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
            From blank bench to measured bitstring
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((item) => (
              <li key={item.step} className="panel-tight relative overflow-hidden p-5">
                <span className="mono absolute -right-2 -top-4 text-[3.5rem] font-bold text-[rgba(148,163,184,0.09)]">
                  {item.step}
                </span>
                <h3 className="text-sm font-semibold text-slate-50">{item.title}</h3>
                <p className="mt-2 text-[0.82rem] leading-relaxed text-muted">{item.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* CTA */}
        <section className="relative mt-8 overflow-hidden rounded-3xl border border-cyan/25 bg-[linear-gradient(120deg,rgba(34,211,238,0.12),rgba(167,139,250,0.14))] p-8 sm:p-12">
          <div className="sweep pointer-events-none absolute inset-0 overflow-hidden" />
          <div className="relative flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
                Your bench is one account away
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-200/85">
                Sign up and QubitForge provisions a five-qubit starter machine, complete with a dilution
                refrigerator line item and a pre-run GHZ experiment, so you can start editing immediately.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href={user ? "/architectures/new" : "/register"} className="btn btn-primary">
                {user ? "Design a new machine" : "Create free account"}
                <IconArrowRight size={16} />
              </Link>
              <Link href="/physics" className="btn">
                Read the field notes
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline/60 bg-[rgba(4,7,15,0.7)]">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg border border-cyan/40 bg-[rgba(34,211,238,0.1)] text-cyan">
              <IconAtom size={16} />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-100">QubitForge</p>
              <p className="mono text-[0.62rem] uppercase tracking-[0.2em] text-dim">
                {stats.links.toLocaleString("en-US")} couplers wired · {stats.simulations.toLocaleString("en-US")} runs
              </p>
            </div>
          </div>
          <nav className="flex flex-wrap items-center gap-4 text-sm text-muted">
            <Link href="/explore" className="hover:text-cyan">Explore</Link>
            <Link href="/physics" className="hover:text-cyan">Field notes</Link>
            <Link href={user ? "/dashboard" : "/login"} className="hover:text-cyan">
              {user ? "Workshop" : "Sign in"}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
