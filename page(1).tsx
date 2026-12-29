import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import NewMachineClient from "@/components/NewMachineClient";
import SiteHeader from "@/components/SiteHeader";
import { IconArrowLeft } from "@/components/icons";
import { getCurrentUser, publicUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New machine" };

export default async function NewMachinePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen">
      <SiteHeader user={publicUser(user)} />
      <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <Link href="/dashboard" className="btn btn-ghost btn-sm mb-5">
          <IconArrowLeft size={14} />
          Back to workshop
        </Link>
        <NewMachineClient />
      </main>
    </div>
  );
}
