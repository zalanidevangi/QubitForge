"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { IconArrowRight, IconAtom, IconBolt, IconLock, IconUser } from "@/components/icons";
import { Badge, Field, Panel, Spinner, TextInput } from "@/components/ui";
import { api } from "@/lib/client";
import { useToast } from "@/components/Toast";

const PERKS = [
  { icon: <IconAtom size={15} />, title: "Starter bench included", body: "Every new account gets a five-qubit superconducting machine with a cryostat line item and a pre-run GHZ experiment." },
  { icon: <IconBolt size={15} />, title: "Real simulation engine", body: "Statevector simulation up to 12 qubits with depolarising gate noise, readout error and T₂ decay from your own specs." },
  { icon: <IconLock size={15} />, title: "Private by default", body: "Designs stay in your workshop until you flip the publish switch and share them with the gallery." },
];

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === "register";

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (isRegister && password !== confirm) {
      setError("Passwords do not match");
      return;
    }

    setBusy(true);
    try {
      const payload = isRegister ? { name, email, password } : { email, password };
      const data = await api<{ user: { name: string }; architectureId?: string }>(
        `/api/auth/${isRegister ? "register" : "login"}`,
        { method: "POST", body: payload },
      );
      toast.push(
        isRegister
          ? `Welcome to the bench, ${data.user.name}. Your starter machine is ready.`
          : `Signed back in as ${data.user.name}.`,
        "success",
      );
      router.push(isRegister && data.architectureId ? `/architectures/${data.architectureId}` : "/dashboard");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      toast.push(message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-[calc(100vh-4rem)] items-center gap-10 py-12 lg:grid-cols-[1fr_minmax(0,32rem)]">
      <div className="hidden lg:block">
        <Badge tone="cyan" dot>
          secure research bench
        </Badge>
        <h1 className="mt-5 text-[clamp(2rem,4vw,3rem)] font-semibold leading-[1.06] tracking-tight text-slate-50">
          {isRegister ? (
            <>
              Claim a bench.
              <span className="gradient-text block">Build a quantum computer.</span>
            </>
          ) : (
            <>
              Back to the
              <span className="gradient-text block">cryostat.</span>
            </>
          )}
        </h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-muted">
          {isRegister
            ? "Create an account to store machine designs, register layouts, hardware budgets and simulation history in one place."
            : "Sign in to reopen your machines, layouts and every simulation you have logged."}
        </p>
        <ul className="mt-8 space-y-3">
          {PERKS.map((perk) => (
            <li key={perk.title} className="panel-tight flex gap-3 p-4">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-cyan/35 bg-[rgba(34,211,238,0.1)] text-cyan">
                {perk.icon}
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-100">{perk.title}</span>
                <span className="mt-1 block text-[0.8rem] leading-relaxed text-muted">{perk.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <Panel className="fade-up p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl border border-violet/40 bg-[rgba(167,139,250,0.12)] text-violet">
            {isRegister ? <IconUser size={17} /> : <IconLock size={17} />}
          </span>
          <div>
            <h2 className="text-lg font-semibold text-slate-50">{isRegister ? "Create your account" : "Sign in"}</h2>
            <p className="mono text-[0.62rem] uppercase tracking-[0.2em] text-dim">
              {isRegister ? "session stored for 30 days" : "welcome back, researcher"}
            </p>
          </div>
        </div>

        <form className="mt-6 space-y-4" onSubmit={onSubmit}>
          {isRegister ? (
            <Field label="Researcher name" hint="Shown on machines you publish to the gallery.">
              <TextInput value={name} onChange={setName} placeholder="Ada Lovelace" autoComplete="name" />
            </Field>
          ) : null}

          <Field label="Email">
            <TextInput value={email} onChange={setEmail} placeholder="you@lab.org" type="email" autoComplete="email" />
          </Field>

          <Field label="Password" hint={isRegister ? "At least 8 characters." : undefined}>
            <TextInput
              value={password}
              onChange={setPassword}
              placeholder="••••••••"
              type="password"
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </Field>

          {isRegister ? (
            <Field label="Confirm password">
              <TextInput
                value={confirm}
                onChange={setConfirm}
                placeholder="••••••••"
                type="password"
                autoComplete="new-password"
              />
            </Field>
          ) : null}

          {error ? (
            <p className="rounded-xl border border-rose/40 bg-[rgba(251,113,133,0.1)] px-3.5 py-2.5 text-sm text-rose">
              {error}
            </p>
          ) : null}

          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy ? <Spinner size={15} /> : null}
            {isRegister ? "Create account & provision bench" : "Sign in"}
            {!busy ? <IconArrowRight size={16} /> : null}
          </button>
        </form>

        <div className="rule my-6" />

        <p className="text-sm text-muted">
          {isRegister ? (
            <>
              Already have a bench?{" "}
              <Link href="/login" className="font-medium text-cyan hover:underline">
                Sign in instead
              </Link>
            </>
          ) : (
            <>
              New here?{" "}
              <Link href="/register" className="font-medium text-cyan hover:underline">
                Create an account
              </Link>
            </>
          )}
        </p>
      </Panel>
    </div>
  );
}
