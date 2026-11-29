// @ts-ignore — bun:test is supplied by the existing test runner.
import { expect, test } from "bun:test";
import { conteudoPedidoB2cPdf, mensagemEmailB2c, type DadosPedidoB2c } from "./pedidoB2cPdf";
import { podeCancelarB2c } from "./balcaoPedido";

const base: DadosPedidoB2c = {
  numero: "VD-1234", data: "2026-11-29T12:00:00", vendedor: "Rafaela",
  cliente: { nome: "Ana Souza", cpf: "123.456.789-00", telefone: "11999990000", email: "ana@ex.com" },
  itens: [{ codigo: "01887", descricao: "Prato 15cm", quantidade: 3, unitario: 10 }],
  subtotal: 30, desconto: 3, frete: 12.5, modalidade: "Correios SEDEX 10", dataPrevista: "2026-12-02",
  total: 39.5, pagamento: "PIX Safra", pago: false, link: "https://pag.example/x",
};
const agora = new Date(2026, 10, 29, 9);

test("PDF traz número, cliente, itens, totais e nome do arquivo", () => {
  const c = conteudoPedidoB2cPdf(base, agora);
  expect(c.filename).toBe("Pedido-VD-1234.pdf");
  expect(c.vendedor).toBe("Rafaela");
  expect(c.cliente).toEqual(["Ana Souza", "CPF 123.456.789-00", "Tel. 11999990000", "ana@ex.com"]);
  expect(c.itens[0]).toEqual(["01887", "Prato 15cm", "3", expect.stringContaining("10,00"), expect.stringContaining("30,00")]);
  expect(c.totais.map(t => t[0])).toEqual(["Subtotal", "Desconto", "Frete (Correios SEDEX 10)", "Total"]);
  expect(c.pagamento).toBe("PIX Safra");
});
test("PDF mostra a data prevista com o mesmo texto da tela", () => {
  expect(conteudoPedidoB2cPdf(base, agora).entregaPrevista).toBe("Entrega prevista: qua, 02/12");
  expect(conteudoPedidoB2cPdf({ ...base, dataPrevista: null }, agora).entregaPrevista).toBeNull();
});
test("link de pagamento só quando aguardando pagamento", () => {
  expect(conteudoPedidoB2cPdf(base).link).toBe("https://pag.example/x");
  expect(conteudoPedidoB2cPdf(base).situacao).toBe("Aguardando pagamento");
  expect(conteudoPedidoB2cPdf({ ...base, pago: true }).link).toBeNull();
  expect(conteudoPedidoB2cPdf({ ...base, pago: true }).situacao).toBe("Pago");
  expect(conteudoPedidoB2cPdf({ ...base, cancelado: true }).link).toBeNull();
  expect(conteudoPedidoB2cPdf({ ...base, bonificado: true }).link).toBeNull();
  expect(mensagemEmailB2c(base)).toContain("https://pag.example/x");
  expect(mensagemEmailB2c({ ...base, pago: true })).not.toContain("https://pag.example/x");
});
test("Cancelar só aparece com permissoes.cancelar em pedido aberto", () => {
  const d = (cancelar: boolean | undefined, pago: string | null = null, cancelado: string | null = null) => ({ pedido: { pagamento_confirmado_em: pago, cancelado_em: cancelado }, permissoes: { cancelar } });
  expect(podeCancelarB2c(d(true))).toBe(true);
  expect(podeCancelarB2c(d(false))).toBe(false);
  expect(podeCancelarB2c(d(undefined))).toBe(false);
  expect(podeCancelarB2c(d(true, "2026-11-29"))).toBe(false);
  expect(podeCancelarB2c(d(true, null, "2026-11-29"))).toBe(false);
  expect(podeCancelarB2c(null)).toBe(false);
});
