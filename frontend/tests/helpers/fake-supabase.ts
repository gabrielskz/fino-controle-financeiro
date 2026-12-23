/**
 * Banco falso em memória, com apenas o que lib/api.ts usa do cliente Supabase.
 * Nenhum teste acessa a rede. Método ou filtro não previsto gera erro, em vez de ser ignorado.
 */
export type Row = Record<string, unknown>;
type TableName = "entries" | "recurrences" | "recurrence_exceptions" | "card_purchases";
type DbError = { message: string; code?: string };
type Result = { data: unknown; error: DbError | null };

export class FakeSupabase {
  tables: Record<TableName, Row[]> = { entries: [], recurrences: [], recurrence_exceptions: [], card_purchases: [] };
  /** Limite de linhas por consulta, como no Supabase. */
  maxRows = 1000;
  /** Executado uma vez, logo antes da próxima gravação, para simular outra aba. */
  beforeInsert: (() => void) | null = null;
  requests = 0;
  private nextId = 1;

  from(table: TableName) {
    return new Query(this, table);
  }

  newId(): string {
    return `id-${this.nextId++}`;
  }

  /** Reproduz as restrições das migrações que importam para os cálculos. */
  violation(table: TableName, rows: Row[]): DbError | null {
    if (table === "recurrence_exceptions") return null;
    // Zero é a fatura de cartão que ainda espera o total.
    const mayBeZero = (row: Row) => table === "recurrences" ? row.is_card === true : table === "entries" && row.status === "pending";
    if (rows.some((row) => !Number.isInteger(row.amount_cents) || Number(row.amount_cents) < (mayBeZero(row) ? 0 : 1))) {
      return { code: "23514", message: "amount_cents fora do permitido" };
    }
    if (table === "entries") {
      const keys = rows
        .filter((row) => row.recurrence_id)
        .map((row) => `${row.recurrence_id}|${row.reference_month}`);
      if (new Set(keys).size !== keys.length) {
        return { code: "23505", message: "entries_recurrence_month_key" };
      }
    }
    return null;
  }

  remove(table: TableName, removed: Row[]): void {
    this.tables[table] = this.tables[table].filter((row) => !removed.includes(row));
    if (table !== "recurrences") return;
    const ids = removed.map((row) => row.id);
    // on delete set null / on delete cascade
    this.tables.entries = this.tables.entries.map((row) =>
      ids.includes(row.recurrence_id) ? { ...row, recurrence_id: null } : row,
    );
    this.tables.recurrence_exceptions = this.tables.recurrence_exceptions.filter(
      (row) => !ids.includes(row.recurrence_id),
    );
    this.tables.card_purchases = this.tables.card_purchases.filter((row) => !ids.includes(row.card_id));
  }
}

class Query implements PromiseLike<Result> {
  private action: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private values: Row[] = [];
  private conflictKeys: string[] = [];
  private filters: Array<(row: Row) => boolean> = [];
  private sorts: Array<{ column: string; ascending: boolean }> = [];
  private window: [number, number] | null = null;
  private mode: "many" | "single" | "maybeSingle" = "many";

  constructor(private db: FakeSupabase, private table: TableName) {}

  select() { return this; }
  insert(values: Row | Row[]) { return this.write("insert", values); }
  update(values: Row) { return this.write("update", values); }
  delete() { return this.write("delete", []); }
  upsert(values: Row | Row[], options: { onConflict: string }) {
    this.conflictKeys = options.onConflict.split(",");
    return this.write("upsert", values);
  }

