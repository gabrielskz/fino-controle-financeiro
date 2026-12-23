"use client";

import { useState } from "react";

import { formatCurrency, formatMonth } from "@/lib/format";
import type { MonthlyReport } from "@/lib/types";

const plotHeight = 200;
const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

/** Colunas de receitas e despesas por mês, com os valores ao passar o mouse, focar ou tocar. */
export function MonthlyChart({ reports }: { reports: MonthlyReport[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const step = niceStep(Math.max(...reports.flatMap((item) => [item.income_cents, item.expense_cents]), 1) / 4);
  const top = Math.ceil(Math.max(...reports.flatMap((item) => [item.income_cents, item.expense_cents]), 1) / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step);
  const current = reports.find((item) => item.month === selected);

  return <div className="p-5">
    <div className="mb-5 flex min-h-10 flex-wrap items-center gap-x-5 gap-y-1 text-sm" aria-live="polite">
      {current && <span className="font-semibold">{formatMonth(current.month)}</span>}
      <LegendItem color="bg-chart-income" label="Receitas" value={current?.income_cents} />
      <LegendItem color="bg-chart-expense" label="Despesas" value={current?.expense_cents} />
      {current && <span className="text-muted">Resultado <strong className="font-semibold text-ink tabular-nums">{formatCurrency(current.balance_cents)}</strong></span>}
    </div>
    <div className="flex">
      <div className="relative w-12 shrink-0 text-xs tabular-nums text-muted" style={{ height: plotHeight }} aria-hidden="true">{ticks.map((tick) => <span key={tick} className="absolute right-3 translate-y-1/2" style={{ bottom: tick / top * plotHeight }}>{compact.format(tick / 100)}</span>)}</div>
      <div className="min-w-0 flex-1 overflow-x-auto pb-1"><div className="relative" style={{ minWidth: reports.length * 40 }}>
        {ticks.map((tick) => <div key={tick} className="absolute inset-x-0 border-t border-line" style={{ top: plotHeight - tick / top * plotHeight }} />)}
        <div className="relative flex" onMouseLeave={() => setSelected(null)}>{reports.map((item) => <button key={item.month} type="button" onMouseEnter={() => setSelected(item.month)} onFocus={() => setSelected(item.month)} onClick={() => setSelected(item.month)} aria-label={`${formatMonth(item.month)}: receitas ${formatCurrency(item.income_cents)}, despesas ${formatCurrency(item.expense_cents)}`} className="min-w-0 flex-1 rounded-lg focus-visible:outline-offset-0">
          <span className={`flex items-end justify-center gap-0.5 rounded-t-lg ${selected === item.month ? "bg-ink/5" : ""}`} style={{ height: plotHeight }}><Column className="bg-chart-income" height={item.income_cents / top} /><Column className="bg-chart-expense" height={item.expense_cents / top} /></span>
          <span className={`mt-2 block text-xs ${selected === item.month ? "font-semibold" : "text-muted"}`}>{shortMonth(item.month)}</span>
        </button>)}</div>
      </div></div>
    </div>
    <details className="mt-5 text-sm"><summary className="w-fit font-medium text-muted hover:text-ink">Ver em tabela</summary><div className="mt-3 overflow-x-auto"><table className="w-full text-right tabular-nums"><thead><tr className="border-b border-line text-muted"><th className="py-2 pr-3 text-left font-medium">Mês</th><th className="px-3 py-2 font-medium">Receitas</th><th className="px-3 py-2 font-medium">Despesas</th><th className="py-2 pl-3 font-medium">Resultado</th></tr></thead><tbody>{reports.map((item) => <tr key={item.month} className="border-b border-line last:border-0"><th scope="row" className="whitespace-nowrap py-2 pr-3 text-left font-normal">{formatMonth(item.month)}</th><td className="whitespace-nowrap px-3 py-2">{formatCurrency(item.income_cents)}</td><td className="whitespace-nowrap px-3 py-2">{formatCurrency(item.expense_cents)}</td><td className="whitespace-nowrap py-2 pl-3 font-semibold">{formatCurrency(item.balance_cents)}</td></tr>)}</tbody></table></div></details>
  </div>;
}

function Column({ height, className }: { height: number; className: string }) {
  return <span className={`w-[38%] max-w-5 rounded-t ${className}`} style={{ height: height ? Math.max(height * plotHeight, 2) : 0 }} />;
}

function LegendItem({ color, label, value }: { color: string; label: string; value?: number }) {
  return <span className="flex items-center gap-2 text-muted"><i className={`h-2.5 w-2.5 rounded-sm ${color}`} />{label}{value !== undefined && <strong className="font-semibold text-ink tabular-nums">{formatCurrency(value)}</strong>}</span>;
}

/** Arredonda o intervalo do eixo para 1, 2 ou 5 vezes uma potência de dez. */
function niceStep(value: number): number {
  const power = 10 ** Math.floor(Math.log10(value));
  const ratio = value / power;
  return (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * power;
}

function shortMonth(value: string): string {
  const [year, month] = value.split("-").map(Number);
  const name = new Intl.DateTimeFormat("pt-BR", { month: "short" }).format(new Date(year, month - 1, 1)).replace(".", "");
  return month === 1 ? `${name}/${String(year).slice(2)}` : name;
}
