"use client";

import { FormEvent, useState } from "react";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/surface";
import { saveCardPurchase } from "@/lib/api";
import { lastInstallmentMonth, nextOpenInvoiceMonth } from "@/lib/cards";
import { errorMessage } from "@/lib/errors";
import { currencyInput, formatCurrency, formatMonth, parseCurrency, todayDate } from "@/lib/format";
import type { CardPurchase, CreditCard } from "@/lib/types";

/** O que já se sabe da compra ao abrir o formulário. */
export interface PurchaseDraft {
  item?: CardPurchase;
  card_id?: string;
  first_month?: string;
  description?: string;
  amount?: string;
  installments?: string;
}

interface PurchaseFormProps {
  cards: CreditCard[];
  draft: PurchaseDraft;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onDelete: (purchase: CardPurchase) => void;
}

export function PurchaseForm({ cards, draft, onClose, onSaved, onDelete }: PurchaseFormProps) {
  const { item } = draft;
  const [cardId, setCardId] = useState(item?.card_id ?? draft.card_id ?? cards[0]?.id ?? "");
  const [description, setDescription] = useState(item?.description ?? draft.description ?? "");
  const [amount, setAmount] = useState(item ? currencyInput(item.amount_cents) : draft.amount ?? "");
  const [countText, setCountText] = useState(String(item?.installment_total ?? draft.installments ?? 2));
  const [chosenMonth, setChosenMonth] = useState(item?.first_month ?? draft.first_month ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const count = Math.trunc(Number(countText)) || 0;
  const cents = parseCurrency(amount);
  const card = cards.find((option) => option.id === cardId);
  const firstMonth = chosenMonth || nextOpenInvoiceMonth(card?.day_of_month ?? 1, todayDate());
  const complete = count >= 2 && count <= 120 && cents >= count;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!card) return setError("Escolha o cartão.");
    if (cents <= 0) return setError("Informe um valor maior que zero.");
    if (!description.trim()) return setError("Informe uma descrição.");
    if (count < 2 || count > 120) return setError("Informe de 2 a 120 parcelas.");
    setSaving(true);
    setError("");
    try {
      await saveCardPurchase({ card_id: card.id, description: description.trim(), amount_cents: cents, installment_total: count, first_month: firstMonth }, item?.id);
      onClose();
      await onSaved();
    } catch (caught) { setError(errorMessage(caught, "Não foi possível salvar.")); setSaving(false); }
  }

  return <Dialog title={item ? "Editar compra parcelada" : "Compra parcelada no cartão"} busy={saving} onClose={onClose} footer={<>
    {item && <Button variant="ghost" onClick={() => onDelete(item)} disabled={saving} className="text-negative hover:bg-negative-soft hover:text-negative sm:mr-auto"><Trash2 size={16} /> Excluir</Button>}
    <Button variant="secondary" onClick={onClose} disabled={saving} className={item ? "max-sm:hidden" : ""}>Cancelar</Button>
    <Button type="submit" form="purchase-form" disabled={saving}>{saving ? "Salvando..." : item ? "Salvar" : "Adicionar"}</Button>
  </>}>
    <form id="purchase-form" onSubmit={submit} className="space-y-4">
      {cards.length > 1 && <Field label="Cartão"><select value={cardId} onChange={(event) => setCardId(event.target.value)} className={inputClass}>{cards.map((option) => <option key={option.id} value={option.id}>{option.description}</option>)}</select></Field>}
      <Field label="Descrição"><input data-autofocus={draft.description || item ? undefined : ""} required maxLength={160} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Ex.: Geladeira" className={inputClass} /></Field>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-4"><Field label="Valor total da compra (R$)"><input required inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" className={inputClass} /></Field><Field label="Parcelas"><input required type="number" inputMode="numeric" min={2} max={120} value={countText} onChange={(event) => setCountText(event.target.value)} className={inputClass} /></Field></div>
      <Field label="Primeira parcela na fatura de"><input required type="month" value={firstMonth} onChange={(event) => setChosenMonth(event.target.value)} className={inputClass} /></Field>
      <p className="text-sm text-muted">{complete ? <><strong className="font-semibold text-ink">{count}x de cerca de {formatCurrency(Math.floor(cents / count))}</strong>, até {formatMonth(lastInstallmentMonth({ first_month: firstMonth, installment_total: count })).toLocaleLowerCase("pt-BR")}. </> : "Se a compra já começou, escolha o mês em que veio a primeira parcela. "}As parcelas entram sozinhas nas faturas.</p>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </Dialog>;
}