  eq(column: string, value: unknown) { return this.where((row) => row[column] === value); }
  is(column: string, value: null) { return this.where((row) => (row[column] ?? null) === value); }
  in(column: string, values: unknown[]) { return this.where((row) => values.includes(row[column])); }
  gte(column: string, value: string) { return this.where((row) => compare(row, column, value, (order) => order >= 0)); }
  lte(column: string, value: string) { return this.where((row) => compare(row, column, value, (order) => order <= 0)); }
  gt(column: string, value: string | number) { return this.where((row) => compare(row, column, value, (order) => order > 0)); }
  lt(column: string, value: string) { return this.where((row) => compare(row, column, value, (order) => order < 0)); }
  or(expression: string) {
    const options = expression.split(",").map((part) => {
      const [column, operator, value] = part.split(".");
      if (operator === "is" && value === "null") return (row: Row) => (row[column] ?? null) === null;
      if (operator === "gte") return (row: Row) => compare(row, column, value, (order) => order >= 0);
      throw new Error(`Filtro não suportado no banco falso: ${part}`);
    });
    return this.where((row) => options.some((matches) => matches(row)));
  }

  order(column: string, options: { ascending?: boolean } = {}) {
    this.sorts.push({ column, ascending: options.ascending ?? true });
    return this;
  }
  range(from: number, to: number) { this.window = [from, to]; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybeSingle"; return this; }

  then<A = Result, B = never>(
    resolve?: ((value: Result) => A | PromiseLike<A>) | null,
    reject?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve().then(() => this.run()).then(resolve, reject);
  }

  private write(action: typeof this.action, values: Row | Row[]) {
    this.action = action;
    this.values = Array.isArray(values) ? values : [values];
    return this;
  }

  private where(filter: (row: Row) => boolean) {
    this.filters.push(filter);
    return this;
  }

  private run(): Result {
    const { db, table } = this;
    db.requests += 1;
    if (this.action === "insert" && db.beforeInsert) {
      const interfere = db.beforeInsert;
      db.beforeInsert = null;
      interfere();
    }
    const rows = db.tables[table];
    const matching = rows.filter((row) => this.filters.every((filter) => filter(row)));

    if (this.action === "insert" || this.action === "upsert") {
      const fresh = this.values.filter((value) =>
        this.action === "insert" ||
        !rows.some((row) => this.conflictKeys.every((key) => row[key] === value[key])));
      const created = fresh.map((value) => ({ id: db.newId(), ...(table === "recurrences" && { is_card: false }), ...value }));
      return this.commit([...rows, ...created], created);
    }
    if (this.action === "update") {
      const updated = new Map(matching.map((row) => [row, { ...row, ...this.values[0] }]));
      return this.commit(rows.map((row) => updated.get(row) ?? row), [...updated.values()]);
    }
    if (this.action === "delete") {
      db.remove(table, matching);
      return this.result(matching);
    }
    return this.result(matching);
  }

  private commit(next: Row[], changed: Row[]): Result {
    const error = this.db.violation(this.table, next);
    if (error) return { data: null, error };
    this.db.tables[this.table] = next;
    return this.result(changed);
  }

  private result(rows: Row[]): Result {
    const sorted = [...rows].sort((a, b) => {
      for (const { column, ascending } of this.sorts) {
        const left = a[column] ?? null;
        const right = b[column] ?? null;
        if (left === right) continue;
        if (left === null) return 1;
        if (right === null) return -1;
        const order = String(left) < String(right) ? -1 : 1;
        return ascending ? order : -order;
      }
      return 0;
    });
    if (this.mode === "many") {
      const [from, to] = this.window ?? [0, Infinity];
      const page = sorted.slice(from, Math.min(to + 1, from + this.db.maxRows));
      return { data: structuredClone(page), error: null };
    }
    if (sorted.length > 1 || (this.mode === "single" && sorted.length === 0)) {
      return { data: null, error: { code: "PGRST116", message: "Era esperada uma única linha" } };
    }
    return { data: structuredClone(sorted[0] ?? null), error: null };
  }
}

/** Como no SQL, comparar com nulo nunca é verdadeiro. */
function compare(row: Row, column: string, value: string | number, test: (order: number) => boolean): boolean {
  const current = row[column];
  if (current === null || current === undefined) return false;
  if (typeof value === "number") return test(Number(current) - value);
  return test(String(current) < value ? -1 : String(current) > value ? 1 : 0);
}
