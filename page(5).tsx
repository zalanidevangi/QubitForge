import type { Metadata } from "next";

import ExploreClient from "@/components/ExploreClient";
import SiteHeader from "@/components/SiteHeader";
import { getCurrentUser, publicUser } from "@/lib/auth";
import { listPublicArchitectures } from "@/lib/server/summarise";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Explore public machines" };

export default async function ExplorePage() {
  const user = await getCurrentUser();
  const machines = await listPublicArchitectures(user?.id ?? null);

  return (
    <div className="min-h-screen">
      <SiteHeader user={user ? publicUser(user) : null} />
      <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <ExploreClient machines={machines} viewer={user ? publicUser(user) : null} />
      </main>
    </div>
  );
}
