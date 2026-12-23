"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileDown } from "lucide-react";

import { CategoryBreakdown } from "@/components/overview/category-breakdown";
import { MonthlyChart } from "@/components/reports/monthly-chart";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Card, KindAmount, Notice, PageHeader } from "@/components/ui/surface";
import { getReportEntries } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { currentMonth, formatCurrency, formatDate, shiftMonth } from "@/lib/format";
import { buildCsv, inclusiveMonthCount, installmentLabel, saveReportPdf } from "@/lib/report";
import type { Entry, MonthlyReport } from "@/lib/types";

export function ReportsView({ colorOf }: { colorOf: (category: string) => string }) {
  const [fromMonth, setFromMonth] = useState(() => shiftMonth(currentMonth(), -5));
  const [toMonth, setToMonth] = useState(currentMonth);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getReportEntries(fromMonth, toMonth).then((data) => { if (active) setEntries(data); }).catch((caught) => { if (active) { setEntries([]); setError(errorMessage(caught, "Não foi possível carregar.")); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fromMonth, toMonth]);

  function changeFrom(value: string) { if (!value || value === fromMonth) return; setLoading(true); setError(""); setFromMonth(value); if (value > toMonth) setToMonth(value); }
  function changeTo(value: string) { if (!value || value === toMonth) return; setLoading(true); setError(""); setToMonth(value); if (value < fromMonth) setFromMonth(value); }

  const reports = useMemo(() => {
    const result = new Map<string, MonthlyReport>();
    entries.forEach((entry) => {
      const current = result.get(entry.reference_month) ?? { month: entry.reference_month, income_cents: 0, expense_cents: 0, balance_cents: 0 };
      if (entry.kind === "income") current.income_cents += entry.amount_cents;
      else current.expense_cents += entry.amount_cents;
      current.balance_cents = current.income_cents - current.expense_cents;
      result.set(entry.reference_month, current);
    });
    return [...result.values()].sort((a, b) => a.month.localeCompare(b.month));
  }, [entries]);

  const income = entries.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amount_cents, 0);
  const expense = entries.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amount_cents, 0);
  const monthCount = inclusiveMonthCount(fromMonth, toMonth);
  const monthlyAverage = Math.round(expense / monthCount);
  const categories = useMemo(() => {
    const totals = new Map<string, number>();
    entries.filter((item) => item.kind === "expense").forEach((item) => totals.set(item.category, (totals.get(item.category) ?? 0) + item.amount_cents));
    return [...totals.entries()].map(([category, amount_cents]) => ({ category, amount_cents })).sort((a, b) => b.amount_cents - a.amount_cents);
  }, [entries]);
  const largestExpenses = useMemo(() => entries.filter((item) => item.kind === "expense").sort((a, b) => b.amount_cents - a.amount_cents).slice(0, 8), [entries]);

  function exportCsv() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff", buildCsv(entries)], { type: "text/csv;charset=utf-8" }));
    link.download = `relatorio-${fromMonth}-a-${toMonth}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function exportPdf() {
    setError("");
    try { await saveReportPdf(entries, { fromMonth, toMonth, income, expense, monthlyAverage }); } catch (caught) { setError(errorMessage(caught, "Não foi possível gerar o PDF.")); }
  }

  const figures = [
    { label: "Receitas", value: income, color: "text-positive" },
    { label: "Despesas", value: expense, color: "text-negative" },
    { label: "Resultado", value: income - expense, color: "" },
    { label: "Gasto médio por mês", value: monthlyAverage, color: "" },
  ];

  return <>
    <PageHeader title="Relatórios"><Button variant="secondary" onClick={exportCsv} disabled={loading || !entries.length} className="max-sm:flex-1"><Download size={17} /> CSV</Button><Button variant="secondary" onClick={() => void exportPdf()} disabled={loading || !entries.length} className="max-sm:flex-1"><FileDown size={17} /> PDF</Button></PageHeader>
    <div className="mb-6 grid grid-cols-2 gap-3 sm:flex"><Field label="De"><input type="month" value={fromMonth} max={toMonth} onChange={(event) => changeFrom(event.target.value)} className={`${inputClass} max-sm:px-2.5 sm:w-48`} /></Field><Field label="Até"><input type="month" value={toMonth} min={fromMonth} onChange={(event) => changeTo(event.target.value)} className={`${inputClass} max-sm:px-2.5 sm:w-48`} /></Field></div>
    {error && <div className="mb-5"><Notice tone="error">{error}</Notice></div>}
    <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line xl:grid-cols-4">{figures.map(({ label, value, color }) => <div key={label} className="min-w-0 bg-surface p-4 sm:p-5"><dt className="text-sm text-muted">{label}</dt><dd className={`mt-1 text-lg font-semibold tracking-tight tabular-nums sm:text-2xl ${loading ? "" : color}`}>{loading ? "..." : formatCurrency(value)}</dd></div>)}</dl>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card title="Receitas e despesas por mês">{loading ? <p className="py-20 text-center text-sm text-muted">Carregando...</p> : reports.length ? <MonthlyChart reports={reports} /> : <p className="py-20 text-center text-sm text-muted">Nenhum lançamento nesse intervalo.</p>}</Card>
      <CategoryBreakdown title="Despesas por categoria" totals={categories} loading={loading} colorOf={colorOf} />
    </div>
    <Card title="Maiores despesas" className="mt-6">{!loading && largestExpenses.length ? <ol className="mt-3 divide-y divide-line border-t border-line">{largestExpenses.map((entry) => <li key={entry.id} className="flex items-center gap-4 px-5 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.description}</p><p className="mt-0.5 truncate text-xs text-muted">{entry.category} · {formatDate(entry.due_date)}{installmentLabel(entry) ? ` · ${installmentLabel(entry)}` : ""}</p></div><KindAmount kind="expense" cents={entry.amount_cents} /></li>)}</ol> : <p className="px-5 pb-6 pt-3 text-sm text-muted">{loading ? "Carregando..." : "Nenhuma despesa nesse intervalo."}</p>}</Card>
  </>;
}
