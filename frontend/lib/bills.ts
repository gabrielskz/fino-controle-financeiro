import type { Entry } from "@/lib/types";

export type BillsStatus =
  | { state: "overdue"; count: number; amount_cents: number }
  | { state: "next"; entry: Entry }
  | { state: "clear" };

/** Sem vencimento, a despesa só atrasa quando o mês dela termina. */
export function isOverdue(entry: Entry, today: string): boolean {
  if (entry.kind !== "expense" || entry.status !== "pending") return false;
  return entry.due_date ? entry.due_date < today : entry.reference_month < today.slice(0, 7);
}

/** O que mais pede atenção nas despesas pendentes: as vencidas ou, sem nenhuma, a próxima a vencer. */
export function billsStatus(entries: Entry[], today: string): BillsStatus {
  const pending = entries.filter((entry) => entry.kind === "expense" && entry.status === "pending");
  const overdue = pending.filter((entry) => isOverdue(entry, today));
  if (overdue.length) {
    return { state: "overdue", count: overdue.length, amount_cents: overdue.reduce((sum, entry) => sum + entry.amount_cents, 0) };
  }
  // Sem vencimento vai para o fim, porque não há data para cobrar.
  const [entry] = [...pending].sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  return entry ? { state: "next", entry } : { state: "clear" };
}
