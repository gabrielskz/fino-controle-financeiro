import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createInstallmentEntries,
  createRecurrence,
  deleteEntry,
  deleteRecurrence,
  getDashboard,
  getReportEntries,
  markMonthExpensesPaid,
  materializeRecurrences,
  updateEntry,
  updateRecurrence,
} from "@/lib/api";
import type { Entry, EntryPayload, RecurrencePayload } from "@/lib/types";

import { FakeSupabase } from "./helpers/fake-supabase";

let db: FakeSupabase;
vi.mock("@/lib/supabase/client", () => ({ createClient: () => db }));

beforeEach(() => { db = new FakeSupabase(); });

const entries = () => db.tables.entries as unknown as Entry[];
const monthsOf = (recurrenceId: string) =>
  entries().filter((item) => item.recurrence_id === recurrenceId).map((item) => item.reference_month).sort();
const sum = (items: Entry[]) => items.reduce((total, item) => total + item.amount_cents, 0);

function entry(overrides: Partial<EntryPayload> = {}): EntryPayload {
  return {
    description: "Notebook",
    amount_cents: 10000,
    kind: "expense",
    category: "Outros",
    status: "pending",
    due_date: "2026-01-10",
    reference_month: "2026-01",
    notes: null,
    recurrence_id: null,
    ...overrides,
  };
}

function recurrence(overrides: Partial<RecurrencePayload> = {}): RecurrencePayload {
  return {
    description: "Aluguel",
    amount_cents: 150000,
    kind: "expense",
    category: "Moradia",
    day_of_month: 5,
    start_month: "2026-01",
    end_month: null,
    notes: null,
    active: true,
    ...overrides,
  };
}

