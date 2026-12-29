import type { Metadata } from "next";

import SiteHeader from "@/components/SiteHeader";
import Workspace from "@/components/Workspace";
import { getCurrentUser, publicUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: `Machine ${id.slice(0, 8)}` };
}

export default async function ArchitecturePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const viewer = user ? publicUser(user) : null;

  return (
    <div className="min-h-screen">
      <SiteHeader user={viewer} />
      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        <Workspace id={id} viewer={viewer} />
      </main>
    </div>
  );
}
