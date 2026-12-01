"use client";
import { isWalkIn } from "@/lib/booking";

import { ArrowLeft, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Activity } from "@/lib/types";

type BtnVariant = "primary" | "accent" | "soft" | "outline" | "ghost" | "danger";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-olive text-white hover:bg-[#4a4420]",
  accent: "bg-orange text-ink hover:bg-[#d96e1f]",
  soft: "bg-cream text-ink hover:bg-[#efd6b0]",
  outline: "border-2 border-line bg-surface text-ink hover:border-gold",
  ghost: "text-ink hover:bg-cream/60",
  danger: "bg-danger-bg text-danger hover:bg-[#f8d8cf]",
};

export function Button({
  variant = "primary",
  className = "",
  size = "md",
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  const sz = size === "lg" ? "min-h-14 px-6 text-[17px]" : size === "sm" ? "min-h-11 px-4 text-sm" : "min-h-12 px-5 text-[15px]";
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${sz} ${BTN[variant]} ${className}`}
    />
  );
}

export function LinkButton({
  variant = "primary",
  className = "",
  ...p
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: BtnVariant }) {
  return (
    <a
      {...p}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-colors ${BTN[variant]} ${className}`}
    />
  );
}

export function Chip({
  active,
  children,
  className = "",
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      {...p}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors ${
        active ? "bg-orange text-ink" : "border border-line bg-surface text-ink hover:border-gold"
      } ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({
  tone = "cream",
  children,
  className = "",
}: {
  tone?: "cream" | "orange" | "olive" | "ok" | "warn" | "danger" | "yellow" | "outline";
  children: React.ReactNode;
  className?: string;
}) {
  const t = {
    cream: "bg-cream text-ink",
    orange: "bg-orange text-ink",
    olive: "bg-olive text-white",
    ok: "bg-ok-bg text-ok",
    warn: "bg-warn-bg text-[#7a4a00]",
    danger: "bg-danger-bg text-danger",
    yellow: "bg-yellow text-ink",
    outline: "border border-line text-ink-soft bg-surface",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${t} ${className}`}>{children}</span>;
}

export function ScreenHeader({
  title,
  onBack,
  right,
  subtitle,
}: {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <header className="no-print flex items-center gap-3 pt-4 pb-2">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          aria-label="ย้อนกลับ"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface shadow-sm ring-1 ring-line"
        >
          <ArrowLeft size={20} aria-hidden />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[22px] font-bold leading-tight">{title}</h1>
        {subtitle && <p className="truncate text-sm text-ink-soft">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}

export function DemoBanner({ text = "ข้อมูลและสถานการณ์จำลอง" }: { text?: string }) {
  return (
    <div role="note" className="flex items-center gap-2 rounded-full bg-yellow/60 px-3 py-1.5 text-xs font-semibold text-ink">
      <span className="h-2 w-2 rounded-full bg-orange" aria-hidden />
      เดโม · {text}
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const el = ref.current;
    el?.querySelector<HTMLElement>("button, a, input, select, textarea")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && el) {
        const f = [...el.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea")].filter((x) => !x.hasAttribute("disabled"));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      lastFocus.current?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="anim-rise relative max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-surface p-5 pb-[calc(20px+var(--safe-bottom))] sm:rounded-[28px]"
      >
        <div className="mb-3 flex items-start gap-3">
          <h2 className="flex-1 text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="ปิด" className="flex h-11 w-11 items-center justify-center rounded-full bg-cream">
            <X size={18} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const RELIABILITY: Record<Activity["reliability"], { label: string; tone: "outline" | "cream" | "ok" }> = {
  demo: { label: "ข้อมูลเดโม", tone: "outline" },
  public: { label: "ข้อมูลอ้างอิงสาธารณะ", tone: "cream" },
  organizer_verified: { label: "ยืนยันกับผู้จัด", tone: "ok" },
};
export const ORGANIZER: Record<Activity["organizerStatus"], string> = {
  example: "ผู้จัดตัวอย่าง (ยังไม่ใช่คู่ค้า)",
  contacted: "ติดต่อผู้จัดแล้ว",
  accepted: "ผู้จัดตอบรับแล้ว",
};
export const SLOT: Record<Activity["slotStatus"], { label: string; tone: "warn" | "ok" | "danger" }> = {
  unconfirmed: { label: "รอบยังไม่ยืนยัน", tone: "warn" },
  confirmed: { label: "รอบยืนยันจากผู้จัด", tone: "ok" },
  full_or_closed: { label: "เต็มหรือปิดรับ", tone: "danger" },
};

export function StatusRow({ a, compact }: { a: Activity; compact?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge tone={RELIABILITY[a.reliability].tone}>{RELIABILITY[a.reliability].label}</Badge>
      {isWalkIn(a) && a.slotStatus !== "full_or_closed" ? (
        <Badge tone="ok">ไม่ต้องจอง · ไปได้เลย</Badge>
      ) : (
        <Badge tone={SLOT[a.slotStatus].tone}>{SLOT[a.slotStatus].label}</Badge>
      )}
      {!compact && <Badge tone="outline">{ORGANIZER[a.organizerStatus]}</Badge>}
    </div>
  );
}

export function Field({ label, htmlFor, children, hint, error }: { label: string; htmlFor?: string; children: React.ReactNode; hint?: string; error?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-ink-soft">{hint}</p>}
      {error && (
        <p className="text-xs font-semibold text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputCls =
  "w-full min-h-12 rounded-2xl border border-line bg-surface px-4 text-[15px] text-ink placeholder:text-ink-soft/70 focus:border-orange";

export function Stepper({ value, onChange, min, max, label }: { value: number; onChange: (v: number) => void; min: number; max: number; label: string }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label={`ลด${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="flex h-11 w-11 items-center justify-center rounded-full bg-cream disabled:opacity-40">
        <Minus size={18} aria-hidden />
      </button>
      <span className="num w-10 text-center text-lg font-bold" aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label={`เพิ่ม${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="flex h-11 w-11 items-center justify-center rounded-full bg-cream disabled:opacity-40">
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}
