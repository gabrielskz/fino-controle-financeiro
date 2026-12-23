"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { AuthScreen } from "@/components/auth/auth-screen";
import { Dashboard } from "@/components/dashboard";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export function AppClient() {
  const configured = isSupabaseConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    }).catch(() => setUser(null)).finally(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // O link de recuperação pode abrir a página inicial se o endereço de retorno não estiver liberado no Supabase.
      if (event === "PASSWORD_RECOVERY") { window.location.replace("/auth/update-password"); return; }
      setUser(session?.user ?? null);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, [configured]);

  if (!configured) {
    return <main className="flex min-h-dvh items-center justify-center p-5"><div className="max-w-lg rounded-2xl border border-line bg-surface p-8"><h1 className="text-xl font-semibold tracking-tight">Conecte o Supabase</h1><p className="mt-3 leading-relaxed text-muted">Crie o arquivo <code>.env.local</code> dentro de <code>frontend</code> usando o modelo <code>.env.local.example</code>. O README explica onde encontrar as duas chaves.</p></div></main>;
  }
  if (loading) return <main className="flex min-h-dvh items-center justify-center"><div role="status" aria-label="Carregando" className="h-8 w-8 animate-spin rounded-full border-3 border-line-strong border-t-ink" /></main>;
  if (!user) return <AuthScreen />;
  return <Dashboard key={user.id} user={user} />;
}

