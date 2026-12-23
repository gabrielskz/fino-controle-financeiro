import { useState } from "react";
import { Check, CircleAlert, CreditCard, Inbox, Pencil, Repeat2, Search, Trash2 } from "lucide-react";

import { Button, IconButton } from "@/components/ui/button";
import { inputClass, Segmented } from "@/components/ui/field";
import { Card, EmptyState, KindAmount, KindIcon, LoadingRows } from "@/components/ui/surface";
import { isOverdue } from "@/lib/bills";
import { formatCurrency, formatDate, formatMonth, todayDate } from "@/lib/format";
import type { Entry, EntryKind } from "@/lib/types";

export type EntryFilter = "all" | EntryKind | "pending";

const filters: { value: EntryFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Pendentes" },
  { value: "expense", label: "Despesas" },
  { value: "income", label: "Receitas" },
];

const previousPreview = 3;

interface EntryListProps {
  entries: Entry[];
  /** Despesas de meses anteriores que continuam pendentes. */
  previous: Entry[];
  hasEntries: boolean;
  colorOf: (entry: Entry) => string;
  loading: boolean;
  search: string;
  filter: EntryFilter;
  onSearch: (value: string) => void;
  onFilter: (value: EntryFilter) => void;
  onAdd: () => void;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
  onToggle: (entry: Entry) => void;
}

export function EntryList({ entries, previous, hasEntries, colorOf, loading, search, filter, onSearch, onFilter, onAdd, onEdit, onDelete, onToggle }: EntryListProps) {
  const [showAllPrevious, setShowAllPrevious] = useState(false);
  const groups = [
    { kind: "previous", title: "Pendentes de meses anteriores", items: previous },
    { kind: "income", title: "Receitas", items: entries.filter((entry) => entry.kind === "income") },
    { kind: "expense", title: "Despesas", items: entries.filter((entry) => entry.kind === "expense") },
  ];
  const visible = (kind: string, items: Entry[]) => kind === "previous" && !showAllPrevious ? items.slice(0, previousPreview) : items;

  return <Card title="Lançamentos">
    <div className="flex flex-col gap-3 border-b border-line p-5 pt-4 md:flex-row md:justify-between">
      <Segmented label="Filtrar lançamentos" options={filters} value={filter} onChange={onFilter} className="max-sm:[&>button]:px-1 max-sm:[&>button]:text-[13px]" />
      <div className="relative md:w-56"><Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" /><input type="search" aria-label="Buscar lançamento" value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Buscar" className={`${inputClass} pl-10`} /></div>
    </div>
    {loading ? <LoadingRows /> : entries.length || previous.length ? groups.map(({ kind, title, items }) => items.length > 0 && <section key={kind} aria-label={title} className="border-b border-line last:border-0"><h3 className={`flex items-center justify-between gap-4 px-5 py-2.5 text-sm font-semibold ${kind === "previous" ? "bg-warning-soft text-warning" : kind === "income" ? "bg-positive-soft text-positive" : "bg-negative-soft text-negative"}`}><span>{title}</span><span className="tabular-nums">{formatCurrency(items.reduce((sum, entry) => sum + entry.amount_cents, 0))}</span></h3><ul className="divide-y divide-line">{visible(kind, items).map((entry) => <EntryRow key={entry.id} entry={entry} showMonth={kind === "previous" && entry.due_date?.slice(0, 7) !== entry.reference_month} color={colorOf(entry)} onEdit={() => onEdit(entry)} onDelete={() => onDelete(entry)} onToggle={() => onToggle(entry)} />)}</ul>{kind === "previous" && items.length > previousPreview && <button type="button" onClick={() => setShowAllPrevious((open) => !open)} aria-expanded={showAllPrevious} className="w-full border-t border-line px-5 py-3 text-sm font-semibold text-muted hover:bg-subtle hover:text-ink">{showAllPrevious ? "Mostrar menos" : `Mostrar todas (${items.length})`}</button>}</section>)
      : hasEntries ? <EmptyState icon={<Search size={26} />} title="Nada encontrado" description="Nenhum lançamento deste mês combina com a busca ou o filtro." action={<Button variant="secondary" onClick={() => { onSearch(""); onFilter("all"); }}>Limpar filtros</Button>} />
        : <EmptyState icon={<Inbox size={26} />} title="Nenhum lançamento neste mês" description="Adicione a primeira conta ou receita." action={<Button onClick={onAdd}>Novo lançamento</Button>} />}
  </Card>;
}

function EntryRow({ entry, color, showMonth, onEdit, onDelete, onToggle }: { entry: Entry; color: string; showMonth: boolean; onEdit: () => void; onDelete: () => void; onToggle: () => void }) {
  const income = entry.kind === "income";
  const settled = entry.status !== "pending";
  const overdue = isOverdue(entry, todayDate());
  const status = settled ? income ? "Recebido" : "Pago" : overdue ? "Vencida" : income ? "A receber" : "A pagar";
  const waiting = entry.invoice?.waiting;
  const installments = entry.invoice?.installments.length ?? 0;
  const toggleLabel = waiting ? "Digitar o total e marcar como pago" : settled ? "Marcar como pendente" : income ? "Marcar como recebido" : "Marcar como pago";

  return <li className="flex items-center gap-1 py-1.5 pl-2.5 pr-5 sm:pr-3">
    <button type="button" onClick={onToggle} aria-label={`${toggleLabel}: ${entry.description}`} title={toggleLabel} className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"><span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${settled ? "border-ink bg-ink text-surface" : overdue ? "border-warning group-hover:bg-warning-soft" : "border-line-strong group-hover:border-ink"}`}>{settled && <Check size={14} strokeWidth={3} />}</span></button>
    <button type="button" onClick={onEdit} aria-label={`Editar ${entry.description}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1.5 py-1.5 text-left">
      <span className="max-sm:hidden"><KindIcon kind={entry.kind} /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5"><span className="truncate text-sm font-medium">{entry.description}</span>{entry.invoice ? <CreditCard size={13} className="shrink-0 text-muted" aria-label="Cartão de crédito" /> : entry.recurrence_id && <Repeat2 size={13} className="shrink-0 text-muted" aria-label="Recorrente" />}</span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted"><i className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} /><span className="truncate">{entry.category}{entry.installment_number && entry.installment_total ? ` · ${entry.installment_number}/${entry.installment_total}` : ""}{installments ? waiting ? ` · ${formatCurrency(entry.amount_cents)} em parcelas` : ` · ${installments} ${installments === 1 ? "parcela" : "parcelas"}` : ""}{showMonth ? ` · ${formatMonth(entry.reference_month)}` : ""}</span></span>
      </span>
      <span className="shrink-0 text-right">
        {waiting ? <span className="text-sm font-semibold underline underline-offset-4">Digitar total</span> : <KindAmount kind={entry.kind} cents={entry.amount_cents} />}
        <span className={`mt-0.5 flex items-center justify-end gap-1 text-xs ${overdue ? "font-medium text-warning" : "text-muted"}`}>{overdue && <CircleAlert size={12} />}{status}{entry.due_date ? ` · ${formatDate(entry.due_date)}` : ""}</span>
      </span>
    </button>
    <span className="flex max-sm:hidden"><IconButton label="Editar" onClick={onEdit}><Pencil size={16} /></IconButton><IconButton label="Excluir" tone="danger" onClick={onDelete}><Trash2 size={16} /></IconButton></span>
  </li>;
}
