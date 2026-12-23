import type { ReactNode } from "react";
import { CalendarClock, ChevronRight, CircleAlert, CircleCheck, Plus } from "lucide-react";

import { KindIcon } from "@/components/ui/surface";
import { billsStatus } from "@/lib/bills";
import { formatCurrency, formatDate, todayDate } from "@/lib/format";
import type { DashboardData, EntryKind } from "@/lib/types";

/** Receitas em verde, despesas em vermelho e a conta que mais pede atenção: vencida em âmbar, próxima em tom neutro. */
export function MonthSummary({ data, loading, onAdd, onShowPending }: { data: DashboardData | null; loading: boolean; onAdd: (kind: EntryKind) => void; onShowPending: () => void }) {
  const money = (cents = 0) => loading ? "..." : formatCurrency(cents);

  return <section aria-label="Receitas, despesas e vencimentos" className="mb-6 mt-4 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
    <Figure icon={<KindIcon kind="income" />} label="Receitas" value={money(data?.income_cents)} valueClass="text-positive" helper={loading ? "" : `${formatCurrency(data?.pending_income_cents ?? 0)} a receber`} action={<AddButton label="Adicionar receita" onClick={() => onAdd("income")} />} />
    <Figure icon={<KindIcon kind="expense" />} label="Despesas" value={money(data?.expense_cents)} valueClass="text-negative" helper={loading ? "" : `${formatCurrency(data?.pending_expense_cents ?? 0)} a pagar`} action={<AddButton label="Adicionar despesa" onClick={() => onAdd("expense")} />} />
    <Bills data={data} loading={loading} onShow={onShowPending} />
  </section>;
}

function Bills({ data, loading, onShow }: { data: DashboardData | null; loading: boolean; onShow: () => void }) {
  const className = "max-md:col-span-2";
  const neutralIcon = "bg-subtle text-ink";
  if (loading) return <Figure className={className} icon={<IconTile className={neutralIcon}><CalendarClock size={18} /></IconTile>} label="Próxima conta" value="..." helper="" />;

  const status = billsStatus([...(data?.previous_pending ?? []), ...(data?.entries ?? [])], todayDate());
  const action = <button type="button" onClick={onShow} aria-label="Ver contas pendentes" title="Ver contas pendentes" className={actionClass}><ChevronRight size={18} /></button>;
  // Uma fatura de cartão pode estar sem valor até a pessoa digitar o total.
  const amount = (cents: number) => cents ? formatCurrency(cents) : "Falta o total";
  if (status.state === "overdue") return <Figure className={className} icon={<IconTile className="bg-warning-soft text-warning"><CircleAlert size={18} /></IconTile>} label="Vencidas" value={amount(status.amount_cents)} valueClass="text-warning" helper={status.count === 1 ? "1 conta em atraso" : `${status.count} contas em atraso`} action={action} />;
  if (status.state === "next") return <Figure className={className} icon={<IconTile className={neutralIcon}><CalendarClock size={18} /></IconTile>} label="Próxima conta" value={amount(status.entry.amount_cents)} helper={`${status.entry.due_date ? `${formatDate(status.entry.due_date)} · ` : ""}${status.entry.description}`} action={action} />;
  return <Figure className={className} icon={<IconTile className={neutralIcon}><CircleCheck size={18} /></IconTile>} label="Contas a pagar" value={data?.expense_cents ? "Tudo em dia" : "Nenhuma"} helper="Nada pendente neste mês" />;
}

const actionClass = "-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink";

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} className={`${actionClass} max-sm:hidden`}><Plus size={17} /></button>;
}

function IconTile({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${className}`}>{children}</span>;
}

function Figure({ icon, label, value, valueClass = "", helper, action, className = "" }: { icon: ReactNode; label: string; value: string; valueClass?: string; helper: string; action?: ReactNode; className?: string }) {
  return <div className={`flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 sm:p-5 ${className}`}>
    <div className="flex items-center gap-2.5">{icon}<p className="min-w-0 flex-1 truncate text-sm font-medium">{label}</p>{action}</div>
    <p className={`mt-3 text-lg font-semibold tracking-tight tabular-nums lg:text-2xl ${valueClass}`}>{value}</p>
    <p className="mt-0.5 line-clamp-2 min-h-4 break-words text-xs text-muted tabular-nums sm:min-h-5 sm:text-sm">{helper}</p>
  </div>;
}
