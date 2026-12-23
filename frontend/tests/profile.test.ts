import { beforeEach, describe, expect, it, vi } from "vitest";

import { cleanName, fetchUserName, maxNameLength, saveUserName, userName } from "@/lib/profile";

const auth = vi.hoisted(() => ({ getUser: vi.fn(), updateUser: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

beforeEach(() => {
  auth.getUser.mockReset();
  auth.updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
});

describe("cleanName", () => {
  it("remove espaços sobrando e mantém a grafia", () => {
    expect(cleanName("  Gabriel \n  Moreira ")).toBe("Gabriel Moreira");
  });

  it("limita o tamanho", () => {
    expect(cleanName("a".repeat(200))).toHaveLength(maxNameLength);
  });
});

describe("userName", () => {
  it.each([
    [{ full_name: "Ana Souza" }, "Ana Souza"],
    [{ full_name: "   " }, ""],
    [{ full_name: 42 }, ""],
    [{}, ""],
  ])("lê %j como %j", (user_metadata, name) => {
    expect(userName({ user_metadata })).toBe(name);
  });

  it("aceita a ausência de usuário", () => {
    expect(userName(null)).toBe("");
  });
});

describe("saveUserName", () => {
  it("grava o nome limpo nos dados da conta", async () => {
    await saveUserName(" Ana  Souza ");
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { full_name: "Ana Souza" } });
  });

  it("recusa nome vazio sem chamar o servidor", async () => {
    await expect(saveUserName("  ")).rejects.toThrow("Digite o seu nome.");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("repassa o erro do servidor", async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: new Error("falhou") });
    await expect(saveUserName("Ana")).rejects.toThrow("falhou");
  });
});

describe("fetchUserName", () => {
  it("diferencia conta sem nome de falha na consulta", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { user_metadata: {} } }, error: null });
    await expect(fetchUserName()).resolves.toBe("");
    auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error("sem conexão") });
    await expect(fetchUserName()).rejects.toThrow("sem conexão");
  });
});
