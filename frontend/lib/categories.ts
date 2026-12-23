import type { Category, EntryKind } from "@/lib/types";

/**
 * Categorias disponíveis para o tipo escolhido. A categoria já gravada no item continua na lista mesmo
 * depois de excluída; sem isso o campo mostraria outra categoria, diferente da que seria salva.
 */
export function withCurrentCategory(
  categories: Category[],
  kind: EntryKind,
  current: { kind: EntryKind; category: string } | null,
): Array<Pick<Category, "id" | "name">> {
  const available = categories.filter((item) => item.kind === kind);
  if (!current || current.kind !== kind || available.some((item) => item.name === current.category)) return available;
  return [{ id: "current", name: current.category }, ...available];
}
