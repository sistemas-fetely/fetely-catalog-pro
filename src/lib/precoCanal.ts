export type BasePrecoCanal = "varejo" | "site";

export interface ProdutoPrecoCanal {
  preco_varejo: number | null;
  preco_site?: number | null;
}

export interface ParametroPrecoCanal {
  base: BasePrecoCanal;
  percentual: number;
}

const numeroValido = (valor: number | null | undefined) => {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
};

export function precoBaseCanal(produto: ProdutoPrecoCanal, base: BasePrecoCanal) {
  const precoSite = numeroValido(produto.preco_site);
  if (base === "site" && precoSite > 0) return precoSite;
  return numeroValido(produto.preco_varejo);
}

export function calcularPrecoCanal(produto: ProdutoPrecoCanal, canal: ParametroPrecoCanal) {
  return precoBaseCanal(produto, canal.base) * (1 + Number(canal.percentual) / 100);
}
