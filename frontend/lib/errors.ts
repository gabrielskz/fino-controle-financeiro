type CodedError = { message: string; code?: string };

const messagesByCode: Record<string, string> = {
  "22003": "O valor informado é alto demais.",
  "23505": "Esse registro já existe.",
  "23514": "Algum campo está fora do limite permitido. Confira o valor e o tamanho dos textos.",
  "42501": "Sua sessão não permite essa alteração. Entre novamente.",
  PGRST301: "Sua sessão expirou. Entre novamente.",
  PGRST303: "Sua sessão expirou. Entre novamente.",
};

const messagesByText: Array<[string, string]> = [
  ["failed to fetch", "Sem conexão com o servidor. Verifique sua internet e tente de novo."],
  ["load failed", "Sem conexão com o servidor. Verifique sua internet e tente de novo."],
  ["networkerror", "Sem conexão com o servidor. Verifique sua internet e tente de novo."],
  ["jwt expired", "Sua sessão expirou. Entre novamente."],
  ["invalid login credentials", "E-mail ou senha incorretos."],
  ["email rate limit exceeded", "O limite temporário de envio de e-mails foi atingido. Aguarde um pouco e tente de novo."],
  ["user already registered", "Este e-mail já possui uma conta."],
  ["already been registered", "Este e-mail já possui uma conta."],
  ["email not confirmed", "Confirme seu e-mail antes de entrar."],
  ["password should be", "A senha precisa ter pelo menos 6 caracteres."],
  ["should be different from the old password", "A nova senha precisa ser diferente da atual."],
  ["auth session missing", "Sua sessão expirou. Entre novamente."],
];

/** Traduz os erros conhecidos do Supabase; os demais mantêm a mensagem original. */
export function friendlyMessage({ message, code }: CodedError): string {
  if (code && messagesByCode[code]) return messagesByCode[code];
  const text = message.toLowerCase();
  return messagesByText.find(([fragment]) => text.includes(fragment))?.[1] ?? message;
}

export function errorMessage(caught: unknown, fallback = "Não foi possível concluir a operação."): string {
  return caught instanceof Error && caught.message ? friendlyMessage(caught) : fallback;
}
