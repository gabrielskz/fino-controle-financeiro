import { CheckCheck, Plus } from "lucide-react";

import { formatCurrency } from "@/lib/format";
import type { DashboardData, EntryKind } from "@/lib/types";

/** O resumo do mês num só bloco: saldo, entradas, saídas e quanto já foi pago. */
export function MonthSummary({ data, loading, onAdd, onPayAll }: { data: DashboardData | null; loading: boolean; onAdd: (kind: EntryKind) => void; onPayAll: () => void }) {
  const balance = data?.balance_cents ?? 0;
  const expense = data?.expense_cents ?? 0;
  const pending = data?.pending_expense_cents ?? 0;
  const paidPercent = expense ? Math.floor((data?.paid_expense_cents ?? 0) / expense * 100) : 0;
  const money = (cents: number) => loading ? "..." : formatCurrency(cents);

  return <section aria-label="Resumo do mês" className="mb-6 rounded-2xl bg-hero p-5 text-white sm:p-6">
    <div className="grid gap-x-8 gap-y-6 md:grid-cols-[1.4fr_1fr_1fr]">
      <div className="min-w-0"><p className="text-sm text-white/70">Saldo previsto</p><p className={`mt-1 text-4xl font-semibold tracking-tight tabular-nums ${!loading && balance < 0 ? "text-[#ffb3a6]" : ""}`}>{money(balance)}</p>{!loading && balance < 0 && <p className="mt-1 text-sm text-[#ffb3a6]">As despesas passam das receitas</p>}</div>
      <div className="grid grid-cols-2 gap-4 md:contents">
        <Figure label="Receitas" value={money(data?.income_cents ?? 0)} helper={loading ? "" : `${formatCurrency(data?.pending_income_cents ?? 0)} a receber`} addLabel="Adicionar receita" onAdd={() => onAdd("income")} />
        <Figure label="Despesas" value={money(expense)} helper={loading ? "" : `${formatCurrency(pending)} a pagar`} addLabel="Adicionar despesa" onAdd={() => onAdd("expense")} />
      </div>
    </div>
    <div className="mt-6 flex flex-col gap-4 border-t border-white/12 pt-5 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex-1"><p className="mb-2 text-sm text-white/70">{loading ? "Carregando..." : expense ? `${paidPercent}% das despesas pagas` : "Nenhuma despesa neste mês"}</p><div className="h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-lime transition-[width] duration-300" style={{ width: `${loading ? 0 : paidPercent}%` }} /></div></div>
      <button type="button" onClick={onPayAll} disabled={!pending || loading} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold transition-colors hover:bg-white/20 focus-visible:outline-lime disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white/10 sm:h-10"><CheckCheck size={17} /> Quitar pendentes</button>
    </div>
  </section>;
}

function Figure({ label, value, helper, addLabel, onAdd }: { label: string; value: string; helper: string; addLabel: string; onAdd: () => void }) {
  return <div className="min-w-0"><div className="flex items-center gap-1"><p className="text-sm text-white/70">{label}</p><button type="button" onClick={onAdd} aria-label={addLabel} title={addLabel} className="-my-2 flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-lime"><Plus size={16} /></button></div><p className="mt-1 text-lg font-semibold tabular-nums sm:text-xl">{value}</p><p className="mt-0.5 text-xs text-white/70 tabular-nums sm:text-sm">{helper}</p></div>;
}
