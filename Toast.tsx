"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { IconCheck, IconClose, IconWarning } from "@/components/icons";

type Tone = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
}

const ToastContext = createContext<{ push: (message: string, tone?: Tone) => void }>({
  push: () => undefined,
});

export function useToast() {
  return useContext(ToastContext);
}

const TONE_STYLES: Record<Tone, { ring: string; icon: ReactNode }> = {
  success: { ring: "rgba(52,211,153,0.55)", icon: <IconCheck size={16} /> },
  error: { ring: "rgba(251,113,133,0.6)", icon: <IconWarning size={16} /> },
  info: { ring: "rgba(34,211,238,0.5)", icon: <IconWarning size={16} /> },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const remove = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback((message: string, tone: Tone = "info") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current.slice(-3), { id, message, tone }]);
    window.setTimeout(() => remove(id), 4200);
  }, [remove]);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[min(92vw,26rem)] flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="fade-up pointer-events-auto flex items-start gap-3 rounded-2xl border bg-[rgba(9,14,26,0.95)] px-4 py-3 shadow-[0_24px_60px_-24px_rgba(2,6,18,0.95)] backdrop-blur"
            style={{ borderColor: TONE_STYLES[toast.tone].ring }}
          >
            <span
              className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full"
              style={{ background: `${TONE_STYLES[toast.tone].ring.replace("0.5", "0.2").replace("0.55", "0.2").replace("0.6", "0.22")}`, color: TONE_STYLES[toast.tone].ring }}
            >
              {TONE_STYLES[toast.tone].icon}
            </span>
            <p className="flex-1 text-sm leading-snug text-slate-100">{toast.message}</p>
            <button type="button" className="btn btn-ghost btn-sm -mr-1 -mt-1" onClick={() => remove(toast.id)} aria-label="Dismiss">
              <IconClose size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
