"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff } from "lucide-react";

import type { EntryKind } from "@/lib/types";

/* Texto de 16px no celular: abaixo disso o iPhone dá zoom ao focar o campo. */
export const inputClass = "h-11 w-full min-w-0 rounded-xl border border-line-strong bg-surface px-3.5 text-base text-ink outline-none transition-colors focus:border-ink focus:ring-3 focus:ring-ink/10 disabled:opacity-50 sm:text-sm";

export function Field({ label, hint, className = "", children }: { label: string; hint?: string; className?: string; children: ReactNode }) {
  return <label className={`block min-w-0 ${className}`}><span className="mb-1.5 block text-sm font-medium">{label}{hint && <span className="font-normal text-muted"> ({hint})</span>}</span>{children}</label>;
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return <div className="relative">
    <input {...props} type={visible ? "text" : "password"} className={`${inputClass} pr-12`} />
    <button type="button" onClick={() => setVisible((value) => !value)} aria-label={visible ? "Ocultar senha" : "Mostrar senha"} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-xl text-muted hover:text-ink">{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
  </div>;
}

interface Option<T extends string> { value: T; label: string; icon?: ReactNode; activeClass?: string }

export function Segmented<T extends string>({ label, options, value, onChange, className = "" }: { label: string; options: Option<T>[]; value: T; onChange: (value: T) => void; className?: string }) {
  return <div role="group" aria-label={label} className={`flex gap-1 rounded-xl bg-subtle p-1 ${className}`}>{options.map((option) => <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={`flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm transition-colors ${value === option.value ? `font-semibold shadow-sm ${option.activeClass ?? "bg-surface text-ink dark:bg-line-strong"}` : "font-medium text-muted hover:text-ink"}`}>{option.icon}{option.label}</button>)}</div>;
}

export function KindToggle({ value, onChange }: { value: EntryKind; onChange: (kind: EntryKind) => void }) {
  return <Segmented label="Tipo" value={value} onChange={onChange} options={[
    { value: "expense", label: "Despesa", icon: <ArrowUpRight size={16} />, activeClass: "bg-negative-soft text-negative" },
    { value: "income", label: "Receita", icon: <ArrowDownLeft size={16} />, activeClass: "bg-positive-soft text-positive" },
  ]} />;
}
