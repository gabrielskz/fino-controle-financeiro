"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { CalculatorPanel } from "@/components/calculator/calculator-panel";
import { CategoriesView } from "@/components/categories/categories-view";
import { EntryForm } from "@/components/entry-form";
import { MobileNav, Sidebar } from "@/components/layout/navigation";
import { CategoryBreakdown } from "@/components/overview/category-breakdown";
import { DeleteEntryDialog, SettleMonthDialog } from "@/components/overview/entry-dialogs";
import { EntryList, type EntryFilter } from "@/components/overview/entry-list";
import { MonthSummary } from "@/components/overview/month-summary";
import { MonthSwitcher } from "@/components/overview/month-switcher";
import { RecurrencesView } from "@/components/recurrences/recurrences-view";
import { ReportsView } from "@/components/reports/reports-view";
import { AccountSettings } from "@/components/settings/account-settings";
import { Notice, PageHeader } from "@/components/ui/surface";
import { createCategory, createEntry, createInstallmentEntries, deleteCategory, deleteEntry, getCategories, getDashboard, markMonthExpensesPaid, updateEntry, type DeleteEntryScope } from "@/lib/api";
import { neutralCategoryColor, suggestCategoryColor, withCurrentPalette } from "@/lib/category-colors";
import { errorMessage } from "@/lib/errors";
import { currentMonth } from "@/lib/format";
import type { AppView, Category, DashboardData, Entry, EntryKind, EntrySubmission } from "@/lib/types";

