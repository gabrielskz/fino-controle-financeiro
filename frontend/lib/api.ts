import { entryDescription, installmentsInMonth, lastInstallmentMonth, mentions, splitAmount, sumInstallments, withInvoices } from "@/lib/cards";
import { friendlyMessage } from "@/lib/errors";
import { currentMonth, shiftMonth } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type {
  CardPurchase,
  CardPurchasePayload,
  Category,
  CreditCard,
  DashboardData,
  Entry,
  EntryKind,
  EntryPayload,
  Recurrence,
  RecurrencePayload,
} from "@/lib/types";

const defaultCategories: Record<EntryKind, Array<{ name: string; color: string }>> = {
  expense: [
    { name: "Moradia", color: "#3b7ddd" },
    { name: "Alimentação", color: "#e2801f" },
    { name: "Transporte", color: "#c4990c" },
    { name: "Saúde", color: "#d8569f" },
    { name: "Educação", color: "#12a0bf" },
    { name: "Lazer", color: "#8b5cf6" },
    { name: "Assinaturas", color: "#9a6b4f" },
    { name: "Outros", color: "#8b958f" },
  ],
  income: [
    { name: "Salário", color: "#3b7ddd" },
    { name: "Freelance", color: "#8b5cf6" },
    { name: "Investimentos", color: "#12a0bf" },
    { name: "Reembolso", color: "#e2801f" },
    { name: "Vendas", color: "#d8569f" },
    { name: "Outras receitas", color: "#8b958f" },
  ],
};

const uniqueViolation = "23505";
const maxMonths = 120;
const pageSize = 1000;

function throwIfError(error: { message: string; code?: string } | null): void {
  if (error) throw new Error(friendlyMessage(error));
}

/** O Supabase devolve no máximo 1000 linhas por consulta e não avisa quando corta o resultado. */
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  while (true) {
    const { data, error } = await page(rows.length, rows.length + pageSize - 1);
    throwIfError(error);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < pageSize) return rows;
  }
}

export async function ensureDefaultCategories(): Promise<void> {
  const supabase = createClient();
  const { count, error } = await supabase
    .from("categories")
    .select("id", { count: "exact", head: true });
  throwIfError(error);
  if ((count ?? 0) > 0) return;

  const rows = (["expense", "income"] as EntryKind[]).flatMap((kind) =>
    defaultCategories[kind].map((category) => ({ ...category, kind })),
  );
  const { error: insertError } = await supabase.from("categories").insert(rows);
  // Outra aba pode ter criado as mesmas categorias entre a contagem e a gravação.
  if (insertError?.code !== uniqueViolation) throwIfError(insertError);
}

export async function getCategories(): Promise<Category[]> {
  await ensureDefaultCategories();
  const { data, error } = await createClient()
    .from("categories")
    .select("*")
    .order("kind")
    .order("name");
  throwIfError(error);
  return (data ?? []) as Category[];
}

export async function createCategory(
  name: string,
  kind: EntryKind,
  color = "#3b7ddd",
): Promise<Category> {
  const { data, error } = await createClient()
    .from("categories")
    .insert({ name: name.trim(), kind, color })
    .select()
    .single();
  if (error?.code === uniqueViolation) throw new Error("Essa categoria já existe.");
  throwIfError(error);
  return data as Category;
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await createClient().from("categories").delete().eq("id", id);
  throwIfError(error);
}

