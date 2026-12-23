"use client";

import { FormEvent, useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";

import { Button, IconButton } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, inputClass, KindToggle } from "@/components/ui/field";
import { Card, Notice, PageHeader } from "@/components/ui/surface";
import { errorMessage } from "@/lib/errors";
import type { Category, EntryKind } from "@/lib/types";

const colors = [
  { value: "#d8ff65", name: "Limão" },
  { value: "#8fd3b6", name: "Verde" },
  { value: "#f2bd70", name: "Laranja" },
  { value: "#9cb8e7", name: "Azul" },
  { value: "#e9a5a0", name: "Rosa" },
  { value: "#c5a8de", name: "Lilás" },
  { value: "#91c7c4", name: "Turquesa" },
  { value: "#b7bbb4", name: "Cinza" },
];

interface CategoriesViewProps {
  categories: Category[];
  onCreate: (name: string, kind: EntryKind, color: string) => Promise<void>;
  onDelete: (category: Category) => Promise<void>;
}

export function CategoriesView({ categories, onCreate, onDelete }: CategoriesViewProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);

  return <>
    <PageHeader title="Categorias"><Button onClick={() => setFormOpen(true)} className="max-sm:w-full"><Plus size={18} /> Nova categoria</Button></PageHeader>
    <div className="grid items-start gap-6 md:grid-cols-2">
      <CategoryGroup title="Despesas" kind="expense" categories={categories} onDelete={setDeleting} />
      <CategoryGroup title="Receitas" kind="income" categories={categories} onDelete={setDeleting} />
    </div>
    {formOpen && <CategoryForm onClose={() => setFormOpen(false)} onCreate={onCreate} />}
    {deleting && <ConfirmDialog title={`Excluir a categoria "${deleting.name}"?`} description="Os lançamentos que já usam esta categoria não serão apagados." confirmLabel="Excluir" onConfirm={() => onDelete(deleting)} onClose={() => setDeleting(null)} />}
  </>;
}

function CategoryGroup({ title, kind, categories, onDelete }: { title: string; kind: EntryKind; categories: Category[]; onDelete: (category: Category) => void }) {
  const filtered = categories.filter((category) => category.kind === kind);
  return <Card title={title} action={<span className="text-sm tabular-nums text-muted">{filtered.length}</span>}>
    {filtered.length ? <ul className="mt-3 divide-y divide-line border-t border-line">{filtered.map((category) => <li key={category.id} className="flex items-center gap-3 py-1.5 pl-5 pr-3"><i className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} /><span className="min-w-0 flex-1 truncate text-sm font-medium">{category.name}</span><IconButton label={`Excluir ${category.name}`} tone="danger" onClick={() => onDelete(category)}><Trash2 size={16} /></IconButton></li>)}</ul> : <p className="px-5 pb-6 pt-3 text-sm text-muted">Nenhuma categoria deste tipo.</p>}
  </Card>;
}

function CategoryForm({ onClose, onCreate }: { onClose: () => void; onCreate: CategoriesViewProps["onCreate"] }) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<EntryKind>("expense");
  const [color, setColor] = useState(colors[0].value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError("");
    try {
      await onCreate(name, kind, color);
      onClose();
    } catch (caught) {
      setError(errorMessage(caught, "Não foi possível criar a categoria."));
      setSaving(false);
    }
  }

  return <Dialog size="sm" title="Nova categoria" busy={saving} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button><Button type="submit" form="category-form" disabled={saving}>{saving ? "Criando..." : "Criar"}</Button></>}>
    <form id="category-form" onSubmit={submit} className="space-y-4">
      <KindToggle value={kind} onChange={setKind} />
      <Field label="Nome"><input data-autofocus="" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Viagens" className={inputClass} /></Field>
      <div><span className="mb-1.5 block text-sm font-medium">Cor</span><div role="group" aria-label="Cor" className="flex flex-wrap gap-2">{colors.map((item) => <button type="button" key={item.value} onClick={() => setColor(item.value)} aria-label={item.name} aria-pressed={color === item.value} title={item.name} className="flex h-9 w-9 items-center justify-center rounded-full text-[#14201a]" style={{ backgroundColor: item.value }}>{color === item.value && <Check size={18} strokeWidth={3} />}</button>)}</div></div>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </Dialog>;
}
