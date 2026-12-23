"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileDown } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { CategoryBreakdown } from "@/components/overview/category-breakdown";
import { MonthlyChart } from "@/components/reports/monthly-chart";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { Card, Notice, PageHeader } from "@/components/ui/surface";
import { getReportEntries } from "@/lib/api";
import { currentMonth, formatCurrency, formatDate, formatMonth, shiftMonth } from "@/lib/format";
import type { Entry, MonthlyReport } from "@/lib/types";

export function ReportsView({ colorOf }: { colorOf: (category: string) => string }) {
  const [fromMonth, setFromMonth] = useState(() => shiftMonth(currentMonth(), -5));
  const [toMonth, setToMonth] = useState(currentMonth);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getReportEntries(fromMonth, toMonth).then((data) => { if (active) setEntries(data); }).catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : "Não foi possível carregar."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fromMonth, toMonth]);

  function changeFrom(value: string) { setLoading(true); setError(""); setFromMonth(value); }
  function changeTo(value: string) { setLoading(true); setError(""); setToMonth(value); }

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
    const rows = [["Mês", "Data", "Tipo", "Descrição", "Categoria", "Situação", "Parcela", "Valor"], ...entries.map((entry) => [entry.reference_month, entry.due_date ?? "", entry.kind === "income" ? "Receita" : "Despesa", entry.description, entry.category, entry.status, installmentLabel(entry), (entry.amount_cents / 100).toFixed(2).replace(".", ",")])];
    const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(";")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
    link.download = `relatorio-${fromMonth}-a-${toMonth}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function exportPdf() {
    const document = new jsPDF();
    document.setFontSize(18);
    document.text("Relatório financeiro", 14, 18);
    document.setFontSize(10);
    document.setTextColor(90);
    document.text(`${formatMonth(fromMonth)} a ${formatMonth(toMonth)}`, 14, 25);
    document.setTextColor(20);
    document.text(`Receitas: ${formatCurrency(income)}`, 14, 35);
    document.text(`Despesas: ${formatCurrency(expense)}`, 14, 41);
    document.text(`Resultado: ${formatCurrency(income - expense)}`, 14, 47);
    document.text(`Média mensal de gastos: ${formatCurrency(monthlyAverage)}`, 14, 53);
    autoTable(document, {
      startY: 61,
      head: [["Data", "Tipo", "Descrição", "Categoria", "Situação", "Valor"]],
      body: entries.map((entry) => [formatDate(entry.due_date), entry.kind === "income" ? "Receita" : "Despesa", `${entry.description}${installmentLabel(entry) ? ` (${installmentLabel(entry)})` : ""}`, entry.category, entry.status === "pending" ? "Pendente" : "Concluído", formatCurrency(entry.amount_cents)]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [23, 35, 29] },
      alternateRowStyles: { fillColor: [246, 247, 243] },
    });
    document.save(`relatorio-${fromMonth}-a-${toMonth}.pdf`);
  }

  const figures = [["Receitas", income], ["Despesas", expense], ["Resultado", income - expense], ["Gasto médio por mês", monthlyAverage]] as const;

  return <>
    <PageHeader title="Relatórios"><Button variant="secondary" onClick={exportCsv} disabled={loading || !entries.length} className="max-sm:flex-1"><Download size={17} /> CSV</Button><Button variant="secondary" onClick={exportPdf} disabled={loading || !entries.length} className="max-sm:flex-1"><FileDown size={17} /> PDF</Button></PageHeader>
    <div className="mb-6 grid grid-cols-2 gap-3 sm:flex"><Field label="De"><input type="month" value={fromMonth} max={toMonth} onChange={(event) => event.target.value && changeFrom(event.target.value)} className={`${inputClass} sm:w-48`} /></Field><Field label="Até"><input type="month" value={toMonth} min={fromMonth} onChange={(event) => event.target.value && changeTo(event.target.value)} className={`${inputClass} sm:w-48`} /></Field></div>
    {error && <div className="mb-5"><Notice tone="error">{error}</Notice></div>}
    <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line xl:grid-cols-4">{figures.map(([label, value]) => <div key={label} className="min-w-0 bg-surface p-4 sm:p-5"><dt className="text-sm text-muted">{label}</dt><dd className={`mt-1 text-lg font-semibold tracking-tight tabular-nums sm:text-2xl ${label === "Resultado" && value < 0 && !loading ? "text-negative" : ""}`}>{loading ? "..." : formatCurrency(value)}</dd></div>)}</dl>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card title="Receitas e despesas por mês">{loading ? <p className="py-20 text-center text-sm text-muted">Carregando...</p> : reports.length ? <MonthlyChart reports={reports} /> : <p className="py-20 text-center text-sm text-muted">Nenhum lançamento nesse intervalo.</p>}</Card>
      <CategoryBreakdown title="Despesas por categoria" totals={categories} loading={loading} colorOf={colorOf} />
    </div>
    <Card title="Maiores despesas" className="mt-6">{!loading && largestExpenses.length ? <ol className="mt-3 divide-y divide-line border-t border-line">{largestExpenses.map((entry) => <li key={entry.id} className="flex items-center gap-4 px-5 py-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.description}</p><p className="mt-0.5 truncate text-xs text-muted">{entry.category} · {formatDate(entry.due_date)}{installmentLabel(entry) ? ` · ${installmentLabel(entry)}` : ""}</p></div><span className="text-sm font-semibold tabular-nums">{formatCurrency(entry.amount_cents)}</span></li>)}</ol> : <p className="px-5 pb-6 pt-3 text-sm text-muted">{loading ? "Carregando..." : "Nenhuma despesa nesse intervalo."}</p>}</Card>
  </>;
}

function inclusiveMonthCount(fromMonth: string, toMonth: string): number {
  const [fromYear, fromNumber] = fromMonth.split("-").map(Number);
  const [toYear, toNumber] = toMonth.split("-").map(Number);
  return Math.max((toYear - fromYear) * 12 + toNumber - fromNumber + 1, 1);
}

function installmentLabel(entry: Entry): string {
  return entry.installment_number && entry.installment_total ? `Parcela ${entry.installment_number}/${entry.installment_total}` : "";
}
