import { describe, expect, it } from "vitest";
import { calcularPrecoCanal, precoBaseCanal } from "./precoCanal";

describe("preço por canal", () => {
  it("ML Clássico com base site aplica 7% sobre o preço do site", () => {
    expect(calcularPrecoCanal(
      { preco_varejo: 80, preco_site: 100 },
      { base: "site", percentual: 7 },
    )).toBeCloseTo(107);
  });

  it("ML Premium com base site aplica 12% sobre o preço do site", () => {
    expect(calcularPrecoCanal(
      { preco_varejo: 80, preco_site: 100 },
      { base: "site", percentual: 12 },
    )).toBeCloseTo(112);
  });

  it.each([null, 0, -1])("usa o varejo quando o preço do site é %s", (precoSite) => {
    expect(precoBaseCanal({ preco_varejo: 80, preco_site: precoSite }, "site")).toBe(80);
  });

  it("base varejo ignora o preço do site", () => {
    expect(calcularPrecoCanal(
      { preco_varejo: 80, preco_site: 100 },
      { base: "varejo", percentual: 7 },
    )).toBeCloseTo(85.6);
  });
});
