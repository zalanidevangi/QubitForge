"use client";

import type { ChangeEvent, ReactNode } from "react";
import { useEffect } from "react";

import { IconClose } from "@/components/icons";
import { cn } from "@/lib/client";

export function Panel({
  children,
  className,
  glow = false,
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return <section className={cn("panel p-5 sm:p-6", glow && "glow-ring", className)}>{children}</section>;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  right,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="mono text-[0.68rem] uppercase tracking-[0.28em] text-cyan/80">{eyebrow}</p>
        ) : null}
        <h2 className="mt-2 text-xl font-semibold tracking-tight text-slate-50 sm:text-2xl">{title}</h2>
        {description ? <p className="mt-2 text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {right ? <div className="flex items-center gap-2">{right}</div> : null}
    </div>
  );
}

const BADGE_TONES: Record<string, string> = {
  cyan: "rgba(34,211,238,0.16)|rgba(34,211,238,0.45)|#a5f3fc",
  violet: "rgba(167,139,250,0.16)|rgba(167,139,250,0.45)|#ddd6fe",
  emerald: "rgba(52,211,153,0.16)|rgba(52,211,153,0.45)|#a7f3d0",
  amber: "rgba(251,191,36,0.16)|rgba(251,191,36,0.42)|#fde68a",
  rose: "rgba(251,113,133,0.16)|rgba(251,113,133,0.45)|#fecdd3",
  slate: "rgba(148,163,184,0.14)|rgba(148,163,184,0.34)|#cbd5e1",
};

export function Badge({
  children,
  tone = "slate",
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: keyof typeof BADGE_TONES | string;
  dot?: boolean;
  className?: string;
}) {
  const [bg, border, color] = (BADGE_TONES[tone] ?? BADGE_TONES.slate).split("|");
  return (
    <span
      className={cn("chip mono uppercase tracking-[0.14em]", className)}
      style={{ background: bg, borderColor: border, color }}
    >
      {dot ? <span className="size-1.5 rounded-full pulse-dot" style={{ background: color }} /> : null}
      {children}
    </span>
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = "cyan",
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "good" | "warn" | "bad" | "neutral" | "cyan" | "violet" | "amber" | "rose";
  icon?: ReactNode;
}) {
  const accent =
    tone === "good" || tone === "cyan"
      ? tone === "good"
        ? "#34d399"
        : "#22d3ee"
      : tone === "warn" || tone === "amber"
        ? "#fbbf24"
        : tone === "bad" || tone === "rose"
          ? "#fb7185"
          : tone === "violet"
            ? "#a78bfa"
            : "#94a3b8";
  return (
    <div className="panel-tight relative overflow-hidden p-4">
      <div
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
      />
      <div className="flex items-start justify-between gap-3">
        <p className="mono text-[0.62rem] uppercase tracking-[0.2em] text-dim">{label}</p>
        {icon ? <span style={{ color: accent }}>{icon}</span> : null}
      </div>
      <p className="mono mt-2 text-[1.35rem] font-semibold leading-none" style={{ color: accent }}>
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-[0.72rem] leading-snug text-muted">{sub}</p> : null}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="label">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-[0.72rem] text-rose">{error}</span>
      ) : hint ? (
        <span className="hint mt-1 block">{hint}</span>
      ) : null}
    </label>
  );
}

export function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  step,
  min,
  max,
  disabled,
  className,
  id,
  autoComplete,
}: {
  value: string | number;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  step?: string;
  min?: number | string;
  max?: number | string;
  disabled?: boolean;
  className?: string;
  id?: string;
  autoComplete?: string;
}) {
  return (
    <input
      id={id}
      type={type}
      className={cn(type === "number" ? "input mono" : "input", className)}
      value={value}
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      placeholder={placeholder}
      autoComplete={autoComplete}
      onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
    />
  );
}

