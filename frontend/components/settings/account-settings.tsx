"use client";

import { useState } from "react";
import type { User } from "@supabase/supabase-js";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, inputClass, PasswordInput } from "@/components/ui/field";
import { Notice, PageHeader } from "@/components/ui/surface";
import { deleteOwnAccount } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { cleanName, maxNameLength, saveUserName } from "@/lib/profile";
import { createClient } from "@/lib/supabase/client";

export function AccountSettings({ user, name }: { user: User; name: string }) {
  const [newName, setNewName] = useState(name);
  const [email, setEmail] = useState(user.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [saving, setSaving] = useState<"name" | "email" | "password" | null>(null);

  async function updateName(event: React.FormEvent) {
    event.preventDefault();
    setSaving("name");
    setMessage("");
    setError("");
    try {
      await saveUserName(newName);
      setNewName(cleanName(newName));
      setMessage("Nome atualizado.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(null);
    }
  }

  async function updateEmail(event: React.FormEvent) {
    event.preventDefault();
    setSaving("email");
    setMessage("");
    setError("");
    try {
      const { error: updateError } = await createClient().auth.updateUser({ email: email.trim() });
      if (updateError) throw updateError;
      setMessage("E-mail atualizado. Se a confirmação estiver ativa no Supabase, confirme o novo endereço.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(null);
    }
  }

  async function updatePassword(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (password.length < 6) return setError("A nova senha precisa ter pelo menos 6 caracteres.");
    if (password !== confirmPassword) return setError("As senhas não coincidem.");
    setSaving("password");
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password });
      if (updateError) throw updateError;
      setPassword("");
      setConfirmPassword("");
      setMessage("Senha alterada com sucesso.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(null);
    }
  }

  async function removeAccount() {
    await deleteOwnAccount();
    await createClient().auth.signOut();
    window.location.assign("/");
  }

  return <>
    <PageHeader title="Conta" />
    {(message || error) && <div className="mb-5"><Notice tone={error ? "error" : "success"}>{error || message}</Notice></div>}
    <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
      <Section title="Nome" description="Aparece na saudação da página inicial.">
        <form onSubmit={updateName} className="space-y-4">
          <Field label="Nome e sobrenome"><input autoComplete="name" autoCapitalize="words" maxLength={maxNameLength} value={newName} onChange={(event) => setNewName(event.target.value)} required className={inputClass} /></Field>
          <Button type="submit" disabled={saving !== null || !cleanName(newName) || cleanName(newName) === name}>{saving === "name" ? "Salvando..." : "Atualizar nome"}</Button>
        </form>
      </Section>
      <Section title="E-mail" description="Também é usado para entrar no aplicativo.">
        <form onSubmit={updateEmail} className="space-y-4">
          <Field label="Endereço de e-mail"><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required className={inputClass} /></Field>
          <Button type="submit" disabled={saving !== null || email.trim() === user.email}>{saving === "email" ? "Salvando..." : "Atualizar e-mail"}</Button>
        </form>
      </Section>
      <Section title="Senha" description="Use no mínimo 6 caracteres.">
        <form onSubmit={updatePassword} className="space-y-4">
          <Field label="Nova senha"><PasswordInput value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} autoComplete="new-password" /></Field>
          <Field label="Confirmar nova senha"><PasswordInput value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={6} autoComplete="new-password" /></Field>
          <Button type="submit" disabled={saving !== null}>{saving === "password" ? "Salvando..." : "Atualizar senha"}</Button>
        </form>
      </Section>
      <Section title="Excluir conta" description="Apaga para sempre seus lançamentos, categorias, recorrências e seu acesso.">
        <div className="space-y-4">
          <Field label="Digite EXCLUIR para continuar"><input value={deleteConfirmation} autoComplete="off" onChange={(event) => setDeleteConfirmation(event.target.value)} className={inputClass} /></Field>
          <Button variant="danger" onClick={() => setConfirmingDelete(true)} disabled={deleteConfirmation !== "EXCLUIR" || saving !== null}>Excluir minha conta</Button>
        </div>
      </Section>
    </div>
    {confirmingDelete && <ConfirmDialog title="Excluir sua conta e todos os dados?" description="Esta ação não pode ser desfeita." confirmLabel="Excluir conta" onConfirm={removeAccount} onClose={() => setConfirmingDelete(false)} />}
  </>;
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <section className="grid gap-x-10 gap-y-4 p-5 sm:p-6 md:grid-cols-[1fr_1.3fr]"><div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-muted">{description}</p></div>{children}</section>;
}
