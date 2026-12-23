"use client";

import { FormEvent, useState } from "react";
import { ArrowLeft } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Field, inputClass, PasswordInput, Segmented } from "@/components/ui/field";
import { Logo, Notice } from "@/components/ui/surface";
import { createClient, setAuthPersistence } from "@/lib/supabase/client";

type AuthMode = "login" | "signup" | "forgot";

function friendlyError(message: string): string {
  if (message.includes("Invalid login credentials")) return "E-mail ou senha incorretos.";
  if (message.toLowerCase().includes("email rate limit exceeded")) {
    return "O limite temporário de e-mails do Supabase foi atingido. Desative a confirmação de e-mail no Supabase ou aguarde o limite ser liberado.";
  }
  if (message.includes("User already registered")) return "Este e-mail já possui uma conta.";
  if (message.includes("Password should be")) return "A senha precisa ter pelo menos 6 caracteres.";
  return message;
}

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [remember, setRemember] = useState(true);

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError("");
    setMessage("");
    setPassword("");
    setConfirmation("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    const supabase = createClient();

    try {
      if (mode === "forgot") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/update-password`,
        });
        if (resetError) throw resetError;
        setMessage("Enviamos um link para seu e-mail. Abra-o para criar uma nova senha.");
        return;
      }

      if (mode === "signup") {
        if (password !== confirmation) throw new Error("As senhas não são iguais.");
        const { data, error: signupError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signupError) throw signupError;
        if (!data.session) {
          setMessage("Cadastro criado, mas a confirmação de e-mail ainda está habilitada no Supabase.");
        }
        return;
      }

      setAuthPersistence(remember);
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (loginError) throw loginError;
    } catch (caught) {
      setError(friendlyError(caught instanceof Error ? caught.message : "Não foi possível continuar."));
    } finally {
      setLoading(false);
    }
  }

  return <main className="grid min-h-dvh lg:grid-cols-2">
    <section className="hidden flex-col justify-between bg-hero p-12 text-white lg:flex">
      <Logo inverted />
      <div className="max-w-lg"><h1 className="text-balance text-5xl font-semibold leading-[1.1] tracking-tight">Seu dinheiro organizado, onde você estiver.</h1><p className="mt-5 text-lg leading-relaxed text-white/70">Lançamentos, recorrências e relatórios protegidos na sua conta.</p></div>
      <p className="text-sm text-white/60">Seus dados ficam protegidos pelo Supabase.</p>
    </section>

    <section className="flex flex-col bg-surface px-5 py-5 sm:px-10">
      <ThemeToggle className="flex h-10 items-center gap-2 self-end rounded-xl px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-ink" />
      <div className="mx-auto my-auto w-full max-w-sm py-8">
        <div className="mb-10 lg:hidden"><Logo /></div>
        {mode === "forgot" && <button type="button" onClick={() => changeMode("login")} className="mb-6 flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"><ArrowLeft size={16} /> Voltar para o login</button>}
        <h2 className="text-2xl font-semibold tracking-tight">{mode === "login" ? "Bem-vindo de volta" : mode === "signup" ? "Crie sua conta" : "Recuperar senha"}</h2>
        {mode === "forgot" ? <p className="mt-2 text-sm leading-relaxed text-muted">Informe o e-mail usado no cadastro para receber o link de troca.</p>
          : <Segmented<AuthMode> label="Acesso" value={mode} onChange={changeMode} className="mt-6" options={[{ value: "login", label: "Entrar" }, { value: "signup", label: "Criar conta" }]} />}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <Field label="E-mail"><input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@exemplo.com" className={inputClass} /></Field>
          {mode !== "forgot" && <Field label="Senha"><PasswordInput required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" /></Field>}
          {mode === "signup" && <Field label="Confirmar senha"><PasswordInput required minLength={6} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></Field>}
          {mode === "login" && <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><label className="flex cursor-pointer items-center gap-2.5"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="h-4 w-4 accent-(--primary)" /> Manter conectado</label><button type="button" onClick={() => changeMode("forgot")} className="font-medium text-muted hover:text-ink hover:underline">Esqueci minha senha</button></div>}
          {error && <Notice tone="error">{error}</Notice>}
          {message && <Notice tone="success">{message}</Notice>}
          <Button type="submit" disabled={loading} className="w-full sm:h-11">{loading ? "Aguarde..." : mode === "login" ? "Entrar" : mode === "signup" ? "Criar conta" : "Enviar link"}</Button>
        </form>
      </div>
    </section>
  </main>;
}
