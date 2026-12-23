import { CheckCheck, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { KindIcon } from "@/components/ui/surface";
import { formatCurrency } from "@/lib/format";
import type { DashboardData, EntryKind } from "@/lib/types";

/** Resumo do mês: saldo neutro, receitas em verde, despesas em vermelho e quanto já foi pago. */
export function MonthSummary({ data, loading, onAdd, onPayAll }: { data: DashboardData | null; loading: boolean; onAdd: (kind: EntryKind) => void; onPayAll: () => void }) {
  const balance = data?.balance_cents ?? 0;
  const expense = data?.expense_cents ?? 0;
  const pending = data?.pending_expense_cents ?? 0;
  const paidPercent = expense ? Math.floor((data?.paid_expense_cents ?? 0) / expense * 100) : 0;
  const money = (cents: number) => loading ? "..." : formatCurrency(cents);

  return <section aria-label="Resumo do mês" className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-[1.3fr_1fr_1fr]">
    <div className="flex min-w-0 flex-col rounded-2xl bg-hero p-5 text-white max-md:col-span-2">
      <p className="text-sm text-white/70">Saldo previsto</p>
      <p className="mt-auto pt-3 text-3xl font-semibold tracking-tight tabular-nums lg:text-4xl">{money(balance)}</p>
      <p className="mt-1 text-sm text-white/70">{!loading && balance < 0 ? "As despesas passam das receitas" : "Receitas menos despesas do mês"}</p>
    </div>
    <Figure kind="income" label="Receitas" value={money(data?.income_cents ?? 0)} helper={loading ? "" : `${formatCurrency(data?.pending_income_cents ?? 0)} a receber`} onAdd={() => onAdd("income")} />
    <Figure kind="expense" label="Despesas" value={money(expense)} helper={loading ? "" : `${formatCurrency(pending)} a pagar`} onAdd={() => onAdd("expense")} />
    <div className="col-span-full flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5">
      <div className="flex-1"><p className="mb-2 text-sm font-medium">{loading ? "Carregando..." : expense ? `${paidPercent}% das despesas pagas` : "Nenhuma despesa neste mês"}</p><div className="h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-ink transition-[width] duration-300" style={{ width: `${loading ? 0 : paidPercent}%` }} /></div></div>
      <Button variant="secondary" onClick={onPayAll} disabled={!pending || loading}><CheckCheck size={17} /> Quitar pendentes</Button>
    </div>
  </section>;
}

function Figure({ kind, label, value, helper, onAdd }: { kind: EntryKind; label: string; value: string; helper: string; onAdd: () => void }) {
  const income = kind === "income";
  const addLabel = income ? "Adicionar receita" : "Adicionar despesa";
  return <div className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 sm:p-5">
    <div className="flex items-center gap-2.5"><KindIcon kind={kind} /><p className="min-w-0 flex-1 truncate text-sm font-medium">{label}</p><button type="button" onClick={onAdd} aria-label={addLabel} title={addLabel} className="-mr-2 hidden h-9 w-9 sm:flex shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"><Plus size={17} /></button></div>
    <p className={`mt-3 text-lg font-semibold tracking-tight tabular-nums lg:text-2xl ${income ? "text-positive" : "text-negative"}`}>{value}</p>
    <p className="mt-0.5 text-xs text-muted tabular-nums sm:text-sm">{helper}</p>
  </div>;
}
