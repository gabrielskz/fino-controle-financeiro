import type { User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/client";

export const maxNameLength = 60;

export function cleanName(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxNameLength).trim();
}

/** O nome fica nos dados da conta no Supabase Auth, então acompanha a pessoa em qualquer aparelho. */
export function userName(user: Pick<User, "user_metadata"> | null): string {
  const name: unknown = user?.user_metadata?.full_name;
  return typeof name === "string" ? cleanName(name) : "";
}

/** Busca o nome no servidor: a sessão guardada no aparelho pode ser anterior ao cadastro do nome em outro. */
export async function fetchUserName(): Promise<string> {
  const { data, error } = await createClient().auth.getUser();
  if (error) throw error;
  return userName(data.user);
}

export async function saveUserName(value: string): Promise<void> {
  const name = cleanName(value);
  if (!name) throw new Error("Digite o seu nome.");
  const { error } = await createClient().auth.updateUser({ data: { full_name: name } });
  if (error) throw error;
}
