import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createEntry,
  createRecurrence,
  deleteCard,
  deleteCardPurchase,
  deleteEntry,
  getCards,
  getDashboard,
  getRecurrences,
  getReportEntries,
  lastManualInvoice,
  markMonthExpensesPaid,
  saveCardPurchase,
  updateEntry,
  updateRecurrence,
} from "@/lib/api";
import { cardPayload, installmentsInMonth, nextOpenInvoiceMonth, splitAmount } from "@/lib/cards";
import type { CardPurchase, Entry } from "@/lib/types";

import { FakeSupabase } from "./helpers/fake-supabase";

let db: FakeSupabase;
vi.mock("@/lib/supabase/client", () => ({ createClient: () => db }));

beforeEach(() => { db = new FakeSupabase(); });

const newCard = (overrides = {}) =>
  createRecurrence(cardPayload({ name: "Nubank", category: "Outros", due_day: 10, start_month: "2026-01", ...overrides }));
const purchase = (card_id: string, overrides = {}) =>
  saveCardPurchase({ card_id, description: "Geladeira", amount_cents: 100000, installment_total: 4, first_month: "2026-01", ...overrides });
const invoiceOf = async (month: string) => (await getDashboard(month)).entries.find((entry) => entry.invoice)!;
const manual = (description: string, reference_month: string) =>
  createEntry({ description, amount_cents: 5000, kind: "expense", category: "Outros", status: "paid", due_date: null, reference_month, notes: null });

describe("fatura do mês", () => {
  it("é criada todo mês sem total, com o vencimento do cartão", async () => {
    await newCard();
    for (const month of ["2026-01", "2026-02"]) {
      const { entries, expense_cents, categories } = await getDashboard(month);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ description: "Fatura Nubank", amount_cents: 0, status: "pending", due_date: `${month}-10`, invoice: { waiting: true, installments: [] } });
      expect(expense_cents).toBe(0);
      expect(categories).toEqual([]);
    }
  });

  it("não existe antes do primeiro mês do cartão", async () => {
    await newCard({ start_month: "2026-03" });
    expect((await getDashboard("2026-02")).entries).toEqual([]);
  });

  it("mostra a soma das parcelas até o total ser digitado", async () => {
    const card = await newCard();
    await purchase(card.id);
    await purchase(card.id, { description: "Tênis", amount_cents: 30000, installment_total: 2, first_month: "2026-02" });
    expect(await invoiceOf("2026-02")).toMatchObject({ amount_cents: 40000, invoice: { waiting: true, installments: [{ description: "Geladeira", number: 2, total: 4 }, { description: "Tênis", number: 1, total: 2 }] } });
    expect((await getDashboard("2026-02")).expense_cents).toBe(40000);
  });

  it("não soma as parcelas de novo depois que o total é digitado", async () => {
    const card = await newCard();
    await purchase(card.id);
    const { id } = await invoiceOf("2026-01");
    await updateEntry(id, { amount_cents: 90000 });
    const dashboard = await getDashboard("2026-01");
    expect(dashboard.expense_cents).toBe(90000);
    expect(dashboard.pending_expense_cents).toBe(90000);
    expect(dashboard.categories).toEqual([{ category: "Outros", amount_cents: 90000 }]);
    expect(dashboard.entries[0].invoice).toMatchObject({ waiting: false, installments: [{ amount_cents: 25000 }] });
    expect((await getReportEntries("2026-01", "2026-01")).map((entry) => entry.amount_cents)).toEqual([90000]);
  });

  it("mantém o total digitado quando a compra é lançada ou excluída depois", async () => {
    const card = await newCard();
    await updateEntry((await invoiceOf("2026-01")).id, { amount_cents: 90000 });
    const { id } = await purchase(card.id);
    expect((await invoiceOf("2026-01")).amount_cents).toBe(90000);
    expect((await invoiceOf("2026-02")).amount_cents).toBe(25000);
    await deleteCardPurchase(id);
    expect((await invoiceOf("2026-01")).amount_cents).toBe(90000);
    expect((await invoiceOf("2026-02")).amount_cents).toBe(0);
  });

  it("sem total nem parcelas, fica fora dos relatórios", async () => {
    const card = await newCard();
    await purchase(card.id, { first_month: "2026-02", installment_total: 2 });
    expect((await getReportEntries("2026-01", "2026-04")).map((entry) => entry.reference_month)).toEqual(["2026-02", "2026-03"]);
  });

  it("sem total, não é paga ao quitar o mês", async () => {
    const card = await newCard();
    await purchase(card.id);
    await getDashboard("2026-01");
    await createEntry({ description: "Luz", amount_cents: 100, kind: "expense", category: "Outros", status: "pending", due_date: null, reference_month: "2026-01", notes: null });
    expect(await markMonthExpensesPaid("2026-01")).toBe(1);
    expect((await invoiceOf("2026-01")).status).toBe("pending");
  });

  it("aparece entre as pendentes de meses anteriores", async () => {
    vi.useFakeTimers({ now: new Date(2026, 1, 15) });
    try {
      const card = await newCard();
      await purchase(card.id);
      await getDashboard("2026-01");
      expect((await getDashboard("2026-02")).previous_pending).toMatchObject([{ reference_month: "2026-01", amount_cents: 25000, invoice: { waiting: true } }]);
    } finally { vi.useRealTimers(); }
  });

  it("excluída em um mês, volta só se uma compra passar a ter parcela nele", async () => {
    const card = await newCard();
    await deleteEntry(await invoiceOf("2026-01"));
    await deleteEntry(await invoiceOf("2026-06"));
    expect(await invoiceOf("2026-01")).toBeUndefined();
    await purchase(card.id);
    expect((await invoiceOf("2026-01")).amount_cents).toBe(25000);
    expect(await invoiceOf("2026-06")).toBeUndefined();
  });
});

