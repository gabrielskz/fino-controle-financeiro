import { describe, expect, it } from "vitest";

import { billsStatus } from "@/lib/bills";
import type { Entry } from "@/lib/types";

const today = "2026-12-23";
const bill = (id: string, due_date: string | null, extra: Partial<Entry> = {}) =>
  ({ id, kind: "expense", status: "pending", amount_cents: 1000, due_date, reference_month: "2026-12", ...extra }) as Entry;

describe("billsStatus", () => {
  it("soma só as despesas pendentes já vencidas", () => {
    const entries = [
      bill("1", "2026-12-15"),
      bill("2", "2026-12-22", { amount_cents: 250 }),
      bill("vence hoje", today),
      bill("paga", "2026-12-01", { status: "paid" }),
      bill("receita", "2026-12-01", { kind: "income" }),
      bill("sem data", null),
    ];
    expect(billsStatus(entries, today)).toEqual({ state: "overdue", count: 2, amount_cents: 1250 });
  });

  it("sem vencimento, atrasa só quando o mês dela termina", () => {
    const previous = bill("novembro", null, { reference_month: "2026-11" });
    const current = bill("dezembro", null, { reference_month: "2026-12" });
    expect(billsStatus([previous, current], today)).toEqual({ state: "overdue", count: 1, amount_cents: 1000 });
  });

  it("sem vencidas, mostra a próxima e deixa as sem data por último", () => {
    const entries = [bill("sem data", null), bill("depois", "2026-12-30"), bill("hoje", today)];
    expect(billsStatus(entries, today)).toMatchObject({ state: "next", entry: { id: "hoje" } });
    expect(billsStatus([entries[0]], today)).toMatchObject({ state: "next", entry: { id: "sem data" } });
  });

  it("sem despesas pendentes, está em dia", () => {
    expect(billsStatus([], today)).toEqual({ state: "clear" });
    expect(billsStatus([bill("1", "2026-12-01", { status: "paid" })], today)).toEqual({ state: "clear" });
  });
});