function dueDateForMonth(month: string, day: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

function monthsBetween(fromMonth: string, toMonth: string): string[] {
  const months: string[] = [];
  for (let month = fromMonth; month <= toMonth && months.length < maxMonths; month = shiftMonth(month, 1)) {
    months.push(month);
  }
  return months;
}

/** Meses do período em que cada recorrência já tem lançamento ou foi excluída, como "id|mês". */
async function getFilledMonths(ids: string[], fromMonth: string, toMonth: string): Promise<Set<string>> {
  const supabase = createClient();
  const [entries, exceptions] = await Promise.all(
    (["entries", "recurrence_exceptions"] as const).map((table) =>
      fetchAll((from, to) =>
        supabase
          .from(table)
          .select("recurrence_id, reference_month")
          .in("recurrence_id", ids)
          .gte("reference_month", fromMonth)
          .lte("reference_month", toMonth)
          .order("id")
          .range(from, to),
      ),
    ),
  );
  return new Set([...entries, ...exceptions].map((item) => `${item.recurrence_id}|${item.reference_month}`));
}

async function insertMissingEntries(
  recurrences: Recurrence[],
  fromMonth: string,
  toMonth: string,
  retry = true,
): Promise<void> {
  const filled = await getFilledMonths(recurrences.map((item) => item.id), fromMonth, toMonth);
  const missing = monthsBetween(fromMonth, toMonth).flatMap((month) =>
    recurrences
      .filter((item) => item.start_month <= month && (!item.end_month || item.end_month >= month))
      .filter((item) => !filled.has(`${item.id}|${month}`))
      .map((item) => ({
        description: entryDescription(item),
        amount_cents: item.amount_cents,
        kind: item.kind,
        category: item.category,
        status: "pending",
        due_date: dueDateForMonth(month, item.day_of_month),
        reference_month: month,
        notes: item.notes,
        recurrence_id: item.id,
      })),
  );
  if (!missing.length) return;

  const { error } = await createClient().from("entries").insert(missing);
  if (error?.code === uniqueViolation) {
    // Outra aba gravou parte destes lançamentos e o banco recusou o lote inteiro: grava só o que ainda falta.
    if (retry) await insertMissingEntries(recurrences, fromMonth, toMonth, false);
    return;
  }
  throwIfError(error);
}

/** Cria os lançamentos que faltam das recorrências ativas, de fromMonth a toMonth. */
export async function materializeRecurrences(fromMonth: string, toMonth = fromMonth): Promise<void> {
  const { data, error } = await createClient()
    .from("recurrences")
    .select("*")
    .eq("active", true)
    .lte("start_month", toMonth)
    .or(`end_month.is.null,end_month.gte.${fromMonth}`);
  throwIfError(error);
  if (data?.length) await insertMissingEntries(data as Recurrence[], fromMonth, toMonth);
}

/** Cartões com as compras parceladas de cada um. */
export async function getCards(): Promise<CreditCard[]> {
  const supabase = createClient();
  const [{ data, error }, purchases] = await Promise.all([
    supabase.from("recurrences").select("*").eq("is_card", true).order("description"),
    fetchAll((from, to) => supabase.from("card_purchases").select("*").order("created_at").order("id").range(from, to)),
  ]);
  throwIfError(error);
  return ((data ?? []) as Recurrence[]).map((card) => ({
    ...card,
    purchases: (purchases as CardPurchase[]).filter((purchase) => purchase.card_id === card.id),
  }));
}

/** Lançamentos como estão no banco. Quem exibe ou soma precisa passar por withInvoices. */
async function getEntries(
  fromMonth: string,
  toMonth = fromMonth,
  { onlyPendingExpenses = false } = {},
): Promise<Entry[]> {
  const supabase = createClient();
  const rows = await fetchAll((from, to) => {
    const months = supabase
      .from("entries")
      .select("*")
      .gte("reference_month", fromMonth)
      .lte("reference_month", toMonth);
    return (onlyPendingExpenses ? months.eq("kind", "expense").eq("status", "pending") : months)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to);
  });
  return rows as Entry[];
}

async function getPreviousPendingExpenses(month: string): Promise<Entry[]> {
  return getEntries("0000-01", shiftMonth(month, -1), { onlyPendingExpenses: true });
}

