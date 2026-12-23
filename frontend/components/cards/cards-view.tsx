"use client";

import { FormEvent, useState } from "react";
import { CreditCard as CardIcon, Pencil, Plus, Trash2 } from "lucide-react";

import type { PurchaseDraft } from "@/components/cards/purchase-form";
import { CategoryPicker } from "@/components/category-picker";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, inputClass } from "@/components/ui/field";
import { Card, EmptyState, LoadingRows, Notice, PageHeader } from "@/components/ui/surface";
import { createRecurrence, deleteCard, lastManualInvoice, updateRecurrence } from "@/lib/api";
import { cardPayload, installmentsInMonth, lastInstallmentMonth, sumInstallments } from "@/lib/cards";
import { withCurrentCategory } from "@/lib/categories";
import { errorMessage } from "@/lib/errors";
import { currentMonth, formatCurrency, formatMonth, shiftMonth } from "@/lib/format";
import type { CardPurchase, Category, CreditCard, EntryKind } from "@/lib/types";

interface CardsViewProps {
  cards: CreditCard[];
  loading: boolean;
  categories: Category[];
  onCreateCategory: (name: string, kind: EntryKind) => Promise<Category>;
  onChanged: () => Promise<void>;
  onPurchase: (draft: PurchaseDraft) => void;
}

export function CardsView({ cards, loading, categories, onCreateCategory, onChanged, onPurchase }: CardsViewProps) {
  const [form, setForm] = useState<{ card: CreditCard | null } | null>(null);
  const [deleting, setDeleting] = useState<CreditCard | null>(null);

  return <>
    <PageHeader title="Cartões" description="A fatura de cada mês é criada sozinha. Você só digita o total."><Button onClick={() => setForm({ card: null })} className="max-sm:w-full"><Plus size={18} /> Novo cartão</Button></PageHeader>
    {loading ? <Card><LoadingRows rows={2} /></Card> : cards.length ? <div className="grid items-start gap-6 md:grid-cols-2">{cards.map((card) => <CardPanel key={card.id} card={card} onEdit={() => setForm({ card })} onDelete={() => setDeleting(card)} onPurchase={onPurchase} />)}</div>
      : <Card><EmptyState icon={<CardIcon size={26} />} title="Nenhum cartão" description="Cadastre o cartão uma vez, com o dia do vencimento, e a fatura aparece todo mês." action={<Button onClick={() => setForm({ card: null })}>Novo cartão</Button>} /></Card>}
    {form && <CardForm card={form.card} categories={categories} onCreateCategory={onCreateCategory} onClose={() => setForm(null)} onSaved={onChanged} />}
    {deleting && <ConfirmDialog title={`Excluir o cartão "${deleting.description}"?`} description="As faturas deste mês em diante e as compras parceladas serão removidas. As faturas anteriores ficam no histórico." confirmLabel="Excluir" onConfirm={async () => { await deleteCard(deleting, currentMonth()); await onChanged(); }} onClose={() => setDeleting(null)} />}
  </>;
}

function CardPanel({ card, onEdit, onDelete, onPurchase }: { card: CreditCard; onEdit: () => void; onDelete: () => void; onPurchase: (draft: PurchaseDraft) => void }) {
  const month = currentMonth();
  const nextMonth = shiftMonth(month, 1);
  const open = card.purchases.filter((purchase) => lastInstallmentMonth(purchase) >= month);
  const nextCents = sumInstallments(installmentsInMonth(card.purchases, nextMonth));

  return <Card>
    <div className="flex items-center gap-3 py-4 pl-5 pr-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-subtle"><CardIcon size={18} /></span>
      <div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{card.description}</h2><p className="mt-0.5 truncate text-xs text-muted">Vence todo dia {card.day_of_month} · {card.category}</p></div>
      <span className="flex"><IconButton label={`Editar ${card.description}`} onClick={onEdit}><Pencil size={16} /></IconButton><IconButton label={`Excluir ${card.description}`} tone="danger" onClick={onDelete}><Trash2 size={16} /></IconButton></span>
    </div>
    {open.length > 0 && <ul className="divide-y divide-line border-t border-line">{open.map((purchase) => <li key={purchase.id}><PurchaseRow purchase={purchase} month={month} onEdit={() => onPurchase({ item: purchase })} /></li>)}</ul>}
    <div className="flex items-center justify-between gap-3 border-t border-line py-2 pl-5 pr-3"><p className="text-sm text-muted">{open.length ? nextCents ? `${formatCurrency(nextCents)} no próximo mês` : "Terminam neste mês" : "Sem parcelas"}</p><Button variant="ghost" onClick={() => onPurchase({ card_id: card.id })} className="px-2.5!"><Plus size={16} /> Compra parcelada</Button></div>
  </Card>;
}

