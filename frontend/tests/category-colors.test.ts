import { describe, expect, it } from "vitest";

import { categoryColors, suggestCategoryColor, withCurrentPalette } from "@/lib/category-colors";
import type { Category } from "@/lib/types";

const category = (color: string, kind: Category["kind"] = "expense") => ({ id: color, name: color, kind, color }) as Category;

describe("cores de categoria", () => {
  it("troca as cores antigas e mantém as demais", () => {
    expect(withCurrentPalette([category("#D8FF65"), category("#123456")]).map((item) => item.color)).toEqual(["#c4990c", "#123456"]);
  });

  it("sugere uma cor ainda não usada no mesmo tipo", () => {
    expect(suggestCategoryColor([category("#3b7ddd"), category("#e2801f", "income")], "expense")).toBe("#e2801f");
    expect(suggestCategoryColor([...categoryColors, { value: "#3b7ddd" }].map(({ value }) => category(value)), "expense")).toBe("#e2801f");
  });
});
