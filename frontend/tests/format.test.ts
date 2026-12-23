import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  currencyInput,
  currentMonth,
  formatCurrency,
  formatDate,
  formatMonth,
  parseCurrency,
  shiftMonth,
} from "@/lib/format";

// O Intl separa "R$" do número com um espaço não separável.
const plain = (value: string) => value.replace(/\u00a0/g, " ");

describe("parseCurrency", () => {
  it.each([
    ["10", 1000],
    ["10,5", 1050],
    ["10,50", 1050],
    ["0,01", 1],
    ["1.234,56", 123456],
    ["1.234.567,89", 123456789],
    ["R$ 1.234,56", 123456],
    ["10.50", 1050],
    ["-25,90", -2590],
  ])("converte %j em %i centavos", (text, cents) => {
    expect(parseCurrency(text)).toBe(cents);
  });

  it.each([["0,29", 29], ["8,29", 829], ["19,99", 1999], ["1.150,35", 115035]])(
    "não perde centavos por ponto flutuante em %j",
    (text, cents) => {
      expect(parseCurrency(text)).toBe(cents);
    },
  );

  it.each(["", "   ", "abc", "R$", "1,2,3", "-"])("devolve zero para o texto inválido %j", (text) => {
    expect(parseCurrency(text)).toBe(0);
  });

  it.each([
    ["1.500", 150000],
    ["R$ 2.000", 200000],
    ["1.234.567", 123456700],
    ["-1.500", -150000],
  ])("lê o ponto como separador de milhar em %j", (text, cents) => {
    expect(parseCurrency(text)).toBe(cents);
  });

  it.each([["1.5", 150], ["1500.75", 150075], ["0.500", 50]])(
    "continua lendo o ponto como decimal em %j",
    (text, cents) => {
      expect(parseCurrency(text)).toBe(cents);
    },
  );
});

describe("formatação de valores", () => {
  it.each([
    [0, "R$ 0,00"],
    [5, "R$ 0,05"],
    [123456, "R$ 1.234,56"],
    [-2590, "-R$ 25,90"],
  ])("formatCurrency mostra %i centavos como %j", (cents, text) => {
    expect(plain(formatCurrency(cents))).toBe(text);
  });

  it.each([1, 99, 100, 1050, 150000, 123456789])(
    "currencyInput e parseCurrency preservam %i centavos na ida e na volta",
    (cents) => {
      expect(parseCurrency(currencyInput(cents))).toBe(cents);
    },
  );
});

describe("meses e datas", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it.each([
    ["2026-01", 1, "2026-02"],
    ["2026-12", 1, "2027-01"],
    ["2026-01", -1, "2025-12"],
    ["2026-05", 0, "2026-05"],
    ["2026-11", 14, "2028-01"],
    ["2026-03", -15, "2024-12"],
  ])("shiftMonth(%j, %i) resulta em %j", (month, amount, expected) => {
    expect(shiftMonth(month, amount)).toBe(expected);
  });

  it("currentMonth usa o mês local, não o de UTC", () => {
    vi.setSystemTime(new Date("2026-02-01T01:30:00Z")); // 31/01, 22h30 em São Paulo
    expect(currentMonth()).toBe("2026-01");
  });

  it("formatDate não desloca o dia e trata a falta de vencimento", () => {
    expect(formatDate("2026-01-01")).toMatch(/^01 de jan/);
    expect(formatDate("2026-12-31")).toMatch(/^31 de dez/);
    expect(formatDate(null)).toBe("Sem vencimento");
  });

  it("formatMonth mostra o mês por extenso com inicial maiúscula", () => {
    expect(formatMonth("2026-03")).toBe("Março de 2026");
  });
});
