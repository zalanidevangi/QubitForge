import Link from "next/link";

import SiteHeader from "@/components/SiteHeader";
import { Panel } from "@/components/ui";
import { IconArrowLeft, IconGlobe, IconWarning } from "@/components/icons";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="min-h-screen">
      <SiteHeader user={null} />
      <main className="mx-auto grid w-full max-w-3xl place-items-center px-4 py-24 sm:px-6">
        <Panel className="w-full py-14 text-center">
          <span className="grid size-14 place-items-center rounded-2xl border border-amber/40 bg-[rgba(251,191,36,0.1)] text-amber mx-auto">
            <IconWarning size={24} />
          </span>
          <p className="mono mt-5 text-[0.68rem] uppercase tracking-[0.3em] text-dim">error 404 · decohered</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-50">This page lost its phase</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
            The route you asked for does not exist, or the machine you were looking for is private to its owner.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2">
            <Link href="/" className="btn btn-primary">
              <IconArrowLeft size={15} />
              Back to the landing pad
            </Link>
            <Link href="/explore" className="btn">
              <IconGlobe size={15} />
              Browse public machines
            </Link>
          </div>
        </Panel>
      </main>
    </div>
  );
}