function PurchaseRow({ purchase, month, onEdit }: { purchase: CardPurchase; month: string; onEdit: () => void }) {
  const [current] = installmentsInMonth([purchase], month);
  const [shown] = current ? [current] : installmentsInMonth([purchase], purchase.first_month);
  const progress = current ? `Parcela ${current.number} de ${current.total} · termina em ${formatMonth(lastInstallmentMonth(purchase)).toLocaleLowerCase("pt-BR")}` : `${purchase.installment_total} parcelas, a partir de ${formatMonth(purchase.first_month).toLocaleLowerCase("pt-BR")}`;
  return <button type="button" onClick={onEdit} aria-label={`Editar ${purchase.description}`} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-subtle"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{purchase.description}</span><span className="mt-0.5 block text-xs text-muted">{progress}</span></span><span className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(shown.amount_cents)}</span></button>;
}

function CardForm({ card, categories, onCreateCategory, onClose, onSaved }: { card: CreditCard | null; categories: Category[]; onCreateCategory: (name: string, kind: EntryKind) => Promise<Category>; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(card?.description ?? "");
  const [dayText, setDayText] = useState(card ? String(card.day_of_month) : "");
  const [startMonth, setStartMonth] = useState(card?.start_month ?? currentMonth());
  const available = withCurrentCategory(categories, "expense", card);
  const [chosenCategory, setCategory] = useState(card?.category ?? "");
  const suggestedCategory = available.find((item) => /cart[aã]o/i.test(item.name)) ?? available.find((item) => item.name === "Outros") ?? available[0];
  const category = chosenCategory || suggestedCategory?.name || "";
  const [warning, setWarning] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const day = Number(dayText);
    const payload = cardPayload({ name, category, due_day: day, start_month: startMonth });
    if (!payload.description) return setError("Informe o nome do cartão.");
    if (!Number.isInteger(day) || day < 1 || day > 31) return setError("Informe o dia do vencimento, de 1 a 31.");
    if (!category) return setError("Escolha uma categoria.");
    setSaving(true);
    setError("");
    try {
      if (card) await updateRecurrence(card.id, payload, currentMonth());
      else {
        // Quem já lançava a fatura à mão teria duas no mesmo mês. O aviso aparece uma vez, e a escolha final é da pessoa.
        const manual = warning ? null : await lastManualInvoice(payload.description, startMonth);
        if (manual) {
          const suggested = shiftMonth(manual.reference_month, 1);
          if (!chosenCategory && available.some((item) => item.name === manual.category)) setCategory(manual.category);
          setStartMonth(suggested);
          setWarning(`Você já lançou "${payload.description}" em ${formatMonth(manual.reference_month).toLocaleLowerCase("pt-BR")}. Para não contar duas vezes, a primeira fatura mudou para ${formatMonth(suggested).toLocaleLowerCase("pt-BR")}. Confira e salve de novo.`);
          setSaving(false);
          return;
        }
        await createRecurrence(payload);
      }
      onClose();
      await onSaved();
    } catch (caught) { setError(errorMessage(caught, "Não foi possível salvar.")); setSaving(false); }
  }

  return <Dialog title={card ? "Editar cartão" : "Novo cartão"} busy={saving} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button><Button type="submit" form="card-form" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button></>}>
    <form id="card-form" onSubmit={submit} className="space-y-4">
      <Field label="Nome do cartão"><input data-autofocus={card ? undefined : ""} required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Nubank" className={inputClass} /></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Dia do vencimento"><input required type="number" inputMode="numeric" min={1} max={31} value={dayText} onChange={(event) => setDayText(event.target.value)} placeholder="Ex.: 10" className={inputClass} /></Field><Field label="Primeira fatura"><input required type="month" value={startMonth} onChange={(event) => setStartMonth(event.target.value)} className={inputClass} /></Field></div>
      <CategoryPicker categories={available} value={category} onChange={setCategory} onCreate={(newName) => onCreateCategory(newName, "expense")} />
      {card && <p className="text-sm text-muted">As alterações valem para as faturas pendentes deste mês em diante.</p>}
      {warning && <Notice tone="info">{warning}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </Dialog>;
}