export function TextArea({
  value,
  onChange,
  placeholder,
  rows = 4,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  disabled?: boolean;
}) {
  return (
    <textarea
      className="textarea"
      rows={rows}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function SelectInput<T extends string>({
  value,
  onChange,
  options,
  disabled,
}: {
  value: T | string;
  onChange: (value: T) => void;
  options: { value: T; label: string; hint?: string }[];
  disabled?: boolean;
}) {
  return (
    <select
      className="select"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-hairline/70 bg-[rgba(4,8,16,0.5)] px-4 py-3 text-left transition hover:border-cyan/40 disabled:opacity-50"
    >
      <span>
        <span className="block text-sm font-medium text-slate-100">{label}</span>
        {description ? <span className="hint mt-0.5 block">{description}</span> : null}
      </span>
      <span
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full border transition",
          checked ? "border-cyan/60 bg-cyan/25" : "border-hairline bg-[rgba(148,163,184,0.14)]",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-4.5 rounded-full transition-all",
            checked ? "left-[1.4rem] bg-cyan shadow-[0_0_12px_rgba(34,211,238,0.8)]" : "left-0.5 bg-slate-400",
          )}
          style={{ height: "1.1rem", width: "1.1rem" }}
        />
      </span>
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const width = size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-3xl" : "max-w-xl";

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-[rgba(2,4,10,0.78)] p-4 backdrop-blur-sm">
      <div className={cn("panel fade-up w-full p-6", width)}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-50">{title}</h3>
            {description ? <p className="mt-1 text-sm leading-relaxed text-muted">{description}</p> : null}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close dialog">
            <IconClose size={16} />
          </button>
        </div>
        {children ? <div className="mt-5">{children}</div> : null}
        {footer ? <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Delete",
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={busy}>
            {busy ? <Spinner size={14} /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-sm leading-relaxed text-muted">{message}</div>
    </Modal>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <span
      className="spin inline-block rounded-full border-2 border-current border-t-transparent align-middle opacity-80"
      style={{ height: size, width: size }}
    />
  );
}

export function ProgressBar({
  value,
  tone = "#22d3ee",
  label,
}: {
  value: number;
  tone?: string;
  label?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div>
      {label ? (
        <div className="mb-1 flex items-center justify-between text-[0.7rem] text-muted">
          <span>{label}</span>
          <span className="mono tabular">{pct.toFixed(0)}%</span>
        </div>
      ) : null}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[rgba(148,163,184,0.16)]">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: tone, boxShadow: `0 0 12px ${tone}` }}
        />
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon?: ReactNode;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel-tight flex flex-col items-center gap-3 px-6 py-12 text-center">
      {icon ? <span className="text-cyan/70">{icon}</span> : null}
      <div>
        <p className="text-base font-semibold text-slate-100">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted">{message}</p>
      </div>
      {action}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { value: T; label: string; icon?: ReactNode; count?: number }[];
  active: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5 rounded-2xl border border-hairline/70 bg-[rgba(6,10,20,0.6)] p-1.5">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          onClick={() => onChange(tab.value)}
          className={cn(
            "flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition",
            active === tab.value
              ? "bg-[rgba(34,211,238,0.14)] text-cyan shadow-[inset_0_0_0_1px_rgba(34,211,238,0.35)]"
              : "text-muted hover:bg-[rgba(148,163,184,0.08)] hover:text-slate-200",
          )}
        >
          {tab.icon}
          {tab.label}
          {tab.count !== undefined ? (
            <span className="mono rounded-full bg-[rgba(148,163,184,0.16)] px-1.5 py-0.5 text-[0.65rem] text-slate-300">
              {tab.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function KeyValue({ label, value, mono = true }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-hairline/50 py-2 last:border-b-0">
      <span className="text-[0.78rem] text-dim">{label}</span>
      <span className={cn("text-right text-sm text-slate-100", mono && "mono tabular")}>{value}</span>
    </div>
  );
}
