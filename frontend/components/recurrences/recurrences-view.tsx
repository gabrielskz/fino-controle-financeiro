"use client";

import { FormEvent, useEffect, useState } from "react";
import { CalendarClock, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";

import { CategoryPicker } from "@/components/category-picker";
import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, inputClass, KindToggle } from "@/components/ui/field";
import { Card, EmptyState, LoadingRows, Notice, PageHeader } from "@/components/ui/surface";
import { createRecurrence, deleteRecurrence, getRecurrences, updateRecurrence } from "@/lib/api";
import { withCurrentCategory } from "@/lib/categories";
import { errorMessage } from "@/lib/errors";
import { currencyInput, currentMonth, formatCurrency, formatMonth, parseCurrency } from "@/lib/format";
import type { Category, EntryKind, Recurrence, RecurrencePayload } from "@/lib/types";

interface RecurrencesViewProps {
  categories: Category[];
  onCreateCategory: (name: string, kind: EntryKind) => Promise<Category>;
  onChanged: () => Promise<void>;
}

export function RecurrencesView({ categories, onCreateCategory, onChanged }: RecurrencesViewProps) {
  const [items, setItems] = useState<Recurrence[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Recurrence | null>(null);
  const [deleting, setDeleting] = useState<Recurrence | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try { setItems(await getRecurrences()); } catch (caught) { setError(errorMessage(caught, "Não foi possível carregar.")); } finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    void getRecurrences()
      .then((data) => { if (active) setItems(data); })
      .catch((caught) => { if (active) setError(errorMessage(caught, "Não foi possível carregar.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(payload: RecurrencePayload) {
    if (editing) await updateRecurrence(editing.id, payload, currentMonth());
    else await createRecurrence(payload);
    setFormOpen(false);
    setEditing(null);
    await load();
    await onChanged();
  }

  async function toggle(item: Recurrence) {
    setError("");
    if (!item.active && item.end_month && item.end_month < currentMonth()) {
      return setError(`"${item.description}" terminou em ${formatMonth(item.end_month)}. Edite a recorrência e mude o mês final para reativá-la.`);
    }
    try {
      await updateRecurrence(item.id, { active: !item.active }, currentMonth());
      setItems(await getRecurrences());
      await onChanged();
    } catch (caught) { setError(errorMessage(caught)); }
  }

  async function remove(item: Recurrence) {
    await deleteRecurrence(item.id, currentMonth());
    await load();
    await onChanged();
  }

  const openNew = () => { setEditing(null); setFormOpen(true); };

  return <>
    <PageHeader title="Recorrências" description="Contas e receitas que entram sozinhas em cada mês."><Button onClick={openNew} className="max-sm:w-full"><Plus size={18} /> Nova recorrência</Button></PageHeader>
    {error && <div className="mb-5"><Notice tone="error">{error}</Notice></div>}
    <Card>
      {loading ? <LoadingRows /> : items.length ? <ul className="divide-y divide-line">{items.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-x-4 py-3 pl-5 max-sm:pb-1 pr-3">
        <div className={`min-w-0 flex-1 ${item.active ? "" : "opacity-60"}`}><p className="truncate text-sm font-medium">{item.description}</p><p className="mt-0.5 truncate text-xs text-muted">{item.category} · todo dia {item.day_of_month}</p></div>
        <div className="text-right max-sm:pr-2"><p className={`text-sm font-semibold tabular-nums ${item.kind === "income" ? "text-positive" : ""}`}>{item.kind === "income" ? "+ " : ""}{formatCurrency(item.amount_cents)}</p><p className="mt-0.5 text-xs text-muted">{item.active ? "Ativa" : "Pausada"}</p></div>
        <div className="flex justify-end max-sm:w-full"><IconButton label={item.active ? "Pausar" : "Ativar"} onClick={() => void toggle(item)}>{item.active ? <Pause size={16} /> : <Play size={16} />}</IconButton><IconButton label="Editar" onClick={() => { setEditing(item); setFormOpen(true); }}><Pencil size={16} /></IconButton><IconButton label="Excluir" tone="danger" onClick={() => setDeleting(item)}><Trash2 size={16} /></IconButton></div>
      </li>)}</ul> : <EmptyState icon={<CalendarClock size={26} />} title="Nenhuma recorrência" description="Cadastre aluguel, salário, assinaturas e outros valores que se repetem todo mês." action={<Button onClick={openNew}>Nova recorrência</Button>} />}
    </Card>
    {formOpen && <RecurrenceForm item={editing} categories={categories} onCreateCategory={onCreateCategory} onClose={() => { setFormOpen(false); setEditing(null); }} onSave={save} />}
    {deleting && <ConfirmDialog title={`Excluir a recorrência "${deleting.description}"?`} description="Os lançamentos deste mês em diante serão removidos. Os meses anteriores ficam no histórico." confirmLabel="Excluir" onConfirm={() => remove(deleting)} onClose={() => setDeleting(null)} />}
  </>;
}

function RecurrenceForm({ item, categories, onCreateCategory, onClose, onSave }: { item: Recurrence | null; categories: Category[]; onCreateCategory: (name: string, kind: EntryKind) => Promise<Category>; onClose: () => void; onSave: (payload: RecurrencePayload) => Promise<void> }) {
  const [description, setDescription] = useState(item?.description ?? "");
  const [amount, setAmount] = useState(item ? currencyInput(item.amount_cents) : "");
  const [kind, setKind] = useState<EntryKind>(item?.kind ?? "expense");
  const available = withCurrentCategory(categories, kind, item);
  const [chosenCategory, setCategory] = useState(item?.category ?? "");
  const category = chosenCategory || available[0]?.name || "";
  const [day, setDay] = useState(item?.day_of_month ?? 1);
  const [startMonth, setStartMonth] = useState(item?.start_month ?? currentMonth());
  const [endMonth, setEndMonth] = useState(item?.end_month ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [active, setActive] = useState(item?.active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function changeKind(next: EntryKind) { if (next === kind) return; setKind(next); setCategory(""); }
  async function submit(event: FormEvent) { event.preventDefault(); const cents = parseCurrency(amount); if (!description.trim()) return setError("Informe uma descrição."); if (cents <= 0) return setError("Informe um valor válido."); if (!category) return setError("Escolha uma categoria."); if (endMonth && endMonth < startMonth) return setError("O mês final não pode ser anterior ao mês de início."); setSaving(true); setError(""); try { await onSave({ description: description.trim(), amount_cents: cents, kind, category, day_of_month: day, start_month: startMonth, end_month: endMonth || null, notes: notes.trim() || null, active }); } catch (caught) { setError(errorMessage(caught, "Não foi possível salvar.")); } finally { setSaving(false); } }

  return <Dialog title={item ? "Editar recorrência" : "Nova recorrência"} busy={saving} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button><Button type="submit" form="recurrence-form" disabled={saving}>{saving ? "Salvando..." : "Salvar"}</Button></>}>
    <form id="recurrence-form" onSubmit={submit} className="space-y-4">
      <KindToggle value={kind} onChange={changeKind} />
      <Field label="Descrição"><input data-autofocus={item ? undefined : ""} required maxLength={160} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={kind === "expense" ? "Ex.: Aluguel" : "Ex.: Salário"} className={inputClass} /></Field>
      <div className="grid grid-cols-2 gap-4"><Field label="Valor mensal (R$)"><input required inputMode="decimal" autoComplete="off" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} /></Field><Field label="Dia do mês"><input required type="number" min={1} max={31} value={day} onChange={(event) => setDay(Number(event.target.value))} className={inputClass} /></Field></div>
      <CategoryPicker categories={available} value={category} onChange={setCategory} onCreate={(name) => onCreateCategory(name, kind)} />
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Começa em"><input type="month" required value={startMonth} onChange={(event) => setStartMonth(event.target.value)} className={inputClass} /></Field><Field label="Termina em" hint="opcional"><input type="month" value={endMonth} onChange={(event) => setEndMonth(event.target.value)} className={inputClass} /></Field></div>
      <Field label="Observações" hint="opcional"><textarea rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} className={`${inputClass} h-auto! resize-none py-2.5`} /></Field>
      <label className="flex cursor-pointer items-center gap-3 text-sm font-medium"><input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} className="h-4 w-4 accent-(--primary)" /> Recorrência ativa</label>
      {item && <p className="text-sm text-muted">As alterações valem para os lançamentos pendentes deste mês em diante. Se você antecipar o fim, os pendentes depois dele são removidos. Lançamentos já pagos ou recebidos não mudam.</p>}
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </Dialog>;
}
