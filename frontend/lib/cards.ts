import { shiftMonth } from "@/lib/format";
import type { CardInstallment, CardPurchase, CreditCard, Entry, Recurrence, RecurrencePayload } from "@/lib/types";

/** Dias entre o fechamento e o vencimento. Varia por banco, então serve só para sugerir a primeira fatura. */
const closingDays = 8;

/** Divide o total em parcelas sem perder centavos: as primeiras ficam com a sobra. */
export function splitAmount(totalCents: number, count: number): number[] {
  const base = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

function monthsApart(fromMonth: string, toMonth: string): number {
  const [fromYear, fromNumber] = fromMonth.split("-").map(Number);
  const [toYear, toNumber] = toMonth.split("-").map(Number);
  return (toYear - fromYear) * 12 + toNumber - fromNumber;
}

export function lastInstallmentMonth(purchase: Pick<CardPurchase, "first_month" | "installment_total">): string {
  return shiftMonth(purchase.first_month, purchase.installment_total - 1);
}

/** Parcelas das compras que caem na fatura do mês. */
export function installmentsInMonth(purchases: CardPurchase[], month: string): CardInstallment[] {
  return purchases.flatMap((purchase) => {
    const index = monthsApart(purchase.first_month, month);
    if (index < 0 || index >= purchase.installment_total) return [];
    return [{
      purchase_id: purchase.id,
      description: purchase.description,
      number: index + 1,
      total: purchase.installment_total,
      amount_cents: splitAmount(purchase.amount_cents, purchase.installment_total)[index],
    }];
  });
}

export function sumInstallments(installments: CardInstallment[]): number {
  return installments.reduce((sum, item) => sum + item.amount_cents, 0);
}

/**
 * Identifica as faturas entre os lançamentos. O total digitado já inclui as parcelas, como no app do banco,
 * então elas só entram na conta enquanto a fatura está sem total. Assim nada é somado duas vezes.
 */
export function withInvoices(entries: Entry[], cards: CreditCard[]): Entry[] {
  const cardsById = new Map(cards.map((card) => [card.id, card]));
  return entries.map((entry) => {
    const card = entry.recurrence_id ? cardsById.get(entry.recurrence_id) : undefined;
    if (!card) return entry;
    const installments = installmentsInMonth(card.purchases, entry.reference_month);
    const waiting = entry.amount_cents === 0;
    return { ...entry, amount_cents: waiting ? sumInstallments(installments) : entry.amount_cents, invoice: { waiting, installments } };
  });
}

export function invoiceDescription(cardName: string): string {
  return `Fatura ${cardName}`;
}

/** Nome dado aos lançamentos de cada mês. */
export function entryDescription(recurrence: Pick<Recurrence, "description" | "is_card">): string {
  return recurrence.is_card ? invoiceDescription(recurrence.description) : recurrence.description;
}

export interface CardFields { name: string; category: string; due_day: number; start_month: string }

export function cardPayload({ name, category, due_day, start_month }: CardFields): RecurrencePayload {
  return {
    // Quem digita "Fatura Nubank" não deve acabar com "Fatura Fatura Nubank".
    description: name.trim().replace(/^fatura\s+(d[aeo]\s+)?/i, ""),
    amount_cents: 0,
    kind: "expense",
    category,
    day_of_month: due_day,
    start_month,
    end_month: null,
    notes: null,
    active: true,
    is_card: true,
  };
}

/** Primeira fatura que, pela data de hoje, ainda deve estar aberta para uma compra nova. */
export function nextOpenInvoiceMonth(dueDay: number, today: string): string {
  const [year, month, day] = today.split("-").map(Number);
  const closing = new Date(year, month - 1, day + closingDays);
  const closingMonth = `${closing.getFullYear()}-${String(closing.getMonth() + 1).padStart(2, "0")}`;
  const lastDay = new Date(closing.getFullYear(), closing.getMonth() + 1, 0).getDate();
  return closing.getDate() <= Math.min(dueDay, lastDay) ? closingMonth : shiftMonth(closingMonth, 1);
}

/** Compara nomes sem diferenciar maiúsculas nem acentos: "itau" encontra "Fatura Itaú". */
export function mentions(text: string, name: string): boolean {
  const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
  return normalize(text).includes(normalize(name));
}
