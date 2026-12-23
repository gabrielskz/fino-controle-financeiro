import { describe, expect, it } from "vitest";

import { withCurrentCategory } from "@/lib/categories";
import { errorMessage } from "@/lib/errors";
import { otherMonthOf } from "@/lib/entry-month";
import { averageMonthlyExpense, buildCsv } from "@/lib/report";
import type { Category, Entry, MonthlyReport } from "@/lib/types";

const entry = {
  reference_month: "2026-01", due_date: "2026-01-10", kind: "expense", description: "Mercado",
  category: "Alimentação", status: "paid", amount_cents: 123456,
  installment_number: 1, installment_total: 3,
} as Entry;

describe("buildCsv", () => {
  it("exporta os campos em português", () => {
    expect(buildCsv([entry]).split("\n")[1]).toBe(
      '"2026-01";"2026-01-10";"Despesa";"Mercado";"Alimentação";"Pago";"Parcela 1/3";"1234,56"');
  });

  it("escapa aspas e neutraliza fórmulas", () => {
    const csv = buildCsv([{ ...entry, description: '=HYPERLINK("x")', category: 'a "b"' }]);
    expect(csv).toContain('"\'=HYPERLINK(""x"")"');
    expect(csv).toContain('"a ""b"""');
  });
});

it("averageMonthlyExpense divide só pelos meses com lançamentos", () => {
  const month = (value: string, expense_cents: number) => ({ month: value, expense_cents }) as MonthlyReport;
  expect(averageMonthlyExpense([month("2026-11", 158730), month("2026-12", 212725)])).toBe(185728);
  expect(averageMonthlyExpense([month("2026-11", 1000), month("2026-12", 0)])).toBe(500);
  expect(averageMonthlyExpense([])).toBe(0);
});

it("otherMonthOf só aponta outro mês quando a data está fora do mês do lançamento", () => {
  expect(otherMonthOf("2027-01-10", "2026-12")).toBe("2027-01");
  expect(otherMonthOf("2026-12-10", "2026-12")).toBeNull();
  expect(otherMonthOf("", "2026-12")).toBeNull();
  expect(otherMonthOf("0002-01-10", "2026-12")).toBeNull();
});

describe("errorMessage", () => {
  it.each([
    [Object.assign(new Error("violates check"), { code: "23514" }), "Algum campo está fora do limite"],
    [new Error("TypeError: Failed to fetch"), "Sem conexão"],
    [new Error("Invalid login credentials"), "E-mail ou senha incorretos."],
    [new Error("Outro erro"), "Outro erro"],
    ["texto", "Não foi possível concluir"],
  ])("traduz %s", (caught, text) => {
    expect(errorMessage(caught)).toContain(text);
  });
});

describe("withCurrentCategory", () => {
  const categories = [{ id: "1", name: "Lazer", kind: "expense" }, { id: "2", name: "Salário", kind: "income" }] as Category[];
  const names = (...args: Parameters<typeof withCurrentCategory>) => withCurrentCategory(...args).map((item) => item.name);

  it("mantém a categoria excluída enquanto o tipo não muda", () => {
    const current = { kind: "expense", category: "Viagens" } as const;
    expect(names(categories, "expense", current)).toEqual(["Viagens", "Lazer"]);
    expect(names(categories, "income", current)).toEqual(["Salário"]);
  });

  it("não repete uma categoria existente", () => {
    expect(names(categories, "expense", { kind: "expense", category: "Lazer" })).toEqual(["Lazer"]);
  });
});