export function Dashboard({ user }: { user: User }) {
  const [view, setView] = useState<AppView>("overview");
  const [month, setMonth] = useState(currentMonth);
  const [data, setData] = useState<DashboardData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<EntryFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [formKind, setFormKind] = useState<EntryKind>("expense");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [saving, setSaving] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [settlingMonth, setSettlingMonth] = useState(false);
  const [settlementError, setSettlementError] = useState("");
  const [initialAmountCents, setInitialAmountCents] = useState(0);
  // Só a busca mais recente pode atualizar a tela: trocar de mês durante uma gravação não traz o mês anterior de volta.
  const latestRequest = useRef(0);
  const latestMonth = useRef(month);

  useEffect(() => {
    let active = true;
    void getCategories().then((items) => { if (active) setCategories(withCurrentPalette(items)); }).catch((caught) => { if (active) setError(errorMessage(caught)); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    void getDashboard(month).then((dashboard) => { if (isLatest()) setData(dashboard); }).catch((caught) => { if (isLatest()) { setData(null); setError(errorMessage(caught)); } }).finally(() => { if (isLatest()) setLoading(false); });
    return () => { latestRequest.current += 1; };
  }, [month]);

  async function reloadDashboard({ quiet = false } = {}) {
    const requestedMonth = latestMonth.current;
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    if (!quiet) setLoading(true);
    try { const dashboard = await getDashboard(requestedMonth); if (isLatest()) setData(dashboard); } catch (caught) { if (isLatest()) setError(errorMessage(caught)); } finally { if (isLatest()) setLoading(false); }
  }

  async function reloadCategories() {
    const items = await getCategories();
    setCategories(withCurrentPalette(items));
    return items;
  }

  function changeMonth(nextMonth: string) { if (nextMonth === month) return; latestMonth.current = nextMonth; setLoading(true); setError(""); setMonth(nextMonth); }
  function navigate(next: AppView) { setView(next); window.scrollTo(0, 0); }
  function openNew(kind: EntryKind, amountCents = 0) { setEditing(null); setFormKind(kind); setInitialAmountCents(amountCents); setFormOpen(true); }
  function openEdit(entry: Entry) { setEditing(entry); setFormKind(entry.kind); setInitialAmountCents(0); setFormOpen(true); }
  function closeForm() { setFormOpen(false); setEditing(null); setInitialAmountCents(0); }

  async function saveEntry({ payload, installment_count }: EntrySubmission) {
    setSaving(true);
    try {
      if (editing) await updateEntry(editing.id, payload);
      else if (installment_count > 1) await createInstallmentEntries(payload, installment_count);
      else await createEntry(payload);
      closeForm();
      await reloadDashboard();
    } finally { setSaving(false); }
  }

  async function payAllExpenses() {
    setSettlingMonth(true);
    setSettlementError("");
    try { await markMonthExpensesPaid(month); setSettlementOpen(false); await reloadDashboard(); } catch (caught) { setSettlementError(errorMessage(caught)); } finally { setSettlingMonth(false); }
  }

  async function removeEntry(entry: Entry, scope: DeleteEntryScope) {
    await deleteEntry(entry, scope);
    await reloadDashboard();
  }

  async function toggleStatus(entry: Entry) {
    const settled = entry.kind === "expense" ? "paid" : "received";
    try {
      await updateEntry(entry.id, { status: entry.status === settled ? "pending" : settled });
      await reloadDashboard({ quiet: true });
    } catch (caught) { setError(errorMessage(caught)); }
  }

  async function addCategory(name: string, kind: EntryKind, color = suggestCategoryColor(categories, kind)) { const created = await createCategory(name, kind, color); await reloadCategories(); return created; }
  async function removeCategory(category: Category) { await deleteCategory(category.id); await reloadCategories(); }

  const entries = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return (data?.entries ?? []).filter((entry) => {
      const matchesFilter = filter === "all" || (filter === "pending" ? entry.status === "pending" : entry.kind === filter);
      return matchesFilter && (!term || `${entry.description} ${entry.category}`.toLocaleLowerCase("pt-BR").includes(term));
    });
  }, [data?.entries, filter, search]);

  const colorOf = (kind: EntryKind, name: string) => categories.find((category) => category.kind === kind && category.name === name)?.color ?? neutralCategoryColor;
  const navigation = { user, active: view, onNavigate: navigate, onNewEntry: () => openNew("expense"), onCalculator: () => setCalculatorOpen(true) };

  return <div className="min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
    <Sidebar {...navigation} />
    <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      {error && <div className="mb-5"><Notice tone="error"><span className="flex items-center justify-between gap-3">{error}<button type="button" onClick={() => setError("")} className="shrink-0 font-semibold underline">Fechar</button></span></Notice></div>}
      {view === "overview" && <>
        <PageHeader title="Visão geral"><MonthSwitcher month={month} onChange={changeMonth} /></PageHeader>
        <MonthSummary data={data} loading={loading} onAdd={openNew} onPayAll={() => { setSettlementError(""); setSettlementOpen(true); }} />
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <EntryList entries={entries} hasEntries={Boolean(data?.entries.length)} colorOf={(entry) => colorOf(entry.kind, entry.category)} loading={loading} search={search} filter={filter} onSearch={setSearch} onFilter={setFilter} onAdd={() => openNew("expense")} onEdit={openEdit} onDelete={setDeleting} onToggle={(entry) => void toggleStatus(entry)} />
          <CategoryBreakdown title="Despesas por categoria" totals={data?.categories ?? []} loading={loading} colorOf={(name) => colorOf("expense", name)} />
        </div>
      </>}
      {view === "categories" && <CategoriesView categories={categories} onCreate={async (name, kind, color) => { await addCategory(name, kind, color); }} onDelete={removeCategory} />}
      {view === "recurrences" && <RecurrencesView categories={categories} onCreateCategory={addCategory} onChanged={reloadDashboard} />}
      {view === "reports" && <ReportsView colorOf={(name) => colorOf("expense", name)} />}
      {view === "settings" && <AccountSettings user={user} />}
    </main>
    <MobileNav {...navigation} />
    {formOpen && <EntryForm month={month} entry={editing} initialKind={formKind} initialAmountCents={initialAmountCents} categories={categories} saving={saving} onClose={closeForm} onSave={saveEntry} onDelete={(entry) => { closeForm(); setDeleting(entry); }} onCreateCategory={addCategory} />}
    <CalculatorPanel open={calculatorOpen} onClose={() => setCalculatorOpen(false)} onCreateEntry={openNew} />
    {deleting && <DeleteEntryDialog entry={deleting} onConfirm={(scope) => removeEntry(deleting, scope)} onClose={() => setDeleting(null)} />}
    {settlementOpen && <SettleMonthDialog month={month} data={data} saving={settlingMonth} error={settlementError} onClose={() => setSettlementOpen(false)} onConfirm={() => void payAllExpenses()} />}
  </div>;
}
