"use client";

import { FormEvent, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";

import { CategoryPicker } from "@/components/category-picker";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, inputClass, KindToggle, Segmented } from "@/components/ui/field";
import { Notice } from "@/components/ui/surface";
import { withCurrentCategory } from "@/lib/categories";
import { errorMessage } from "@/lib/errors";
import { currencyInput, formatCurrency, parseCurrency } from "@/lib/format";
import type { Category, Entry, EntryKind, EntrySubmission, EntryStatus } from "@/lib/types";

interface EntryFormProps {
  month: string;
  entry: Entry | null;
  initialKind: EntryKind;
  initialAmountCents?: number;
  categories: Category[];
  saving: boolean;
  onClose: () => void;
  onSave: (submission: EntrySubmission) => Promise<void>;
  onDelete: (entry: Entry) => void;
  onCreateCategory: (name: string, kind: EntryKind) => Promise<Category>;
}

export function EntryForm({ month, entry, initialKind, initialAmountCents = 0, categories, saving, onClose, onSave, onDelete, onCreateCategory }: EntryFormProps) {
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? initialKind);
  const availableCategories = useMemo(() => withCurrentCategory(categories, kind, entry), [categories, kind, entry]);
  const [description, setDescription] = useState(entry?.description ?? "");
  const [amount, setAmount] = useState(entry ? currencyInput(entry.amount_cents) : initialAmountCents ? currencyInput(initialAmountCents) : "");
  const [chosenCategory, setCategory] = useState(entry?.category ?? "");
  const category = chosenCategory || availableCategories[0]?.name || "";
  const [status, setStatus] = useState<EntryStatus>(entry?.status ?? (initialKind === "expense" ? "pending" : "received"));
  const [dueDate, setDueDate] = useState(entry?.due_date ?? "");
  const [notes, setNotes] = useState(entry?.notes ?? "");
  const [installmentEnabled, setInstallmentEnabled] = useState(false);
  const [installmentText, setInstallmentText] = useState("2");
  const installmentCount = Math.trunc(Number(installmentText)) || 0;
  const [error, setError] = useState("");

  function changeKind(nextKind: EntryKind) {
    if (nextKind === kind) return;
    setKind(nextKind);
    setCategory("");
    setStatus(nextKind === "expense" ? "pending" : "received");
    if (nextKind === "income") setInstallmentEnabled(false);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cents = parseCurrency(amount);
    if (!description.trim()) return setError("Informe uma descrição.");
    if (cents <= 0) return setError("Informe um valor maior que zero.");
    if (!category) return setError("Escolha uma categoria.");
    if (installmentEnabled && !dueDate) return setError("Informe a data da primeira parcela.");
    if (installmentEnabled && (installmentCount < 2 || installmentCount > 120)) return setError("Informe de 2 a 120 parcelas.");
    setError("");
    try { await onSave({
      payload: { description: description.trim(), amount_cents: cents, kind, category, status, due_date: dueDate || null, reference_month: month, notes: notes.trim() || null, recurrence_id: entry?.recurrence_id ?? null },
      installment_count: installmentEnabled ? installmentCount : 1,
    }); } catch (caught) { setError(errorMessage(caught, "Não foi possível salvar.")); }
  }

  return <Dialog title={entry ? "Editar lançamento" : "Novo lançamento"} busy={saving} onClose={onClose} footer={<>
    {entry && <Button variant="ghost" onClick={() => onDelete(entry)} disabled={saving} className="text-negative hover:bg-negative-soft hover:text-negative sm:mr-auto"><Trash2 size={16} /> Excluir</Button>}
    <Button variant="secondary" onClick={onClose} disabled={saving} className={entry ? "max-sm:hidden" : ""}>Cancelar</Button>
    <Button type="submit" form="entry-form" disabled={saving}>{saving ? "Salvando..." : entry ? "Salvar" : installmentEnabled && installmentCount > 1 ? `Criar ${installmentCount} parcelas` : "Adicionar"}</Button>
  </>}>
    <form id="entry-form" onSubmit={submit} className="space-y-4">
      <KindToggle value={kind} onChange={changeKind} />
      <Field label={installmentEnabled ? "Valor total da compra" : "Valor"}><div className="relative"><span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-muted">R$</span><input data-autofocus={initialAmountCents || entry ? undefined : ""} required inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" className={`${inputClass} h-14! pl-12 text-2xl! font-semibold tabular-nums`} /></div></Field>
      <Field label="Descrição"><input data-autofocus={initialAmountCents ? "" : undefined} required maxLength={160} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={kind === "expense" ? "Ex.: Mercado" : "Ex.: Salário"} className={inputClass} /></Field>
      <CategoryPicker categories={availableCategories} value={category} onChange={setCategory} onCreate={(name) => onCreateCategory(name, kind)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={installmentEnabled ? "Data da primeira parcela" : "Data"}><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className={inputClass} /></Field>
        {!installmentEnabled && <div><span className="mb-1.5 block text-sm font-medium">Situação</span><Segmented<EntryStatus> label="Situação" value={status} onChange={setStatus} options={[{ value: "pending", label: "Pendente" }, kind === "expense" ? { value: "paid", label: "Pago" } : { value: "received", label: "Recebido" }]} /></div>}
      </div>
      {kind === "expense" && !entry && <div className="rounded-xl border border-line p-4">
        <label className="flex cursor-pointer items-center gap-3 text-sm font-medium"><input type="checkbox" checked={installmentEnabled} onChange={(event) => setInstallmentEnabled(event.target.checked)} className="h-4 w-4 accent-(--primary)" /> Dividir em parcelas</label>
        {installmentEnabled && <div className="mt-4 flex items-end gap-4"><Field label="Parcelas" className="w-24 shrink-0"><input type="number" inputMode="numeric" min={2} max={120} value={installmentText} onChange={(event) => setInstallmentText(event.target.value)} className={inputClass} /></Field><p className="pb-1 text-sm text-muted"><strong className="block font-semibold text-ink">{installmentCount > 1 ? `${installmentCount}x de cerca de ${formatCurrency(Math.floor(parseCurrency(amount) / installmentCount))}` : "De 2 a 120 parcelas"}</strong>Uma parcela em cada mês</p></div>}
      </div>}
      <Field label="Observações" hint="opcional"><textarea value={notes} maxLength={1000} onChange={(event) => setNotes(event.target.value)} rows={2} className={`${inputClass} h-auto! resize-none py-2.5`} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </Dialog>;
}
