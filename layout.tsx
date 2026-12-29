import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ToastProvider } from "@/components/Toast";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "QubitForge — design your own quantum computer",
    template: "%s · QubitForge",
  },
  description:
    "A workbench for independent quantum engineers: spec a qubit modality, lay out the register, wire couplers, budget the hardware and simulate circuits on the machine you designed.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-void text-ink antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
