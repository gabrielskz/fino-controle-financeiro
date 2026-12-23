import { CheckCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog, Dialog, type ConfirmOption } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/surface";
import type { DeleteEntryScope } from "@/lib/api";
import { formatCurrency, formatMonth } from "@/lib/format";
import type { DashboardData, Entry } from "@/lib/types";

function deleteOptions(entry: Entry): ConfirmOption<DeleteEntryScope>[] {
  const month = formatMonth(entry.reference_month);
  if (entry.recurrence_id) return [
    { value: "month", label: "Somente este mês", description: "A recorrência continua nos próximos meses." },
    { value: "future", label: "Este mês e os próximos", description: `Encerra a recorrência a partir de ${month}.` },
  ];
  if (entry.installment_group_id) return [
    { value: "month", label: "Somente esta parcela", description: `Parcela ${entry.installment_number} de ${entry.installment_total}.` },
    { value: "installments", label: "Todas as parcelas", description: "Inclui as anteriores e as já pagas." },
  ];
  return [
    { value: "month", label: "Somente este lançamento", description: `Remove apenas de ${month}.` },
    { value: "similar-future", label: "Este e os iguais nos próximos meses", description: "Só lançamentos avulsos com a mesma descrição, valor, tipo e categoria." },
  ];
}

export function DeleteEntryDialog({ entry, onConfirm, onClose }: { entry: Entry; onConfirm: (scope: DeleteEntryScope) => Promise<void>; onClose: () => void }) {
  if (entry.invoice) {
    const installments = entry.invoice.installments.length > 0 ? " As parcelas deste mês também deixam de contar." : "";
    return <ConfirmDialog title={`Excluir "${entry.description}" de ${formatMonth(entry.reference_month).toLocaleLowerCase("pt-BR")}?`} description={`Use quando não houve fatura neste mês. O cartão continua nos próximos.${installments}`} confirmLabel="Excluir" onConfirm={() => onConfirm("month")} onClose={onClose} />;
  }
  return <ConfirmDialog title={`Excluir "${entry.description}"?`} description="Esta ação não pode ser desfeita." confirmLabel="Excluir" options={deleteOptions(entry)} onConfirm={onConfirm} onClose={onClose} />;
}

export function SettleMonthDialog({ month, data, saving, error, onClose, onConfirm }: { month: string; data: DashboardData | null; saving: boolean; error: string; onClose: () => void; onConfirm: () => void }) {
  const pending = data?.entries.filter((entry) => entry.kind === "expense" && entry.status === "pending") ?? [];
  const payable = pending.filter((entry) => !entry.invoice?.waiting);
  const waiting = pending.length - payable.length;
  const count = payable.length;
  const rows = [
    ["Despesas pendentes", String(count)],
    ["Total a quitar", formatCurrency(payable.reduce((sum, entry) => sum + entry.amount_cents, 0))],
    ["Receitas do mês", formatCurrency(data?.income_cents ?? 0)],
    ["Saldo previsto", formatCurrency(data?.balance_cents ?? 0)],
  ];

  return <Dialog size="sm" title={`Quitar despesas de ${formatMonth(month)}`} description="Marca todas as despesas pendentes deste mês como pagas. Valores e receitas não mudam." busy={saving} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button><Button onClick={onConfirm} disabled={saving || !count}><CheckCheck size={17} /> {saving ? "Quitando..." : "Quitar tudo"}</Button></>}>
    <dl className="divide-y divide-line rounded-xl border border-line">{rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4 px-4 py-3 text-sm"><dt className="text-muted">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}</dl>
    {waiting > 0 && <p className="mt-4 text-sm text-muted">{waiting === 1 ? "Uma fatura sem total fica de fora." : `${waiting} faturas sem total ficam de fora.`} Digite o total antes de pagar.</p>}
    {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
  </Dialog>;
}
