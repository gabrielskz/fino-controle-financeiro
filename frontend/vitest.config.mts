import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Fuso fixo para que os cálculos de mês deem o mesmo resultado em qualquer máquina.
process.env.TZ = "America/Sao_Paulo";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
