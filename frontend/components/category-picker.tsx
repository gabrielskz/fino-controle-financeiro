"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { errorMessage, Notice } from "@/components/ui/surface";
import type { Category } from "@/lib/types";

/** Escolhe uma categoria ou cria outra sem sair do formulário. */
export function CategoryPicker({ categories, value, onChange, onCreate }: { categories: Category[]; value: string; onChange: (name: string) => void; onCreate: (name: string) => Promise<Category> }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Mantém visível a categoria de um lançamento antigo mesmo depois de ela ser excluída.
  const missing = value && !categories.some((item) => item.name === value);

  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      onChange((await onCreate(name)).name);
      setName("");
      setCreating(false);
    } catch (caught) { setError(errorMessage(caught)); } finally { setBusy(false); }
  }

  return <div>
    <div className="mb-1.5 flex items-center justify-between text-sm"><label htmlFor="category-picker" className="font-medium">Categoria</label><button type="button" onClick={() => { setCreating((open) => !open); setError(""); }} aria-expanded={creating} className="-my-2 flex items-center gap-1 rounded-lg px-1.5 py-2 font-medium text-muted hover:text-ink">{creating ? "Cancelar" : <><Plus size={14} /> Nova</>}</button></div>
    {creating ? <div className="flex gap-2"><input autoFocus aria-label="Nome da nova categoria" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void create(); } }} placeholder="Nome da nova categoria" className={inputClass} /><Button variant="secondary" onClick={() => void create()} disabled={busy || !name.trim()} className="sm:h-11">{busy ? "Criando..." : "Criar"}</Button></div>
      : <select id="category-picker" value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>{missing && <option>{value}</option>}{categories.map((item) => <option key={item.id}>{item.name}</option>)}</select>}
    {error && <div className="mt-2"><Notice tone="error">{error}</Notice></div>}
  </div>;
}
