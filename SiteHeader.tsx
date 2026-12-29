"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { IconAtom, IconLogout, IconPlus, IconUser } from "@/components/icons";
import { api, cn } from "@/lib/client";
import { useToast } from "@/components/Toast";

export interface HeaderUser {
  id: string;
  name: string;
  email: string;
  title: string;
}

const LINKS = [
  { href: "/dashboard", label: "Workshop" },
  { href: "/explore", label: "Explore" },
  { href: "/physics", label: "Field notes" },
];

export default function SiteHeader({ user }: { user: HeaderUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      toast.push("Signed out. Your machines stay saved.", "success");
      router.push("/");
      router.refresh();
    } catch (error) {
      toast.push(error instanceof Error ? error.message : "Could not sign out", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="sticky top-0 z-50 border-b border-hairline/60 bg-[rgba(4,7,15,0.82)] backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link href={user ? "/dashboard" : "/"} className="group flex items-center gap-2.5">
          <span className="relative grid size-9 place-items-center rounded-xl border border-cyan/40 bg-[rgba(34,211,238,0.12)] text-cyan">
            <IconAtom size={19} />
            <span className="absolute inset-0 rounded-xl opacity-0 transition group-hover:opacity-100 group-hover:shadow-[0_0_22px_rgba(34,211,238,0.55)]" />
          </span>
          <span className="leading-none">
            <span className="block text-[0.98rem] font-semibold tracking-tight text-slate-50">QubitForge</span>
            <span className="mono block text-[0.6rem] uppercase tracking-[0.24em] text-dim">quantum design bench</span>
          </span>
        </Link>

        <nav className="ml-4 hidden items-center gap-1 md:flex">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm transition",
                pathname?.startsWith(link.href)
                  ? "bg-[rgba(34,211,238,0.12)] text-cyan"
                  : "text-muted hover:bg-[rgba(148,163,184,0.08)] hover:text-slate-200",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <Link href="/architectures/new" className="btn btn-primary btn-sm hidden sm:inline-flex">
                <IconPlus size={15} />
                New machine
              </Link>
              <div className="hidden items-center gap-2 rounded-xl border border-hairline/70 bg-[rgba(9,14,26,0.7)] px-3 py-1.5 lg:flex">
                <span className="grid size-6 place-items-center rounded-full bg-[rgba(167,139,250,0.18)] text-violet">
                  <IconUser size={13} />
                </span>
                <span className="leading-tight">
                  <span className="block text-xs font-medium text-slate-100">{user.name}</span>
                  <span className="mono block text-[0.62rem] text-dim">{user.email}</span>
                </span>
              </div>
              <button type="button" className="btn btn-sm" onClick={signOut} disabled={busy} title="Sign out">
                <IconLogout size={15} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn-sm">
                Sign in
              </Link>
              <Link href="/register" className="btn btn-primary btn-sm">
                Create account
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
