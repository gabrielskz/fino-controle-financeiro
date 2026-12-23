export type EntryKind = "income" | "expense";
export type EntryStatus = "pending" | "paid" | "received";
export type AppView = "overview" | "cards" | "categories" | "recurrences" | "reports" | "settings";

export interface Entry {
  id: string;
  user_id: string;
  description: string;
  amount_cents: number;
  kind: EntryKind;
  category: string;
  status: EntryStatus;
  due_date: string | null;
  reference_month: string;
  notes: string | null;
  recurrence_id: string | null;
  installment_group_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
  created_at: string;
  updated_at: string;
  /** Presente só nas faturas de cartão. Não existe no banco: é preenchido na leitura. */
  invoice?: Invoice;
}

export interface CardInstallment {
  purchase_id: string;
  description: string;
  number: number;
  total: number;
  amount_cents: number;
}

export interface Invoice {
  /** Ainda sem o total digitado; até lá, o valor do lançamento é a soma das parcelas. */
  waiting: boolean;
  installments: CardInstallment[];
}

export interface EntryPayload {
  description: string;
  amount_cents: number;
  kind: EntryKind;
  category: string;
  status: EntryStatus;
  due_date: string | null;
  reference_month: string;
  notes: string | null;
  recurrence_id?: string | null;
  installment_group_id?: string | null;
  installment_number?: number | null;
  installment_total?: number | null;
}

export interface EntrySubmission {
  payload: EntryPayload;
  installment_count: number;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  kind: EntryKind;
  color: string;
  created_at: string;
}

export interface Recurrence {
  id: string;
  user_id: string;
  description: string;
  amount_cents: number;
  kind: EntryKind;
  category: string;
  day_of_month: number;
  start_month: string;
  end_month: string | null;
  notes: string | null;
  active: boolean;
  /** Cartão de crédito: gera a fatura do mês sem valor, à espera do total. */
  is_card: boolean;
  created_at: string;
  updated_at: string;
}

export type RecurrencePayload = Omit<
  Recurrence,
  "id" | "user_id" | "is_card" | "created_at" | "updated_at"
> & { is_card?: boolean };

export interface CardPurchase {
  id: string;
  user_id: string;
  card_id: string;
  description: string;
  amount_cents: number;
  installment_total: number;
  first_month: string;
  created_at: string;
}

export type CardPurchasePayload = Omit<CardPurchase, "id" | "user_id" | "created_at">;

export interface CreditCard extends Recurrence {
  purchases: CardPurchase[];
}

export interface CategoryTotal {
  category: string;
  amount_cents: number;
}

export interface DashboardData {
  reference_month: string;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
  paid_expense_cents: number;
  pending_expense_cents: number;
  pending_income_cents: number;
  categories: CategoryTotal[];
  entries: Entry[];
  /** Despesas pendentes de meses anteriores. Só vem preenchido no mês atual e não entra nos totais. */
  previous_pending: Entry[];
  cards: CreditCard[];
}

export interface MonthlyReport {
  month: string;
  income_cents: number;
  expense_cents: number;
  balance_cents: number;
}
