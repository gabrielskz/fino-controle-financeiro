"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Field, PasswordInput } from "@/components/ui/field";
import { Logo, Notice } from "@/components/ui/surface";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/client";

export function UpdatePassword() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => { setReady(Boolean(data.session)); setExpired(!data.session); }).catch(() => setExpired(true));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) return setError("As senhas não são iguais.");
    setLoading(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) return setError(errorMessage(updateError));
    await supabase.auth.signOut();
    setSuccess(true);
  }

  return <main className="flex min-h-dvh items-center justify-center p-5">
    <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <Logo />
      {success ? <><h1 className="mt-8 text-2xl font-semibold tracking-tight">Senha alterada</h1><p className="mt-2 text-sm text-muted">Agora você já pode entrar com a nova senha.</p><Link href="/" className="mt-6 flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover">Ir para o login</Link></> : <>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Crie uma nova senha</h1>
        <p className="mb-6 mt-2 text-sm text-muted">Escolha uma senha com pelo menos 6 caracteres.</p>
        {!ready ? <Notice tone="info">{expired ? <>Este link é inválido ou expirou. <Link href="/" className="font-semibold underline">Volte ao login</Link> e peça um novo em &quot;Esqueci minha senha&quot;.</> : "Validando o link de recuperação..."}</Notice> : <form onSubmit={submit} className="space-y-4">
          <Field label="Nova senha"><PasswordInput required minLength={6} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
          <Field label="Confirmar nova senha"><PasswordInput required minLength={6} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></Field>
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" disabled={loading} className="w-full sm:h-11">{loading ? "Salvando..." : "Trocar senha"}</Button>
        </form>}
      </>}
    </div>
  </main>;
}
