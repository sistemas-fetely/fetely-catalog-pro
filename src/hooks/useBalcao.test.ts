// @ts-ignore — bun:test é fornecido pelo runner do Bun
import { expect, test } from "bun:test";
import { salvarAlteracaoBalcao, type AlteracaoBalcao } from "./useBalcao";

const base: AlteracaoBalcao = { fop_profile_id: "vendedor", pedido_id: "pedido", motivo: "Ajuste", cliente: {}, pedidoAlterado: false, meioAlterado: false, itens: [{ sku: "01887", quantidade: 2 }], entrega: { modo: "retirada", centro_codigo: "SHOW-ROOM" }, observacao: "", meio: "cartao" };
function recorder() {
  const calls: { tipo: string; body: Record<string, unknown> }[] = [];
  return { calls, chamar: async (tipo: string, body: Record<string, unknown>) => { calls.push({ tipo, body }); return { ok: true }; } };
}
test("motivo exige ao menos 3 caracteres antes de qualquer chamada", async () => {
  const r = recorder();
  await expect(salvarAlteracaoBalcao({ ...base, motivo: "ab", pedidoAlterado: true }, r.chamar)).rejects.toThrow("mín. 3 caracteres");
  expect(r.calls).toHaveLength(0);
});
test("cliente primeiro, depois edição única com itens e meio", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, cliente: { telefone: "11999999999" }, pedidoAlterado: true, meioAlterado: true }, r.chamar);
  expect(r.calls.map(c => c.tipo)).toEqual(["balcao_cliente_atualizar", "balcao_editar"]);
  expect(r.calls[0]?.body.cliente).toEqual({ telefone: "11999999999" });
  expect(r.calls[1]?.body).toMatchObject({ fop_profile_id: "vendedor", pedido_id: "pedido", meio: "cartao", itens: base.itens, entrega: base.entrega });
});
test("somente meio usa trocar meio", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, meioAlterado: true, meio: "cartao_maquininha" }, r.chamar);
  expect(r.calls.map(c => c.tipo)).toEqual(["balcao_trocar_meio"]);
  expect(r.calls[0]?.body.meio).toBe("cartao_maquininha");
});
test("PIX Safra mantém a regra própria na troca isolada", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, meioAlterado: true, meio: "pix_safra" }, r.chamar);
  expect(r.calls.map(c => c.tipo)).toEqual(["balcao_trocar_meio"]);
  expect(r.calls[0]?.body.meio).toBe("pix_safra");
});
test("PIX Safra mantém a regra própria na edição comercial após atualizar cliente", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, cliente: { email: "cliente@example.test" }, meioAlterado: true, meio: "pix_safra" }, r.chamar);
  expect(r.calls.map(c => c.tipo)).toEqual(["balcao_cliente_atualizar", "balcao_editar"]);
  expect(r.calls[1]?.body.meio).toBe("pix_safra");
});
test("cliente e meio juntos não usam troca isolada", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, cliente: { email: "novo@example.com" }, meioAlterado: true }, r.chamar);
  expect(r.calls.map(c => c.tipo)).toEqual(["balcao_cliente_atualizar", "balcao_editar"]);
});
test("edição sem troca preserva meio com null", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, pedidoAlterado: true }, r.chamar);
  expect(r.calls[0]?.body.meio).toBeNull();
  expect(r.calls[0]?.body).not.toHaveProperty("data_expectativa_cliente");
});
test("alterar somente expectativa usa balcao_editar e mantém o meio", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, data_expectativa_cliente: "2026-12-06" }, r.chamar);
  expect(r.calls.map(c => c.tipo)).toEqual(["balcao_editar"]);
  expect(r.calls[0]?.body).toMatchObject({ data_expectativa_cliente: "2026-12-06", meio: null });
});
test("limpar expectativa envia string vazia em vez de omitir", async () => {
  const r = recorder();
  await salvarAlteracaoBalcao({ ...base, data_expectativa_cliente: "" }, r.chamar);
  expect(r.calls[0]?.body.data_expectativa_cliente).toBe("");
});
test("erro real de expectativa do SNCF é mantido", async () => {
  await expect(salvarAlteracaoBalcao({ ...base, data_expectativa_cliente: "2026-12-04" }, async () => { throw new Error("Data de expectativa do cliente (04/12/2026) nao pode ser no passado."); })).rejects.toThrow("Data de expectativa do cliente (04/12/2026) nao pode ser no passado.");
});
test("erro no cliente interrompe edição e preserva mensagem", async () => {
  const calls: string[] = [];
  await expect(salvarAlteracaoBalcao({ ...base, cliente: { cpf: "123" }, pedidoAlterado: true }, async tipo => { calls.push(tipo); throw new Error("CPF não pode ser trocado"); })).rejects.toThrow("CPF não pode ser trocado");
  expect(calls).toEqual(["balcao_cliente_atualizar"]);
});