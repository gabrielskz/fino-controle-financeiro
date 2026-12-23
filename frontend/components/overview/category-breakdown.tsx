import { Card } from "@/components/ui/surface";
import { formatCurrency } from "@/lib/format";
import type { CategoryTotal } from "@/lib/types";

export function CategoryBreakdown({ title, totals, loading, colorOf, limit = 8 }: { title: string; totals: CategoryTotal[]; loading: boolean; colorOf: (category: string) => string; limit?: number }) {
  const total = totals.reduce((sum, item) => sum + item.amount_cents, 0);
  const max = Math.max(...totals.map((item) => item.amount_cents), 1);

  return <Card title={title} className="h-fit">
    {loading ? <div className="animate-pulse space-y-5 p-5">{[1, 2, 3].map((item) => <div key={item} className="h-6 rounded bg-subtle" />)}</div>
      : totals.length ? <ul className="space-y-4 p-5">{totals.slice(0, limit).map((item) => <li key={item.category}>
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm"><span className="truncate">{item.category}</span><span className="shrink-0 tabular-nums"><span className="mr-2 text-xs text-muted">{Math.round(item.amount_cents / total * 100)}%</span><span className="font-semibold">{formatCurrency(item.amount_cents)}</span></span></div>
        <div className="h-1.5 rounded-full bg-subtle"><div className="h-full rounded-full" style={{ width: `${Math.max(item.amount_cents / max * 100, 2)}%`, backgroundColor: colorOf(item.category) }} /></div>
      </li>)}</ul> : <p className="px-5 pb-6 pt-3 text-sm text-muted">As despesas aparecem aqui, da maior para a menor.</p>}
  </Card>;
}