export async function getReportEntries(fromMonth: string, toMonth: string): Promise<Entry[]> {
  await materializeRecurrences(fromMonth, toMonth);
  const [cards, rows] = await Promise.all([getCards(), getEntries(fromMonth, toMonth)]);
  // Fatura sem total nem parcelas ainda não é um gasto.
  return withInvoices(rows, cards).filter((entry) => entry.amount_cents > 0);
}

export async function getDashboard(month: string): Promise<DashboardData> {
  await materializeRecurrences(month);
  const [cards, monthRows, previousRows] = await Promise.all([
    getCards(),
    getEntries(month),
    month === currentMonth() ? getPreviousPendingExpenses(month) : [],
  ]);
  const entries = withInvoices(monthRows, cards);
  const income = entries.filter((item) => item.kind === "income").reduce((sum, item) => sum + item.amount_cents, 0);
  const expense = entries.filter((item) => item.kind === "expense").reduce((sum, item) => sum + item.amount_cents, 0);
  const categoryMap = new Map<string, number>();
  entries.filter((item) => item.kind === "expense" && item.amount_cents > 0).forEach((item) => {
    categoryMap.set(item.category, (categoryMap.get(item.category) ?? 0) + item.amount_cents);
  });

  return {
    reference_month: month,
    income_cents: income,
    expense_cents: expense,
    balance_cents: income - expense,
    paid_expense_cents: entries.filter((item) => item.kind === "expense" && item.status === "paid").reduce((sum, item) => sum + item.amount_cents, 0),
    pending_expense_cents: entries.filter((item) => item.kind === "expense" && item.status === "pending").reduce((sum, item) => sum + item.amount_cents, 0),
    pending_income_cents: entries.filter((item) => item.kind === "income" && item.status === "pending").reduce((sum, item) => sum + item.amount_cents, 0),
    categories: [...categoryMap.entries()]
      .map(([category, amount_cents]) => ({ category, amount_cents }))
      .sort((a, b) => b.amount_cents - a.amount_cents),
    entries,
    previous_pending: withInvoices(previousRows, cards),
    cards,
  };
}

export async function createEntry(payload: EntryPayload): Promise<Entry> {
  const { data, error } = await createClient().from("entries").insert(payload).select().single();
  throwIfError(error);
  return data as Entry;
}

function shiftDueDate(dueDate: string | null, amount: number): string | null {
  if (!dueDate) return null;
  const day = Number(dueDate.slice(8, 10));
  return dueDateForMonth(shiftMonth(dueDate.slice(0, 7), amount), day);
}

export async function createInstallmentEntries(
  payload: EntryPayload,
  installmentCount: number,
): Promise<Entry[]> {
  if (payload.amount_cents < installmentCount) {
    throw new Error("O valor total é baixo demais para essa quantidade de parcelas.");
  }
  const groupId = crypto.randomUUID();
  const rows = splitAmount(payload.amount_cents, installmentCount).map((amount_cents, index) => ({
    ...payload,
    amount_cents,
    status: "pending",
    reference_month: shiftMonth(payload.reference_month, index),
    due_date: shiftDueDate(payload.due_date, index),
    installment_group_id: groupId,
    installment_number: index + 1,
    installment_total: installmentCount,
  }));
  const { data, error } = await createClient().from("entries").insert(rows).select();
  throwIfError(error);
  return (data ?? []) as Entry[];
}

export async function updateEntry(id: string, payload: Partial<EntryPayload>): Promise<Entry> {
  const { data, error } = await createClient().from("entries").update(payload).eq("id", id).select().single();
  throwIfError(error);
  return data as Entry;
}