describe("createInstallmentEntries", () => {
  it.each([
    [10000, 3, [3334, 3333, 3333]],
    [10000, 4, [2500, 2500, 2500, 2500]],
    [101, 2, [51, 50]],
    [1100, 12, [92, 92, 92, 92, 92, 92, 92, 92, 91, 91, 91, 91]],
  ])("divide %i centavos em %i parcelas sem perder nem criar centavos", async (total, count, amounts) => {
    const created = await createInstallmentEntries(entry({ amount_cents: total }), count);
    expect(created.map((item) => item.amount_cents)).toEqual(amounts);
    expect(sum(created)).toBe(total);
  });

  it("numera as parcelas, agrupa todas e as cria pendentes", async () => {
    const created = await createInstallmentEntries(entry({ status: "paid" }), 3);
    expect(created.map((item) => item.installment_number)).toEqual([1, 2, 3]);
    expect(created.every((item) => item.installment_total === 3 && item.status === "pending")).toBe(true);
    expect(created[0].installment_group_id).toBeTruthy();
    expect(new Set(created.map((item) => item.installment_group_id)).size).toBe(1);
  });

  it("usa grupos diferentes para compras diferentes", async () => {
    const [first] = await createInstallmentEntries(entry(), 2);
    const [second] = await createInstallmentEntries(entry(), 2);
    expect(first.installment_group_id).not.toBe(second.installment_group_id);
  });

  it("avança os meses na virada do ano", async () => {
    const created = await createInstallmentEntries(
      entry({ reference_month: "2026-11", due_date: "2026-11-10" }), 4);
    expect(created.map((item) => item.reference_month)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(created.map((item) => item.due_date)).toEqual(["2026-11-10", "2026-12-10", "2027-01-10", "2027-02-10"]);
  });

  it("ajusta o dia 31 aos meses curtos e volta ao dia 31 depois", async () => {
    const created = await createInstallmentEntries(entry({ due_date: "2026-01-31" }), 4);
    expect(created.map((item) => item.due_date)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  it("mantém as parcelas sem vencimento quando não há data", async () => {
    const created = await createInstallmentEntries(entry({ due_date: null }), 2);
    expect(created.map((item) => item.due_date)).toEqual([null, null]);
  });

  it("respeita a data da primeira parcela quando ela cai em outro mês", async () => {
    const created = await createInstallmentEntries(
      entry({ reference_month: "2026-01", due_date: "2026-02-05" }), 2);
    expect(created.map((item) => item.due_date)).toEqual(["2026-02-05", "2026-03-05"]);
    expect(created.map((item) => item.reference_month)).toEqual(["2026-01", "2026-02"]);
  });
});

describe("materializeRecurrences", () => {
  it("gera o lançamento do mês com os dados da recorrência", async () => {
    const { id } = await createRecurrence(recurrence({ notes: "Contrato" }));
    await materializeRecurrences("2026-03");
    expect(entries()).toHaveLength(1);
    expect(entries()[0]).toMatchObject({
      description: "Aluguel",
      amount_cents: 150000,
      kind: "expense",
      category: "Moradia",
      status: "pending",
      due_date: "2026-03-05",
      reference_month: "2026-03",
      notes: "Contrato",
      recurrence_id: id,
    });
  });

  it.each([
    ["2026-02", "2026-02-28"],
    ["2028-02", "2028-02-29"],
    ["2026-04", "2026-04-30"],
    ["2026-12", "2026-12-31"],
  ])("ajusta o dia 31 em %s para %s", async (month, dueDate) => {
    await createRecurrence(recurrence({ day_of_month: 31 }));
    await materializeRecurrences(month);
    expect(entries()[0].due_date).toBe(dueDate);
  });

  it("não duplica o lançamento ao abrir o mesmo mês de novo", async () => {
    await createRecurrence(recurrence());
    await materializeRecurrences("2026-01");
    await materializeRecurrences("2026-01");
    expect(entries()).toHaveLength(1);
  });

  it("inclui o primeiro e o último mês e ignora os meses fora do período", async () => {
    const { id } = await createRecurrence(recurrence({ start_month: "2026-02", end_month: "2026-04" }));
    for (const month of ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"]) {
      await materializeRecurrences(month);
    }
    expect(monthsOf(id)).toEqual(["2026-02", "2026-03", "2026-04"]);
  });

  it("ignora recorrências pausadas", async () => {
    await createRecurrence(recurrence({ active: false }));
    await materializeRecurrences("2026-01");
    expect(entries()).toHaveLength(0);
  });

  it("gera somente as recorrências que faltam no mês", async () => {
    await createRecurrence(recurrence());
    await materializeRecurrences("2026-01");
    await createRecurrence(recurrence({ description: "Internet", amount_cents: 9990 }));
    await materializeRecurrences("2026-01");
    expect(entries().map((item) => item.description)).toEqual(["Aluguel", "Internet"]);
  });
});

describe("exclusão de lançamentos recorrentes", () => {
  async function threeMonths() {
    const { id } = await createRecurrence(recurrence());
    await getReportEntries("2026-01", "2026-03");
    return { id, inMonth: (month: string) => entries().find((item) => item.reference_month === month)! };
  }

  it("excluir só um mês não deixa o lançamento voltar nem afeta os outros", async () => {
    const { id, inMonth } = await threeMonths();
    await deleteEntry(inMonth("2026-02"), "month");
    await getReportEntries("2026-01", "2026-04");
    expect(monthsOf(id)).toEqual(["2026-01", "2026-03", "2026-04"]);
  });

  it("excluir deste mês em diante encerra a recorrência no mês anterior", async () => {
    const { id, inMonth } = await threeMonths();
    await deleteEntry(inMonth("2026-02"), "future");
    await getReportEntries("2026-01", "2026-04");
    expect(monthsOf(id)).toEqual(["2026-01"]);
    expect(db.tables.recurrences[0]).toMatchObject({ end_month: "2026-01", active: false });
  });

  it("excluir desde o primeiro mês remove a recorrência inteira", async () => {
    const { inMonth } = await threeMonths();
    await deleteEntry(inMonth("2026-01"), "future");
    expect(entries()).toHaveLength(0);
    expect(db.tables.recurrences).toHaveLength(0);
  });

  it("deleteRecurrence mantém o histórico anterior ao mês informado", async () => {
    const { id } = await threeMonths();
    await deleteRecurrence(id, "2026-03");
    await getReportEntries("2026-01", "2026-04");
    expect(entries().map((item) => item.reference_month)).toEqual(["2026-01", "2026-02"]);
    expect(db.tables.recurrences).toHaveLength(0);
  });
});

describe("updateRecurrence", () => {
  const months = ["2026-01", "2026-02", "2026-03", "2026-04"];
  const inMonth = (month: string) => entries().find((item) => item.reference_month === month)!;

  async function openedRecurrence(overrides: Partial<RecurrencePayload> = {}) {
    const created = await createRecurrence(recurrence(overrides));
    for (const month of months) await materializeRecurrences(month);
    return created;
  }

  it("muda o valor dos meses já abertos, do mês informado em diante", async () => {
    const { id } = await openedRecurrence();
    await updateRecurrence(id, recurrence({ amount_cents: 180000 }), "2026-03");
    expect(months.map((month) => inMonth(month).amount_cents)).toEqual([150000, 150000, 180000, 180000]);
    expect((await getDashboard("2026-05")).expense_cents).toBe(180000);
  });

  it.each(["paid", "received"] as const)("não altera lançamento com situação %s", async (status) => {
    const { id } = await openedRecurrence();
    await updateEntry(inMonth("2026-03").id, { status });
    const before = { ...inMonth("2026-03") };
    await updateRecurrence(id, recurrence({ amount_cents: 180000, day_of_month: 20 }), "2026-03");
    expect(inMonth("2026-03")).toEqual(before);
    expect(inMonth("2026-04")).toMatchObject({ amount_cents: 180000, due_date: "2026-04-20" });
  });

  it("leva os demais campos e ajusta o vencimento aos meses curtos", async () => {
    const { id } = await openedRecurrence();
    const changes = { description: "Salário", kind: "income", category: "Salário", notes: "Novo" } as const;
    await updateRecurrence(id, recurrence({ ...changes, day_of_month: 31 }), "2026-02");
    expect(inMonth("2026-01")).toMatchObject({ description: "Aluguel", due_date: "2026-01-05" });
    expect(inMonth("2026-02")).toMatchObject({ ...changes, due_date: "2026-02-28", status: "pending" });
    expect(inMonth("2026-03").due_date).toBe("2026-03-31");
  });

  it("preserva o ajuste feito em um só mês quando a edição é de outro campo", async () => {
    const { id } = await openedRecurrence();
    await updateEntry(inMonth("2026-03").id, { amount_cents: 99900, due_date: "2026-03-09" });
    await updateRecurrence(id, recurrence({ description: "Aluguel novo" }), "2026-03");
    expect(inMonth("2026-03")).toMatchObject({ description: "Aluguel novo", amount_cents: 99900, due_date: "2026-03-09" });
  });

  it("não afeta outras contas, e pausar não altera lançamentos", async () => {
    const { id } = await openedRecurrence();
    const other = await openedRecurrence({ description: "Internet", amount_cents: 9900 });
    await updateRecurrence(id, { amount_cents: 180000 }, "2026-01");
    expect(entries().filter((item) => item.recurrence_id === other.id).every((item) => item.amount_cents === 9900)).toBe(true);
    const before = structuredClone(entries());
    await updateRecurrence(id, { active: false }, "2026-01");
    expect(entries()).toEqual(before);
  });
});

describe("período e pausa de recorrências", () => {
  const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"];
  async function opened(overrides: Partial<RecurrencePayload> = {}) {
    const { id } = await createRecurrence(recurrence(overrides));
    await materializeRecurrences("2026-01", "2026-05");
    return id;
  }

  it("antecipar o fim remove os pendentes posteriores e mantém os já pagos", async () => {
    const id = await opened();
    const april = entries().find((item) => item.reference_month === "2026-04")!;
    await updateEntry(april.id, { status: "paid" });
    await updateRecurrence(id, recurrence({ end_month: "2026-02" }), "2026-03");
    await materializeRecurrences("2026-01", "2026-05");
    expect(monthsOf(id)).toEqual(["2026-01", "2026-02", "2026-04"]);
  });

  it("antecipar o fim não afeta outras recorrências, e estender volta a gerar", async () => {
    const id = await opened({ end_month: "2026-04" });
    const other = await opened({ description: "Internet" });
    await updateRecurrence(id, { end_month: "2026-02" }, "2026-01");
    expect(monthsOf(id)).toEqual(["2026-01", "2026-02"]);
    expect(monthsOf(other)).toEqual(months);
    await updateRecurrence(id, { end_month: "2026-03" }, "2026-01");
    await materializeRecurrences("2026-01", "2026-05");
    expect(monthsOf(id)).toEqual(["2026-01", "2026-02", "2026-03"]);
  });

  it("adiar o início remove os pendentes de antes, só do mês informado em diante", async () => {
    const id = await opened();
    await updateRecurrence(id, { start_month: "2026-04" }, "2026-02");
    expect(monthsOf(id)).toEqual(["2026-01", "2026-04", "2026-05"]);
  });

  it("não cria lançamentos dos meses em que a recorrência ficou pausada", async () => {
    const { id } = await createRecurrence(recurrence());
    await updateRecurrence(id, { active: false }, "2026-02");
    await updateRecurrence(id, { active: true }, "2026-05");
    await materializeRecurrences("2026-01", "2026-06");
    expect(monthsOf(id)).toEqual(["2026-01", "2026-02", "2026-05", "2026-06"]);
  });
});

describe("leitura e gravação em lote", () => {
  it("lê todos os lançamentos quando passam do limite de linhas do banco", async () => {
    db.tables.entries = Array.from({ length: 2300 }, (_, index) => ({ ...entry(), id: `e${index}` }));
    const report = await getReportEntries("2026-01", "2026-12");
    expect(new Set(report.map((item) => item.id)).size).toBe(2300);
  });

  it("o relatório não faz consultas por mês", async () => {
    await createRecurrence(recurrence());
    db.requests = 0;
    expect(await getReportEntries("2026-01", "2030-12")).toHaveLength(60);
    expect(db.requests).toBeLessThanOrEqual(7);
  });

  it("grava o que falta quando outra aba cria parte dos lançamentos ao mesmo tempo", async () => {
    const { id } = await createRecurrence(recurrence());
    await createRecurrence(recurrence({ description: "Internet" }));
    db.beforeInsert = () => { db.tables.entries.push({ id: "outra-aba", ...entry({ recurrence_id: id }) }); };
    await materializeRecurrences("2026-01");
    expect(entries()).toHaveLength(2);
  });

  it("recusa parcelas de zero centavos com mensagem clara", async () => {
    await expect(createInstallmentEntries(entry({ amount_cents: 5 }), 6)).rejects.toThrow("baixo demais");
    expect(entries()).toHaveLength(0);
  });
});

describe("totais", () => {
  it("getDashboard soma receitas, despesas, pendências e categorias, com as recorrências", async () => {
    await createRecurrence(recurrence()); // despesa pendente de 150000 em Moradia
    db.tables.entries.push(
      ...[
        entry({ kind: "income", category: "Salário", status: "received", amount_cents: 500000 }),
        entry({ kind: "income", category: "Freelance", status: "pending", amount_cents: 80010 }),
        entry({ category: "Alimentação", status: "paid", amount_cents: 20005 }),
        entry({ category: "Alimentação", status: "pending", amount_cents: 1010 }),
        entry({ reference_month: "2026-02", amount_cents: 999999 }),
      ].map((item, index) => ({ id: `base-${index}`, ...item })),
    );

    const dashboard = await getDashboard("2026-01");

    expect(dashboard).toMatchObject({
      reference_month: "2026-01",
      income_cents: 580010,
      expense_cents: 171015,
      balance_cents: 408995,
      paid_expense_cents: 20005,
      pending_expense_cents: 151010,
      pending_income_cents: 80010,
      categories: [
        { category: "Moradia", amount_cents: 150000 },
        { category: "Alimentação", amount_cents: 21015 },
      ],
    });
    expect(dashboard.entries).toHaveLength(5);
  });

  it("getDashboard devolve zeros em um mês vazio", async () => {
    expect(await getDashboard("2026-01")).toMatchObject({
      income_cents: 0, expense_cents: 0, balance_cents: 0, categories: [], entries: [],
    });
  });

  describe("despesas pendentes de meses anteriores", () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 2, 10) }); });
    afterEach(() => { vi.useRealTimers(); });

    const pendingIds = async (month: string) => (await getDashboard(month)).previous_pending.map((item) => item.id);

    it("aparecem no mês atual, por vencimento, sem mudar os totais", async () => {
      db.tables.entries.push(
        { id: "sem data", ...entry({ reference_month: "2026-01", due_date: null }) },
        { id: "fevereiro", ...entry({ reference_month: "2026-02", due_date: "2026-02-20" }) },
        { id: "janeiro", ...entry({ reference_month: "2026-01", due_date: "2026-01-10" }) },
        { id: "paga", ...entry({ reference_month: "2026-02", status: "paid" }) },
        { id: "receita", ...entry({ reference_month: "2026-02", kind: "income" }) },
        { id: "março", ...entry({ reference_month: "2026-03", amount_cents: 500 }) },
      );
      expect(await pendingIds("2026-03")).toEqual(["janeiro", "fevereiro", "sem data"]);
      expect(await getDashboard("2026-03")).toMatchObject({ expense_cents: 500, pending_expense_cents: 500 });
    });

    it("não aparecem ao abrir outro mês", async () => {
      db.tables.entries.push({ id: "janeiro", ...entry() });
      expect(await pendingIds("2026-02")).toEqual([]);
      expect(await pendingIds("2026-04")).toEqual([]);
    });
  });

  it("getReportEntries gera as recorrências de todo o período, na virada do ano", async () => {
    const { id } = await createRecurrence(recurrence({ start_month: "2025-01" }));
    const report = await getReportEntries("2025-11", "2026-02");
    expect(report.map((item) => item.reference_month)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(sum(report)).toBe(600000);
    expect(monthsOf(id)).toHaveLength(4);
  });

  it("markMonthExpensesPaid quita só as despesas pendentes do mês", async () => {
    await createInstallmentEntries(entry(), 2);
    db.tables.entries.push({ id: "receita", ...entry({ kind: "income", category: "Salário" }) });
    expect(await markMonthExpensesPaid("2026-01")).toBe(1);
    expect(entries().map((item) => [item.reference_month, item.kind, item.status])).toEqual([
      ["2026-01", "expense", "paid"],
      ["2026-02", "expense", "pending"],
      ["2026-01", "income", "pending"],
    ]);
  });
});
