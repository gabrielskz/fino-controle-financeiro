"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { CalculatorPanel } from "@/components/calculator/calculator-panel";
import { CardsView } from "@/components/cards/cards-view";
import { InvoiceDialog } from "@/components/cards/invoice-dialog";
import { PurchaseForm, type PurchaseDraft } from "@/components/cards/purchase-form";
import { WaitingInvoices } from "@/components/cards/waiting-invoices";
import { CategoriesView } from "@/components/categories/categories-view";
import { EntryForm } from "@/components/entry-form";
import { MobileNav, Sidebar } from "@/components/layout/navigation";
import { NameDialog } from "@/components/name-dialog";
import { CategoryBreakdown } from "@/components/overview/category-breakdown";
import { DeleteEntryDialog, SettleMonthDialog } from "@/components/overview/entry-dialogs";
import { EntryList, type EntryFilter } from "@/components/overview/entry-list";
import { HomeHero } from "@/components/overview/home-hero";
import { MonthSummary } from "@/components/overview/month-summary";
import { RecurrencesView } from "@/components/recurrences/recurrences-view";
import { ReportsView } from "@/components/reports/reports-view";
import { AccountSettings } from "@/components/settings/account-settings";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/surface";
import { createCategory, createEntry, createInstallmentEntries, deleteCardPurchase, deleteCategory, deleteEntry, getCategories, getDashboard, markMonthExpensesPaid, updateEntry, type DeleteEntryScope } from "@/lib/api";
import { neutralCategoryColor, suggestCategoryColor, withCurrentPalette } from "@/lib/category-colors";
import { errorMessage } from "@/lib/errors";
import { currentMonth, formatMonth } from "@/lib/format";
import { fetchUserName, userName } from "@/lib/profile";
import type { AppView, CardPurchase, Category, DashboardData, Entry, EntryKind, EntryPayload, EntryStatus, EntrySubmission } from "@/lib/types";

