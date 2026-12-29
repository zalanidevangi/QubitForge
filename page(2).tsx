import type { Metadata } from "next";
import { redirect } from "next/navigation";

import EditMachineClient from "@/components/EditMachineClient";
import SiteHeader from "@/components/SiteHeader";
import { getCurrentUser, publicUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit machine" };

export default async function EditArchitecturePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen">
      <SiteHeader user={publicUser(user)} />
      <main className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <EditMachineClient id={id} />
      </main>
    </div>
  );
}
