import type { Category, EntryKind } from "@/lib/types";

/** Cores de categoria. Verde e vermelho ficam de fora: no app eles significam receita e despesa. */
export const categoryColors = [
  { value: "#3b7ddd", name: "Azul" },
  { value: "#e2801f", name: "Laranja" },
  { value: "#8b5cf6", name: "Violeta" },
  { value: "#12a0bf", name: "Ciano" },
  { value: "#c4990c", name: "Amarelo" },
  { value: "#d8569f", name: "Rosa" },
  { value: "#9a6b4f", name: "Marrom" },
  { value: "#8b958f", name: "Cinza" },
];

export const neutralCategoryColor = "#8b958f";

/** As cores claras da paleta antiga continuam gravadas no banco e são trocadas só na exibição. */
const legacyColors: Record<string, string> = {
  "#d8ff65": "#c4990c",
  "#8fd3b6": "#12a0bf",
  "#f2bd70": "#e2801f",
  "#9cb8e7": "#3b7ddd",
  "#e9a5a0": "#d8569f",
  "#c5a8de": "#8b5cf6",
  "#91c7c4": "#9a6b4f",
  "#b7bbb4": neutralCategoryColor,
};

export function withCurrentPalette(categories: Category[]): Category[] {
  return categories.map((category) => ({ ...category, color: legacyColors[category.color.toLowerCase()] ?? category.color }));
}

/** Sugere a cor menos usada entre as categorias do mesmo tipo. */
export function suggestCategoryColor(categories: Category[], kind: EntryKind): string {
  const uses = (color: string) => categories.filter((category) => category.kind === kind && category.color === color).length;
  return categoryColors.reduce((best, { value }) => (uses(value) < uses(best) ? value : best), categoryColors[0].value);
}
