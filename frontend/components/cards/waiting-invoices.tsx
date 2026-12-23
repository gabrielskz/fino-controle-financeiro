import { CreditCard } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isOverdue } from "@/lib/bills";
import { formatCurrency, formatDate, todayDate } from "@/lib/format";
import type { Entry } from "@/lib/types";

/** Faturas que só esperam o total para entrar na conta do mês. */
export function WaitingInvoices({ entries, onOpen }: { entries: Entry[]; onOpen: (entry: Entry) => void }) {
  if (!entries.length) return null;
  return <section aria-label="Faturas sem total" className="mb-6 rounded-2xl border border-line bg-surface"><ul className="divide-y divide-line">{entries.map((entry) => <li key={entry.id} className="flex items-center gap-3 p-4 sm:px-5">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-subtle"><CreditCard size={18} /></span>
    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{entry.description}</p><p className="mt-0.5 text-xs text-muted">{entry.due_date ? `${isOverdue(entry, todayDate()) ? "Venceu" : "Vence"} ${formatDate(entry.due_date)}` : "Sem vencimento"}{entry.amount_cents > 0 && ` · ${formatCurrency(entry.amount_cents)} em parcelas`}</p></div>
    <Button variant="secondary" onClick={() => onOpen(entry)} aria-label={`Digitar total: ${entry.description}`}>Digitar total</Button>
  </li>)}</ul></section>;
}