async function stopRecurrenceFromMonth(recurrenceId: string, month: string): Promise<void> {
  const supabase = createClient();

  const { data: recurrence, error: recurrenceError } = await supabase
    .from("recurrences")
    .select("start_month, end_month")
    .eq("id", recurrenceId)
    .maybeSingle();
  throwIfError(recurrenceError);

  const { error: entriesError } = await supabase
    .from("entries")
    .delete()
    .eq("recurrence_id", recurrenceId)
    .gte("reference_month", month);
  throwIfError(entriesError);

  if (!recurrence) return;

  if (recurrence.start_month >= month) {
    const { error } = await supabase.from("recurrences").delete().eq("id", recurrenceId);
    throwIfError(error);
    return;
  }

  const { error: exceptionsError } = await supabase
    .from("recurrence_exceptions")
    .delete()
    .eq("recurrence_id", recurrenceId)
    .gte("reference_month", month);
  throwIfError(exceptionsError);

  const previousMonth = shiftMonth(month, -1);
  const endMonth = recurrence.end_month && recurrence.end_month < previousMonth ? recurrence.end_month : previousMonth;
  const { error: updateError } = await supabase
    .from("recurrences")
    .update({ end_month: endMonth, active: false })
    .eq("id", recurrenceId);
  throwIfError(updateError);
}

export type DeleteEntryScope = "month" | "future" | "similar-future" | "installments";

export async function deleteEntry(
  entry: Pick<Entry, "id" | "description" | "amount_cents" | "kind" | "category" | "recurrence_id" | "reference_month" | "installment_group_id">,
  scope: DeleteEntryScope = "month",
): Promise<void> {
  const supabase = createClient();
  if (entry.recurrence_id && scope === "future") {
    await stopRecurrenceFromMonth(entry.recurrence_id, entry.reference_month);
    return;
  }

  if (scope === "installments") {
    if (!entry.installment_group_id) throw new Error("Este lançamento não faz parte de um parcelamento.");
    const { data, error } = await supabase
      .from("entries")
      .delete()
      .eq("installment_group_id", entry.installment_group_id)
      .select("id");
    throwIfError(error);
    if (!data?.length) throw new Error("O parcelamento não foi encontrado ou não pôde ser excluído.");
    return;
  }

  if (scope === "similar-future") {
    const { error } = await supabase
      .from("entries")
      .delete()
      .eq("description", entry.description)
      .eq("amount_cents", entry.amount_cents)
      .eq("kind", entry.kind)
      .eq("category", entry.category)
      .is("recurrence_id", null)
      .is("installment_group_id", null)
      .gte("reference_month", entry.reference_month);
    throwIfError(error);
    return;
  }

  if (entry.recurrence_id) {
    const { error: exceptionError } = await supabase
      .from("recurrence_exceptions")
      .upsert(
        {
          recurrence_id: entry.recurrence_id,
          reference_month: entry.reference_month,
        },
        { onConflict: "user_id,recurrence_id,reference_month" },
      );
    throwIfError(exceptionError);
  }

  const { data, error } = await supabase
    .from("entries")
    .delete()
    .eq("id", entry.id)
    .select("id")
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new Error("O lançamento não foi encontrado ou não pôde ser excluído.");
}

/** Faturas sem total ficam de fora: não dá para pagar um valor que a pessoa ainda não informou. */
export async function markMonthExpensesPaid(month: string): Promise<number> {
  const { data, error } = await createClient()
    .from("entries")
    .update({ status: "paid" })
    .eq("reference_month", month)
    .eq("kind", "expense")
    .eq("status", "pending")
    .gt("amount_cents", 0)
    .select("id");
  throwIfError(error);
  return data?.length ?? 0;
}

export async function deleteOwnAccount(): Promise<void> {
  const { error } = await createClient().rpc("delete_own_account");
  throwIfError(error);
}

export async function getRecurrences(): Promise<Recurrence[]> {
  const { data, error } = await createClient()
    .from("recurrences")
    .select("*")
    .eq("is_card", false)
    .order("active", { ascending: false })
    .order("description");
  throwIfError(error);
  return (data ?? []) as Recurrence[];
}

export async function createRecurrence(payload: RecurrencePayload): Promise<Recurrence> {
  const { data, error } = await createClient().from("recurrences").insert(payload).select().single();
  throwIfError(error);
  return data as Recurrence;
}

