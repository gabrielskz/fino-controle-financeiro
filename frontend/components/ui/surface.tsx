import type { ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign } from "lucide-react";

import { formatCurrency } from "@/lib/format";
import type { EntryKind } from "@/lib/types";

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return <div className="flex items-center gap-2.5"><div className={`flex h-9 w-9 items-center justify-center rounded-xl ${inverted ? "bg-lime text-on-lime" : "bg-[#14201a] text-lime dark:bg-lime dark:text-on-lime"}`}><CircleDollarSign size={20} /></div><span className="text-xl font-bold tracking-tight">fino.</span></div>;
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <header className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-4"><div className="min-w-0"><h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>{children && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{children}</div>}</header>;
}

export function Card({ title, description, action, className = "", children }: { title?: string; description?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return <section className={`min-w-0 rounded-2xl border border-line bg-surface ${className}`}>{title && <div className="flex items-start justify-between gap-4 px-5 pt-5"><div><h2 className="font-semibold">{title}</h2>{description && <p className="mt-0.5 text-sm text-muted">{description}</p>}</div>{action}</div>}{children}</section>;
}

export function Notice({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const styles = tone === "error" ? "bg-negative-soft text-negative" : tone === "success" ? "bg-positive-soft text-positive" : "bg-warning-soft text-warning";
  return <p role={tone === "error" ? "alert" : "status"} className={`rounded-xl px-4 py-3 text-sm font-medium ${styles}`}>{children}</p>;
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center px-6 py-14 text-center"><span className="text-muted">{icon}</span><h3 className="mt-3 font-semibold">{title}</h3><p className="mt-1 max-w-sm text-sm text-muted">{description}</p>{action && <div className="mt-5">{action}</div>}</div>;
}

export function LoadingRows({ rows = 4 }: { rows?: number }) {
  return <div role="status" aria-label="Carregando" className="animate-pulse divide-y divide-line">{Array.from({ length: rows }, (_, index) => <div key={index} className="flex items-center gap-3 px-5 py-4"><div className="h-6 w-6 rounded-full bg-subtle" /><div className="flex-1 space-y-2"><div className="h-3 w-40 rounded bg-subtle" /><div className="h-2.5 w-24 rounded bg-subtle" /></div><div className="h-3 w-16 rounded bg-subtle" /></div>)}</div>;
}

/** Seta e cor do tipo: verde entrando para receita, vermelha saindo para despesa. */
export function KindIcon({ kind }: { kind: EntryKind }) {
  const income = kind === "income";
  return <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${income ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative"}`}>{income ? <ArrowDownLeft size={18} aria-label="Receita" /> : <ArrowUpRight size={18} aria-label="Despesa" />}</span>;
}

/** Valor com o sinal e a cor do tipo. */
export function KindAmount({ kind, cents }: { kind: EntryKind; cents: number }) {
  return <span className={`text-sm font-semibold tabular-nums ${kind === "income" ? "text-positive" : "text-negative"}`}>{kind === "income" ? "+" : "−"} {formatCurrency(cents)}</span>;
}
