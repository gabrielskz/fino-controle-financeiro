"use client";

import { FormEvent, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, inputClass, Segmented } from "@/components/ui/field";
import { Notice } from "@/components/ui/surface";
import { sumInstallments } from "@/lib/cards";
import { errorMessage } from "@/lib/errors";
import { currencyInput, formatCurrency, formatMonth, parseCurrency } from "@/lib/format";
import type { Entry, EntryPayload, EntryStatus } from "@/lib/types";

interface InvoiceDialogProps {
  entry: Entry;
  /** Abre já como paga quando a pessoa tentou marcar como paga uma fatura sem total. */
  initialStatus?: EntryStatus;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: Partial<EntryPayload>) => Promise<void>;
  onDelete: () => void;
  onAddPurchase: () => void;
}

/** Recebe o total da fatura do mês e mostra as parcelas que já fazem parte dele. */
export function InvoiceDialog({ entry, initialStatus = entry.status, saving, onClose, onSave, onDelete, onAddPurchase }: InvoiceDialogProps) {
  const installments = entry.invoice?.installments ?? [];
  const installmentsCents = sumInstallments(installments);
  const [amount, setAmount] = useState(entry.invoice?.waiting ? "" : currencyInput(entry.amount_cents));
  const [status, setStatus] = useState<EntryStatus>(initialStatus);
  const [dueDate, setDueDate] = useState(entry.due_date ?? "");
  const [error, setError] = useState("");
  const cents = parseCurrency(amount);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (cents <= 0) return setError("Informe o total da fatura.");
    setError("");
    try { await onSave({ amount_cents: cents, status, due_date: dueDate || null }); } catch (caught) { setError(errorMessage(caught, "Não foi possível salvar.")); }
  }

  return <Dialog title={entry.description} description={formatMonth(entry.reference_month)} busy={saving} onClose={onClose} footer={<>
    <Button variant="ghost" onClick={onDelete} disabled={saving} className="text-negative hover:bg-negative-soft hover:text-negative sm:mr-auto"><Trash2 size={16} /> Excluir</Button>
    <Button variant="secondary" onClick={onClose} disabled={saving} className="max-sm:hidden">Cancelar</Button>
    <Button type="submit" form="invoice-form" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button>
  </>}>
    <form id="invoice-form" onSubmit={submit} className="space-y-4">
      <div>
        <Field label="Total da fatura"><div className="relative"><span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-muted">R$</span><input data-autofocus="" required inputMode="decimal" autoComplete="off" aria-describedby="invoice-hint" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" className={`${inputClass} h-14! pl-12 text-2xl! font-semibold tabular-nums`} /></div></Field>
        <p id="invoice-hint" className="mt-2 text-sm text-muted">Copie o total do app do banco.{installments.length > 0 && " As parcelas abaixo já estão dentro dele."}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Vencimento"><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} /></Field>
        <div><span className="mb-1.5 block text-sm font-medium">Situação</span><Segmented<EntryStatus> label="Situação" value={status} onChange={setStatus} options={[{ value: "pending", label: "Pendente" }, { value: "paid", label: "Pago" }]} /></div>
      </div>
      <section aria-label="Parcelas nesta fatura" className="rounded-xl border border-line">
        <div className="flex items-center justify-between gap-3 py-1.5 pl-4 pr-2"><h3 className="text-sm font-medium">Parcelas nesta fatura</h3><Button variant="ghost" onClick={onAddPurchase} disabled={saving} className="px-2.5!"><Plus size={16} /> Adicionar</Button></div>
        {installments.length > 0 && <dl className="divide-y divide-line border-t border-line text-sm">
          {installments.map((item) => <div key={item.purchase_id} className="flex justify-between gap-4 px-4 py-2.5"><dt className="min-w-0 truncate">{item.description} <span className="text-muted">{item.number}/{item.total}</span></dt><dd className="shrink-0 tabular-nums">{formatCurrency(item.amount_cents)}</dd></div>)}
          <div className="flex justify-between gap-4 px-4 py-2.5 font-semibold"><dt>{cents > installmentsCents ? "Outras compras" : "Soma das parcelas"}</dt><dd className="shrink-0 tabular-nums">{formatCurrency(cents > installmentsCents ? cents - installmentsCents : installmentsCents)}</dd></div>
        </dl>}
      </section>
      {cents > 0 && cents < installmentsCents && <Notice tone="info">O total está menor que a soma das parcelas. Confira o valor ou veja se alguma compra já terminou.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </Dialog>;
}