/** Leva os campos alterados aos lançamentos pendentes já criados, de fromMonth em diante. */
async function updatePendingRecurrenceEntries(
  previous: Recurrence,
  payload: Partial<RecurrencePayload>,
  fromMonth: string,
): Promise<void> {
  const supabase = createClient();
  const next = { ...previous, ...payload };
  const changes: Partial<EntryPayload> = {};
  if (next.description !== previous.description) changes.description = entryDescription(next);
  if (next.amount_cents !== previous.amount_cents) changes.amount_cents = next.amount_cents;
  if (next.kind !== previous.kind) changes.kind = next.kind;
  if (next.category !== previous.category) changes.category = next.category;
  if (next.notes !== previous.notes) changes.notes = next.notes;

  if (Object.keys(changes).length) {
    const { error } = await supabase
      .from("entries")
      .update(changes)
      .eq("recurrence_id", previous.id)
      .eq("status", "pending")
      .gte("reference_month", fromMonth);
    throwIfError(error);
  }

  if (next.day_of_month === previous.day_of_month) return;

  const { data, error } = await supabase
    .from("entries")
    .select("id, reference_month")
    .eq("recurrence_id", previous.id)
    .eq("status", "pending")
    .gte("reference_month", fromMonth);
  throwIfError(error);
  const results = await Promise.all((data ?? []).map((entry) =>
    supabase
      .from("entries")
      .update({ due_date: dueDateForMonth(entry.reference_month, next.day_of_month) })
      .eq("id", entry.id)
      .eq("status", "pending"),
  ));
  results.forEach((result) => throwIfError(result.error));
}

/** Remove os lançamentos pendentes que ficaram fora do período quando o fim é antecipado ou o início, adiado. */
async function deletePendingOutsidePeriod(previous: Recurrence, next: Recurrence, fromMonth: string): Promise<void> {
  const supabase = createClient();
  if (next.end_month && (!previous.end_month || next.end_month < previous.end_month)) {
    const { error } = await supabase
      .from("entries")
      .delete()
      .eq("recurrence_id", previous.id)
      .eq("status", "pending")
      .gt("reference_month", next.end_month);
    throwIfError(error);
  }
  if (next.start_month > previous.start_month) {
    const { error } = await supabase
      .from("entries")
      .delete()
      .eq("recurrence_id", previous.id)
      .eq("status", "pending")
      .gte("reference_month", fromMonth)
      .lt("reference_month", next.start_month);
    throwIfError(error);
  }
}

/**
 * Os meses em pausa não devem ganhar lançamentos depois da reativação. Ao pausar, o que era devido até agora
 * é criado; ao reativar, os meses anteriores que continuam vazios são marcados como exceção.
 */
async function settlePastMonths(previous: Recurrence, next: Recurrence, fromMonth: string): Promise<void> {
  if (previous.active === next.active) return;
  const limit = shiftMonth(fromMonth, 1 - maxMonths);
  const firstMonth = previous.start_month > limit ? previous.start_month : limit;

  if (previous.active) {
    if (firstMonth <= fromMonth) await insertMissingEntries([previous], firstMonth, fromMonth);
    return;
  }

  const lastMonth = shiftMonth(fromMonth, -1);
  if (firstMonth > lastMonth) return;
  const filled = await getFilledMonths([previous.id], firstMonth, lastMonth);
  const skipped = monthsBetween(firstMonth, lastMonth)
    .filter((month) => !filled.has(`${previous.id}|${month}`))
    .map((month) => ({ recurrence_id: previous.id, reference_month: month }));
  if (!skipped.length) return;
  const { error } = await createClient()
    .from("recurrence_exceptions")
    .upsert(skipped, { onConflict: "user_id,recurrence_id,reference_month" });
  throwIfError(error);
}

