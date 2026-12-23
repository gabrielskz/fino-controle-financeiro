"use client";

import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, inputClass } from "@/components/ui/field";
import { Notice } from "@/components/ui/surface";
import { errorMessage } from "@/lib/errors";
import { cleanName, maxNameLength, saveUserName } from "@/lib/profile";

/** Pede o nome a quem ainda não tem. Só pode ser adiado se a gravação falhar, para um erro não travar o app. */
export function NameDialog({ onSaved, onPostpone }: { onSaved: () => void; onPostpone: () => void }) {
  const formId = useId();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await saveUserName(name);
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught, "Não foi possível salvar o seu nome."));
      setSaving(false);
    }
  }

  return <Dialog size="sm" required title="Qual é o seu nome?" description="Ele aparece na página inicial, só para você. Dá para mudar depois em Conta." busy={saving} onClose={onPostpone} footer={<>
    {error && <Button variant="secondary" onClick={onPostpone} disabled={saving}>Agora não</Button>}
    <Button type="submit" form={formId} disabled={saving || !cleanName(name)}>{saving ? "Salvando..." : "Salvar nome"}</Button>
  </>}>
    <form id={formId} onSubmit={submit} className="space-y-4">
      <Field label="Nome e sobrenome"><input data-autofocus value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" autoCapitalize="words" enterKeyHint="done" maxLength={maxNameLength} placeholder="Ex.: Ana Souza" className={inputClass} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  </Dialog>;
}