export function Dashboard({ user }: { user: User }) {
  const sessionName = userName(user);
  const [fetchedName, setFetchedName] = useState("");
  const [nameRequest, setNameRequest] = useState<"none" | "open" | "postponed">("none");
  const name = sessionName || fetchedName;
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
  const [invoice, setInvoice] = useState<{ entry: Entry; status: EntryStatus } | null>(null);
  const [purchase, setPurchase] = useState<PurchaseDraft | null>(null);
  const [deletingPurchase, setDeletingPurchase] = useState<CardPurchase | null>(null);
  const [saving, setSaving] = useState(false);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [savedMonth, setSavedMonth] = useState("");
  const [settlementOpen, setSettlementOpen] = useState(false);
  const [settlingMonth, setSettlingMonth] = useState(false);
  const [settlementError, setSettlementError] = useState("");
  const [initialAmountCents, setInitialAmountCents] = useState(0);
  // Só a busca mais recente pode atualizar a tela: trocar de mês durante uma gravação não traz o mês anterior de volta.
  const latestRequest = useRef(0);
  const latestMonth = useRef(month);
  const entriesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sessionName) return;
    let active = true;
    // Sem resposta do servidor não dá para saber se falta o nome, então o pedido fica para a próxima abertura.
    void fetchUserName().then((found) => { if (!active) return; if (found) setFetchedName(found); else setNameRequest("open"); }).catch(() => undefined);
    return () => { active = false; };
  }, [sessionName]);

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

  function changeMonth(nextMonth: string) { if (nextMonth === month) return; latestMonth.current = nextMonth; setLoading(true); setError(""); setSavedMonth(""); setMonth(nextMonth); }
  function navigate(next: AppView) { setSavedMonth(""); setView(next); window.scrollTo(0, 0); }
  function showPending() {
    setSearch("");
    setFilter("pending");
    entriesRef.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function openNew(kind: EntryKind, amountCents = 0) { setEditing(null); setFormKind(kind); setInitialAmountCents(amountCents); setFormOpen(true); }
  function openInvoice(entry: Entry, status = entry.status) { setInvoice({ entry, status }); }
  function openEdit(entry: Entry) { if (entry.invoice) return openInvoice(entry); setEditing(entry); setFormKind(entry.kind); setInitialAmountCents(0); setFormOpen(true); }
  function closeForm() { setFormOpen(false); setEditing(null); setInitialAmountCents(0); }

  async function saveEntry({ payload, installment_count }: EntrySubmission) {
    setSaving(true);
    setSavedMonth("");
    try {
      if (editing) await updateEntry(editing.id, payload);
      else if (installment_count > 1) await createInstallmentEntries(payload, installment_count);
      else await createEntry(payload);
      closeForm();
      // Avisa só quando o lançamento foi para um mês que não está na tela.
      if (![month, editing?.reference_month].includes(payload.reference_month)) setSavedMonth(payload.reference_month);
      await reloadDashboard();
    } finally { setSaving(false); }
  }

  async function saveInvoice(entry: Entry, payload: Partial<EntryPayload>) {
    setSaving(true);
    try {
      await updateEntry(entry.id, payload);
      setInvoice(null);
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
    if (entry.invoice?.waiting) return openInvoice(entry, "paid");
    const settled = entry.kind === "expense" ? "paid" : "received";
    try {
      await updateEntry(entry.id, { status: entry.status === settled ? "pending" : settled });
      await reloadDashboard({ quiet: true });
    } catch (caught) { setError(errorMessage(caught)); }
  }

  async function addCategory(name: string, kind: EntryKind, color = suggestCategoryColor(categories, kind)) { const created = await createCategory(name, kind, color); await reloadCategories(); return created; }
  async function removeCategory(category: Category) { await deleteCategory(category.id); await reloadCategories(); }

  const { entries, previous } = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    const matches = (entry: Entry) => {
      const matchesFilter = filter === "all" || (filter === "pending" ? entry.status === "pending" : entry.kind === filter);
      return matchesFilter && (!term || `${entry.description} ${entry.category}`.toLocaleLowerCase("pt-BR").includes(term));
    };
    return { entries: (data?.entries ?? []).filter(matches), previous: (data?.previous_pending ?? []).filter(matches) };
  }, [data?.entries, data?.previous_pending, filter, search]);

  const cards = data?.cards ?? [];
  const colorOf = (kind: EntryKind, name: string) => categories.find((category) => category.kind === kind && category.name === name)?.color ?? neutralCategoryColor;
  const navigation = { user, name, active: view, onNavigate: navigate, onNewEntry: () => openNew("expense"), onCalculator: () => setCalculatorOpen(true) };

  const errorNotice = error && <div className="mb-5"><Notice tone="error"><span className="flex items-center justify-between gap-3">{error}<button type="button" onClick={() => setError("")} className="shrink-0 font-semibold underline">Fechar</button></span></Notice></div>;

  return <div className="min-h-dvh lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
    <Sidebar {...navigation} />
    <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
      {view !== "overview" && errorNotice}
      {view === "overview" && <>
        <HomeHero name={name} month={month} data={data} loading={loading} onMonthChange={changeMonth} onAddName={nameRequest === "postponed" ? () => setNameRequest("open") : undefined} onPayAll={() => { setSettlementError(""); setSettlementOpen(true); }} />
        {errorNotice && <div className="mt-4">{errorNotice}</div>}
        {savedMonth && <div className="mt-4"><Notice tone="success"><span className="flex items-center justify-between gap-3">Lançamento salvo em {formatMonth(savedMonth).toLocaleLowerCase("pt-BR")}.<button type="button" onClick={() => changeMonth(savedMonth)} className="shrink-0 font-semibold underline">Ver mês</button></span></Notice></div>}
        <MonthSummary data={data} loading={loading} onAdd={openNew} onShowPending={showPending} />
        {!loading && month <= currentMonth() && <WaitingInvoices entries={[...(data?.previous_pending ?? []), ...(data?.entries ?? [])].filter((entry) => entry.invoice?.waiting)} onOpen={openInvoice} />}
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div ref={entriesRef} className="min-w-0 scroll-mt-4"><EntryList entries={entries} previous={previous} hasEntries={Boolean(data?.entries.length || data?.previous_pending.length)} colorOf={(entry) => colorOf(entry.kind, entry.category)} loading={loading} search={search} filter={filter} onSearch={setSearch} onFilter={setFilter} onAdd={() => openNew("expense")} onEdit={openEdit} onDelete={setDeleting} onToggle={(entry) => void toggleStatus(entry)} /></div>
          <CategoryBreakdown title="Despesas por categoria" totals={data?.categories ?? []} loading={loading} colorOf={(name) => colorOf("expense", name)} />
        </div>
      </>}
      {view === "categories" && <CategoriesView categories={categories} onCreate={async (name, kind, color) => { await addCategory(name, kind, color); }} onDelete={removeCategory} />}
      {view === "recurrences" && <RecurrencesView categories={categories} onCreateCategory={addCategory} onChanged={reloadDashboard} />}
      {view === "cards" && <CardsView cards={cards} loading={loading} categories={categories} onCreateCategory={addCategory} onChanged={() => reloadDashboard({ quiet: true })} onPurchase={setPurchase} />}
      {view === "reports" && <ReportsView colorOf={(name) => colorOf("expense", name)} />}
      {view === "settings" && <AccountSettings user={user} name={name} />}
    </main>
    <MobileNav {...navigation} />
    {formOpen && <EntryForm month={month} entry={editing} initialKind={formKind} initialAmountCents={initialAmountCents} categories={categories} saving={saving} onClose={closeForm} onSave={saveEntry} onDelete={(entry) => { closeForm(); setDeleting(entry); }} onCreateCategory={addCategory} onCardPurchase={cards.length ? (draft) => { closeForm(); setPurchase(draft); } : undefined} />}
    {invoice && <InvoiceDialog entry={invoice.entry} initialStatus={invoice.status} saving={saving} onClose={() => setInvoice(null)} onSave={(payload) => saveInvoice(invoice.entry, payload)} onDelete={() => { setInvoice(null); setDeleting(invoice.entry); }} onAddPurchase={() => { setInvoice(null); setPurchase({ card_id: invoice.entry.recurrence_id ?? undefined, first_month: invoice.entry.reference_month }); }} />}
    {purchase && <PurchaseForm cards={cards} draft={purchase} onClose={() => setPurchase(null)} onSaved={() => reloadDashboard({ quiet: true })} onDelete={(item) => { setPurchase(null); setDeletingPurchase(item); }} />}
    {deletingPurchase && <ConfirmDialog title={`Excluir a compra "${deletingPurchase.description}"?`} description="As parcelas saem das faturas que ainda estão sem total. Os totais que você já digitou não mudam." confirmLabel="Excluir" onConfirm={async () => { await deleteCardPurchase(deletingPurchase.id); await reloadDashboard({ quiet: true }); }} onClose={() => setDeletingPurchase(null)} />}
    <CalculatorPanel open={calculatorOpen} onClose={() => setCalculatorOpen(false)} onCreateEntry={openNew} />
    {deleting && <DeleteEntryDialog entry={deleting} onConfirm={(scope) => removeEntry(deleting, scope)} onClose={() => setDeleting(null)} />}
    {nameRequest === "open" && <NameDialog onSaved={() => setNameRequest("none")} onPostpone={() => setNameRequest("postponed")} />}
    {settlementOpen && <SettleMonthDialog month={month} data={data} saving={settlingMonth} error={settlementError} onClose={() => setSettlementOpen(false)} onConfirm={() => void payAllExpenses()} />}
  </div>;
}