export async function updateRecurrence(
  id: string,
  payload: Partial<RecurrencePayload>,
  fromMonth: string,
): Promise<Recurrence> {
  const supabase = createClient();
  const { data: current, error: previousError } = await supabase
    .from("recurrences")
    .select("*")
    .eq("id", id)
    .single();
  throwIfError(previousError);

  const previous = current as Recurrence;
  const next = { ...previous, ...payload };

  // Os lançamentos vêm antes: se algo falhar, salvar de novo ainda encontra a diferença e refaz tudo.
  await settlePastMonths(previous, next, fromMonth);
  await updatePendingRecurrenceEntries(previous, payload, fromMonth);
  await deletePendingOutsidePeriod(previous, next, fromMonth);

  const { data, error } = await supabase.from("recurrences").update(payload).eq("id", id).select().single();
  throwIfError(error);
  return data as Recurrence;
}

export async function deleteRecurrence(id: string, fromMonth: string): Promise<void> {
  const supabase = createClient();
  const { error: entriesError } = await supabase
    .from("entries")
    .delete()
    .eq("recurrence_id", id)
    .gte("reference_month", fromMonth);
  throwIfError(entriesError);

  const { error } = await supabase.from("recurrences").delete().eq("id", id);
  throwIfError(error);
}

/** Exclui o cartão e as faturas de fromMonth em diante. As anteriores ficam no histórico. */
export async function deleteCard(card: CreditCard, fromMonth: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("entries")
    .select("id, reference_month")
    .eq("recurrence_id", card.id)
    .eq("amount_cents", 0)
    .lt("reference_month", fromMonth);
  throwIfError(error);
  // As parcelas somem com o cartão, então as faturas antigas sem total guardam a soma delas antes disso.
  const results = await Promise.all((data ?? []).map(({ id, reference_month }) => {
    const amount_cents = sumInstallments(installmentsInMonth(card.purchases, reference_month));
    return amount_cents
      ? supabase.from("entries").update({ amount_cents }).eq("id", id)
      : supabase.from("entries").delete().eq("id", id);
  }));
  results.forEach((result) => throwIfError(result.error));
  await deleteRecurrence(card.id, fromMonth);
}

/** Última despesa lançada à mão, de fromMonth em diante, que cita o cartão. */
export async function lastManualInvoice(cardName: string, fromMonth: string): Promise<Pick<Entry, "category" | "reference_month"> | null> {
  const rows = await fetchAll((from, to) =>
    createClient()
      .from("entries")
      .select("description, category, reference_month")
      .eq("kind", "expense")
      .is("recurrence_id", null)
      .gte("reference_month", fromMonth)
      .order("reference_month", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return rows.find((row) => mentions(row.description, cardName)) ?? null;
}

/** Uma fatura excluída volta a existir quando uma compra passa a ter parcela nela. */
async function restoreInvoices(purchase: CardPurchasePayload): Promise<void> {
  const { error } = await createClient()
    .from("recurrence_exceptions")
    .delete()
    .eq("recurrence_id", purchase.card_id)
    .gte("reference_month", purchase.first_month)
    .lte("reference_month", lastInstallmentMonth(purchase));
  throwIfError(error);
}

/** Cria a compra parcelada ou, com id, altera uma existente. */
export async function saveCardPurchase(payload: CardPurchasePayload, id?: string): Promise<CardPurchase> {
  if (payload.amount_cents < payload.installment_total) {
    throw new Error("O valor total é baixo demais para essa quantidade de parcelas.");
  }
  await restoreInvoices(payload);
  const table = createClient().from("card_purchases");
  const { data, error } = await (id ? table.update(payload).eq("id", id) : table.insert(payload)).select().single();
  throwIfError(error);
  return data as CardPurchase;
}

export async function deleteCardPurchase(id: string): Promise<void> {
  const { error } = await createClient().from("card_purchases").delete().eq("id", id);
  throwIfError(error);
}