describe("cartões", () => {
  it("ficam separados das recorrências e trazem só as próprias compras", async () => {
    const nubank = await newCard();
    const itau = await newCard({ name: "Itaú" });
    await purchase(nubank.id);
    expect(await getRecurrences()).toEqual([]);
    expect((await getCards()).map((card) => [card.id, card.purchases.length])).toEqual([[itau.id, 0], [nubank.id, 1]]);
  });

  it("aceitam o nome com ou sem a palavra fatura", () => {
    const nameOf = (name: string) => cardPayload({ name, category: "Outros", due_day: 1, start_month: "2026-01" }).description;
    expect(["Nubank", " fatura Nubank ", "Fatura do Itaú"].map(nameOf)).toEqual(["Nubank", "Nubank", "Itaú"]);
  });

  it("levam o novo nome e o novo dia às faturas pendentes, sem mexer nas pagas", async () => {
    const card = await newCard();
    await updateEntry((await invoiceOf("2026-01")).id, { amount_cents: 5000, status: "paid" });
    await getDashboard("2026-02");
    await updateRecurrence(card.id, cardPayload({ name: "Roxinho", category: "Outros", due_day: 15, start_month: "2026-01" }), "2026-01");
    expect(await invoiceOf("2026-01")).toMatchObject({ description: "Fatura Nubank", due_date: "2026-01-10" });
    expect(await invoiceOf("2026-02")).toMatchObject({ description: "Fatura Roxinho", due_date: "2026-02-15" });
  });

  it("excluídos, deixam no histórico as faturas anteriores", async () => {
    const card = await newCard({ start_month: "2025-12" });
    await updateEntry((await invoiceOf("2025-12")).id, { amount_cents: 7000, status: "paid" });
    await getDashboard("2026-01");
    await purchase(card.id, { first_month: "2026-02" });
    await getDashboard("2026-02");
    await getDashboard("2026-03");
    await deleteCard((await getCards())[0], "2026-03");
    const kept = (db.tables.entries as unknown as Entry[]).map((entry) => [entry.reference_month, entry.amount_cents, entry.recurrence_id]);
    expect(kept).toEqual([["2025-12", 7000, null], ["2026-02", 25000, null]]);
    expect(db.tables.card_purchases).toEqual([]);
  });

  it("avisam o último mês em que a fatura já foi lançada à mão", async () => {
    await manual("fatura itau", "2026-01");
    await manual("Fatura Itaú", "2026-03");
    await manual("Mercado", "2026-05");
    expect(await lastManualInvoice("Itaú", "2026-01")).toMatchObject({ reference_month: "2026-03", category: "Outros" });
    expect(await lastManualInvoice("Itaú", "2026-04")).toBeNull();
    expect(await lastManualInvoice("Nubank", "2026-01")).toBeNull();
  });
});

describe("compras parceladas", () => {
  it("dividem o total sem perder centavos", () => {
    expect(splitAmount(10000, 3)).toEqual([3334, 3333, 3333]);
  });

  it("caem só nos meses das parcelas, inclusive na virada do ano", () => {
    const item = { id: "1", description: "TV", amount_cents: 300, installment_total: 3, first_month: "2026-11" } as CardPurchase;
    const numbers = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"].map((month) => installmentsInMonth([item], month)[0]?.number);
    expect(numbers).toEqual([undefined, 1, 2, 3, undefined]);
  });

  it("recusam um total menor que um centavo por parcela", async () => {
    const card = await newCard();
    await expect(purchase(card.id, { amount_cents: 3 })).rejects.toThrow("baixo demais");
  });

  it("mudam de valor quando a compra é editada", async () => {
    const card = await newCard();
    const { id } = await purchase(card.id);
    await saveCardPurchase({ card_id: card.id, description: "Geladeira", amount_cents: 80000, installment_total: 2, first_month: "2026-01" }, id);
    expect((await invoiceOf("2026-01")).amount_cents).toBe(40000);
    expect((await invoiceOf("2026-03")).amount_cents).toBe(0);
  });

  it.each([
    [10, "2026-12-23", "2027-01"],
    [10, "2026-12-01", "2026-12"],
    [10, "2026-12-05", "2027-01"],
    [28, "2026-12-10", "2026-12"],
    [31, "2026-02-18", "2026-02"],
    [5, "2026-12-29", "2027-02"],
  ])("vencimento dia %i, compra em %s: sugere a fatura de %s", (day, today, month) => {
    expect(nextOpenInvoiceMonth(day, today)).toBe(month);
  });
});
