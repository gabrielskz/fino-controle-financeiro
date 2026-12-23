"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

import { Button, IconButton } from "@/components/ui/button";
import { currentMonth, formatMonth, shiftMonth } from "@/lib/format";

const monthNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** Feito para o painel escuro da página inicial. */
export function MonthSwitcher({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(month.slice(0, 4)));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  function toggle() {
    setYear(Number(month.slice(0, 4)));
    setOpen((value) => !value);
  }

  function choose(next: string) {
    setOpen(false);
    if (next !== month) onChange(next);
  }

  return <div ref={ref} className="relative flex items-center rounded-xl bg-white/10 p-0.5 text-white max-sm:w-full">
    <StepButton label="Mês anterior" onClick={() => onChange(shiftMonth(month, -1))}><ChevronLeft size={18} /></StepButton>
    <button type="button" onClick={toggle} aria-expanded={open} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold hover:bg-white/10 sm:h-9 sm:min-w-44">{formatMonth(month)} <ChevronDown size={15} className="text-white/70" /></button>
    <StepButton label="Próximo mês" onClick={() => onChange(shiftMonth(month, 1))}><ChevronRight size={18} /></StepButton>
    {open && <div role="group" aria-label="Escolher mês" className="absolute right-0 top-full z-30 mt-2 w-full min-w-72 rounded-2xl border border-line bg-surface p-3 text-ink shadow-pop">
      <div className="mb-2 flex items-center justify-between"><IconButton label="Ano anterior" onClick={() => setYear(year - 1)}><ChevronLeft size={18} /></IconButton><span className="text-sm font-semibold tabular-nums">{year}</span><IconButton label="Próximo ano" onClick={() => setYear(year + 1)}><ChevronRight size={18} /></IconButton></div>
      <div className="grid grid-cols-4 gap-1">{monthNames.map((name, index) => {
        const value = `${year}-${String(index + 1).padStart(2, "0")}`;
        return <button key={name} type="button" aria-pressed={value === month} onClick={() => choose(value)} className={`h-10 rounded-lg text-sm ${value === month ? "bg-primary font-semibold text-on-primary" : "hover:bg-subtle"}`}>{name}</button>;
      })}</div>
      <Button variant="ghost" onClick={() => choose(currentMonth())} className="mt-2 w-full">Ir para o mês atual</Button>
    </div>}
  </div>;
}

function StepButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white sm:h-9 sm:w-9">{children}</button>;
}
