// @ts-ignore — bun:test is supplied by the existing test runner.
import { expect, test } from "bun:test";
import { modoEntregaDe, modosCorreiosVisiveis, textoEntregaPrevista, balcaoDosCds, clienteParaCriacaoBalcao, cpfPrivado, enderecoParaCotacao, entregaImediata, juntarObservacao, modalidadesVisiveis, normalizarNsu, pendenciaBasica, pendenciaEnderecoClienteBalcao, preencherClientePreservandoEndereco, prepararProximaVenda, selecionarModoEntrega, separarObservacao, somenteBalcao, vendaImediataConcluida } from "./balcaoPedido";
import { FORM_VAZIO, type OpcaoEntrega } from "../components/balcao/types";
import { dataCalendarioLocal, hojeSaoPaulo, expectativaParaEnvio, erroExpectativaCliente, tomExpectativaCliente, textoMensagemPedidoB2c } from "./balcaoPedido";

test("expectativa interpreta YYYY-MM-DD como calendário local e rejeita datas impossíveis", () => {
  const d = dataCalendarioLocal("2026-12-05");
  expect(d?.getDate()).toBe(5); expect(d?.getMonth()).toBe(11);
  expect(dataCalendarioLocal("2026-02-30")).toBeNull();
  expect(dataCalendarioLocal("2026-12-05extra")).toBeNull();
});
test("hoje usa São Paulo mesmo quando UTC já está no dia seguinte", () => {
  expect(hojeSaoPaulo(new Date("2026-12-06T02:59:00Z"))).toBe("2026-12-05");
  expect(hojeSaoPaulo(new Date("2026-12-06T03:00:00Z"))).toBe("2026-12-06");
});
test("criação omite expectativa vazia e envia somente quando preenchida", () => {
  expect(expectativaParaEnvio("")).toEqual({});
  expect(expectativaParaEnvio("2026-12-06")).toEqual({ data_expectativa_cliente: "2026-12-06" });
});
test("edição distingue preservar, definir e limpar expectativa", () => {
  expect(expectativaParaEnvio("2026-12-06", "2026-12-06")).toEqual({});
  expect(expectativaParaEnvio("", null)).toEqual({});
  expect(expectativaParaEnvio("2026-12-07", "2026-12-06")).toEqual({ data_expectativa_cliente: "2026-12-07" });
  expect(expectativaParaEnvio("", "2026-12-06")).toEqual({ data_expectativa_cliente: "" });
});
test("data passada nova é recusada, mas a data antiga não alterada não bloqueia edição", () => {
  const agora = new Date("2026-12-05T13:00:00Z");
  expect(erroExpectativaCliente("2026-12-04", undefined, agora)).not.toBeNull();
  expect(erroExpectativaCliente("2026-12-05", undefined, agora)).toBeNull();
  expect(erroExpectativaCliente("2026-12-04", "2026-12-04", agora)).toBeNull();
  expect(erroExpectativaCliente("2026-02-30", undefined, agora)).not.toBeNull();
  expect(erroExpectativaCliente("", "2026-12-04", agora)).toBeNull();
});
const aberto = { estagio: "aguardando_pagamento", situacao: null, cancelado_em: null };
test("expectativa tem atenção hoje e amanhã, erro no passado, normal depois de amanhã", () => {
  const agora = new Date("2026-12-05T13:00:00Z");
  expect(tomExpectativaCliente("2026-12-05", aberto, agora)).toBe("atencao");
  expect(tomExpectativaCliente("2026-12-06", aberto, agora)).toBe("atencao");
  expect(tomExpectativaCliente("2026-12-04", aberto, agora)).toBe("erro");
  expect(tomExpectativaCliente("2026-12-07", aberto, agora)).toBe("normal");
});
test("entregues ou cancelados não geram alerta de expectativa atrasada", () => {
  const agora = new Date("2026-12-05T13:00:00Z");
  expect(tomExpectativaCliente("2026-12-04", { ...aberto, estagio: "entregue" }, agora)).toBe("normal");
  expect(tomExpectativaCliente("2026-12-04", { ...aberto, situacao: "Entregue" }, agora)).toBe("normal");
  expect(tomExpectativaCliente("2026-12-04", { ...aberto, cancelado_em: "2026-12-05" }, agora)).toBe("normal");
});
test("mensagens do pedido preservam instrução primeiro e observação separada", () => {
  expect(textoMensagemPedidoB2c({ instrucao_expedicao: "Presente", observacao_pedido: "Portaria" })).toBe("Instrução para expedição: Presente\n\nObservação: Portaria");
  expect(textoMensagemPedidoB2c({})).toBe("");
});

const opcao = (modo: OpcaoEntrega["modo"], valor: number, prazo: number | null, ok = true): OpcaoEntrega => ({ modo, ok, frete_cobrado: valor, prazo_dias: prazo, valor_itens: 100, desconto_pedido: 0, valor_total: 100 + valor, gratis: false, fonte: null, avisos: [] });
test("SEDEX cheaper and faster hides PAC", () => {
  const r = modalidadesVisiveis([opcao("sedex", 15, 2), opcao("pac", 20, 5)]);
  expect(r.oculto).toBe("pac"); expect(r.opcoes.map(o => o.modo)).toEqual(["sedex"]);
});
test("dominance requires one strict improvement, never hides equal or incomparable quotes", () => {
  expect(modalidadesVisiveis([opcao("sedex", 20, 2), opcao("pac", 20, 2)]).oculto).toBeNull();
  expect(modalidadesVisiveis([opcao("sedex", 20, 2), opcao("pac", 15, 5)]).oculto).toBeNull();
});
test("PAC can dominate SEDEX but unknown deadlines and failed quotes cannot", () => {
  expect(modalidadesVisiveis([opcao("sedex", 25, 4), opcao("pac", 20, 4)]).oculto).toBe("sedex");
  expect(modalidadesVisiveis([opcao("sedex", 10, null), opcao("pac", 20, 5)]).oculto).toBeNull();
  expect(modalidadesVisiveis([opcao("sedex", 10, 1, false), opcao("pac", 20, 5)]).oculto).toBeNull();
});
test("expedition is first in the existing observation, preserves multiline text on editing", () => {
  const texto = juntarObservacao(" enviar só a peça\nembalar para presente ", " contato na portaria ");
  expect(texto).toBe("EXPEDIÇÃO: enviar só a peça\nembalar para presente\n\ncontato na portaria");
  expect(separarObservacao(texto)).toEqual({ expedicao: "enviar só a peça\nembalar para presente", observacao: "contato na portaria" });
  expect(juntarObservacao("", "nota antiga")).toBe("nota antiga");
  expect(separarObservacao("nota antiga")).toEqual({ expedicao: "", observacao: "nota antiga" });
});
test("CPF displayed in customer selection conceals first and last digits", () => {
  expect(cpfPrivado("52998224725")).toBe("***.982.247-**");
});
const base = { clienteSelecionado: false, novoCliente: true, form: { ...FORM_VAZIO, nome: "Teste", cpf: "529.982.247-25", telefone: "11999999999", email: "cliente@example.test", cep: "01001000", logradouro: "Praça", numero: "1", bairro: "Sé", cidade: "São Paulo", uf: "SP" }, cpf: "52998224725", itens: [{ quantidade: 2 }], modo: "retirada" as const, cotando: false, entregaDisponivel: true, motivoBeneficioOk: true, pagamento: "pix", bonificacaoOk: true, emailCartaoOk: true };
const enderecoDigitado = { cep: "01001-000", logradouro: "Praça da Sé", numero: "12", complemento: "Sala 3", bairro: "Sé", cidade: "São Paulo", uf: "SP" };
const clienteCadastro = { id: "cliente-teste", nome: "Cliente", cpf: "52998224725", telefone: "11988887777", email: "cliente@example.test",
  cep: "20040002", logradouro: "Rua do Cadastro", numero: "99", complemento: "Casa", bairro: "Centro", cidade: "Rio de Janeiro", uf: "RJ" };
test("balcao fiscal address requires an eight-digit CEP", () => {
  expect(pendenciaEnderecoClienteBalcao({ ...base.form, ...enderecoDigitado, cep: "01001-00" })?.campo).toBe("balcao-cliente-endereco-cep");
  expect(pendenciaEnderecoClienteBalcao({ ...base.form, ...enderecoDigitado })).toBeNull();
});
for (const campo of ["logradouro", "numero", "bairro", "cidade", "uf"] as const) {
  test(`balcao fiscal address requires ${campo} even for an existing customer`, () => {
    expect(pendenciaEnderecoClienteBalcao({ ...base.form, ...enderecoDigitado, [campo]: " " })?.campo).toBe(`balcao-cliente-endereco-${campo}`);
  });
}
test("balcao fiscal UF has two characters and complement is optional", () => {
  expect(pendenciaEnderecoClienteBalcao({ ...base.form, ...enderecoDigitado, uf: "S" })?.campo).toBe("balcao-cliente-endereco-uf");
  expect(pendenciaEnderecoClienteBalcao({ ...base.form, ...enderecoDigitado, complemento: "" })).toBeNull();
});
test("balcao creation sends the fiscal address on both new and registered customer payloads", () => {
  const form = { ...base.form, ...enderecoDigitado, email: " cliente@example.test " };
  const endereco = { email: "cliente@example.test", cep: "01001000", logradouro: "Praça da Sé", numero: "12", endereco_complemento: "Sala 3", bairro: "Sé", cidade: "São Paulo", uf: "SP" };
  expect(clienteParaCriacaoBalcao(form)).toEqual({ nome: "Teste", cpf: "52998224725", telefone: "11999999999", ...endereco });
  expect(clienteParaCriacaoBalcao(form, "cliente-teste")).toEqual({ parceiro_id: "cliente-teste", telefone: "11999999999", ...endereco });
});
test("quotation receives an eight-digit CEP and address before selecting or creating a customer", () => {
  const form = { ...FORM_VAZIO, ...enderecoDigitado };
  expect(enderecoParaCotacao(form)).toEqual({ ...enderecoDigitado, cep: "01001000" });
  expect(pendenciaBasica({ ...base, form, novoCliente: false })?.card).toBe("cliente");
});
test("quotation omits an absent or incomplete CEP", () => {
  expect(enderecoParaCotacao(FORM_VAZIO)).toBeNull();
  expect(enderecoParaCotacao({ ...FORM_VAZIO, cep: "01001-00" })).toBeNull();
});
test("selecting a customer preserves every typed address field and fills personal data", () => {
  expect(preencherClientePreservandoEndereco({ ...FORM_VAZIO, ...enderecoDigitado }, clienteCadastro)).toEqual({
    ...enderecoDigitado, nome: "Cliente", cpf: "529.982.247-25", telefone: "11988887777", email: "cliente@example.test",
  });
});
test("without a valid typed CEP customer selection uses the registered address", () => {
  const { id, ...cadastro } = clienteCadastro;
  const esperado = { ...cadastro, cpf: "529.982.247-25", cep: "20040-002" };
  expect(preencherClientePreservandoEndereco(FORM_VAZIO, clienteCadastro)).toEqual(esperado);
  expect(preencherClientePreservandoEndereco({ ...FORM_VAZIO, cep: "01001-00", numero: "12" }, clienteCadastro)).toEqual(esperado);
});
test("new customer preserves the typed address but clears personal data", () => {
  expect(preencherClientePreservandoEndereco({ ...FORM_VAZIO, ...enderecoDigitado, nome: "Anterior", cpf: "52998224725", telefone: "11988887777", email: "anterior@example.test" }, null))
    .toEqual({ ...FORM_VAZIO, ...enderecoDigitado });
  expect(preencherClientePreservandoEndereco({ ...FORM_VAZIO, numero: "12" }, null)).toEqual(FORM_VAZIO);
});
test("invalid CPF checksum blocks creation, not only an eleven-digit check", () => {
  expect(pendenciaBasica({ ...base, cpf: "52998224724" })?.campo).toBe("balcao-cliente-cpf");
  expect(pendenciaBasica(base)).toBeNull();
});
test("first pending field is customer before CPF, item and delivery", () => {
  expect(pendenciaBasica({ ...base, novoCliente: false, cpf: "", itens: [], modo: "sedex" })?.card).toBe("cliente");
});
test("new customers require telephone", () => {
  expect(pendenciaBasica({ ...base, form: { ...base.form, telefone: "" } })?.campo).toBe("balcao-cliente-telefone");
});
test("quantities are positive integers but do not check commercial stock", () => {
  expect(pendenciaBasica({ ...base, itens: [{ quantidade: 1.5 }] })?.card).toBe("itens");
  expect(pendenciaBasica({ ...base, itens: [{ quantidade: 0 }] })?.card).toBe("itens");
  expect(pendenciaBasica({ ...base, itens: [{ quantidade: 999 }] })).toBeNull();
});
test("shipping requires CEP and required address fields", () => {
  expect(pendenciaBasica({ ...base, modo: "sedex", form: { ...base.form, cep: "" } })?.campo).toBe("balcao-entrega-cep");
  expect(pendenciaBasica({ ...base, modo: "sedex", form: { ...base.form, cep: "01001000", logradouro: "Praça", numero: "1", bairro: "Sé", cidade: "São Paulo", uf: "SP" } })).toBeNull();
});
test("pending quotation blocks submission, benefit and bonification require reasons", () => {
  expect(pendenciaBasica({ ...base, cotando: true })?.card).toBe("entrega");
  expect(pendenciaBasica({ ...base, motivoBeneficioOk: false })?.card).toBe("beneficio");
  expect(pendenciaBasica({ ...base, pagamento: "bonificacao", bonificacaoOk: false })?.campo).toBe("bonif-autorizado");
});

const evento: OpcaoEntrega = { ...opcao("sedex", 0, null), modo: "balcao", gratis: true };
const baseEvento = { ...base, modo: "balcao" as const, form: { ...base.form, email: "cliente@example.test" } };
test("CD marked balcao true enables immediate mode before any quote, independent of warehouse code", () => {
  expect(balcaoDosCds([{ codigo: "EVENTO-SP", balcao: true }, { codigo: "OUTRO-CD", balcao: true }, { codigo: "SITE-SP", balcao: false }])).toEqual({ "EVENTO-SP": true, "OUTRO-CD": true });
});
test("CD without balcao metadata preserves quote-based mode detection, even if named Evento", () => {
  expect(balcaoDosCds([{ codigo: "EVENTO-SP" }, { codigo: "SITE-SP", balcao: false }])).toEqual({});
  expect(somenteBalcao([])).toBe(false);
  expect(somenteBalcao([evento])).toBe(true);
});
test("exclusive balcao options confirm event capability, including a failed immediate quote", () => {
  expect(somenteBalcao([evento])).toBe(true);
  expect(somenteBalcao([{ ...evento, ok: false }])).toBe(true);
  expect(somenteBalcao([])).toBe(false);
  expect(somenteBalcao([{ ...evento, modo: "retirada" }])).toBe(false);
  expect(somenteBalcao([evento, opcao("sedex", 15, 2)])).toBe(false);
});
test("exclusive immediate option is selected automatically; returning to normal quotes restores collection", () => {
  expect(selecionarModoEntrega([evento], "retirada")).toBe("balcao");
  expect(selecionarModoEntrega([opcao("sedex", 15, 2)], "balcao")).toBe("retirada");
});
test("immediate sale with complete customer address still needs a successful quote", () => {
  expect(pendenciaBasica(baseEvento)).toBeNull();
  expect(pendenciaBasica({ ...baseEvento, entregaDisponivel: false })?.card).toBe("entrega");
});
test("event email is mandatory for a new customer", () => {
  expect(pendenciaBasica({ ...baseEvento, form: { ...baseEvento.form, email: "" } })?.campo).toBe("balcao-cliente-email");
  expect(pendenciaBasica(baseEvento)).toBeNull();
});
test("event email is also mandatory for an existing customer", () => {
  const existente = { ...baseEvento, clienteSelecionado: true, novoCliente: false };
  expect(pendenciaBasica({ ...existente, form: { ...existente.form, email: "" } })?.campo).toBe("balcao-cliente-email");
  expect(pendenciaBasica(existente)).toBeNull();
});
test("bonification cannot be submitted for immediate event delivery but remains available outside it", () => {
  expect(pendenciaBasica({ ...baseEvento, pagamento: "bonificacao" })?.card).toBe("pagamento");
  expect(pendenciaBasica({ ...base, pagamento: "bonificacao" })).toBeNull();
});
test("event machine payment requires an alphanumeric NSU; non-event machine payment and PIX do not", () => {
  expect(pendenciaBasica({ ...baseEvento, pagamento: "cartao_maquininha", nsu: "" })?.campo).toBe("balcao-nsu");
  expect(pendenciaBasica({ ...baseEvento, pagamento: "cartao_maquininha", nsu: "AB123456" })).toBeNull();
  expect(pendenciaBasica({ ...baseEvento, pagamento: "cartao_maquininha", nsu: "AB-123" })?.campo).toBe("balcao-nsu");
  expect(pendenciaBasica({ ...base, pagamento: "cartao_maquininha" })).toBeNull();
  expect(pendenciaBasica(baseEvento)).toBeNull();
});
test("NSU strips anything other than letters and digits", () => {
  expect(normalizarNsu(" AB-123.456/ç!? ")).toBe("AB123456");
});
test("immediate delivery serializes only mode and selected warehouse, plus NSU only for machine payment", () => {
  expect(entregaImediata("EVENTO-SP", "cartao_maquininha", "AB123456")).toEqual({ modo: "balcao", centro_codigo: "EVENTO-SP", nsu: "AB123456" });
  expect(entregaImediata("OUTRO-EVENTO", "pix", "AB123456")).toEqual({ modo: "balcao", centro_codigo: "OUTRO-EVENTO" });
  expect(entregaImediata("EVENTO-SP", "cartao", "AB123456")).toEqual({ modo: "balcao", centro_codigo: "EVENTO-SP" });
});
test("event machine result is sold immediately, while a non-event machine still awaits its receipt", () => {
  expect(vendaImediataConcluida("balcao", "cartao_maquininha", false)).toBe(true);
  expect(vendaImediataConcluida("retirada", "cartao_maquininha", false)).toBe(false);
});
test("event PIX is sold only after the declaration succeeds", () => {
  expect(vendaImediataConcluida("balcao", "pix", false)).toBe(false);
  expect(vendaImediataConcluida("balcao", "pix", true)).toBe(true);
});
test("card link still waits for Safra, never for a seller declaration", () => {
  expect(vendaImediataConcluida("balcao", "cartao", false)).toBe(false);
  expect(vendaImediataConcluida("balcao", "cartao", true)).toBe(false);
});
test("next sale preserves the selected event warehouse and clears the previous machine payment declaration", () => {
  expect(prepararProximaVenda("EVENTO-SP", true)).toEqual({ centro_codigo: "EVENTO-SP", modo: "balcao", pagamento: "pix_safra", nsu: "" });
  expect(prepararProximaVenda("OUTRO-EVENTO", true).centro_codigo).toBe("OUTRO-EVENTO");
  expect(prepararProximaVenda("SITE-SP", false)).toEqual({ centro_codigo: "SITE-SP", modo: "retirada", pagamento: "pix_safra", nsu: "" });
});

test("existing customer without email blocks every new delivery mode", () => {
  for (const modo of ["retirada", "balcao", "sedex_hoje", "sedex10", "sedex12", "sedex", "pac", "frete_fetely", "transportadora"] as const) {
    const p = pendenciaBasica({ ...base, modo, clienteSelecionado: true, novoCliente: false, form: { ...base.form, email: "" } });
    expect(p?.campo).toBe("balcao-cliente-email");
  }
});
test("existing customer without address in collection focuses customer address", () => {
  const p = pendenciaBasica({ ...base, clienteSelecionado: true, novoCliente: false, form: { ...base.form, cep: "" } });
  expect(p?.card).toBe("cliente"); expect(p?.campo).toBe("balcao-cliente-endereco-cep");
});
test("existing customer without CPF cannot substitute a typed CPF", () => {
  const p = pendenciaBasica({ ...base, clienteSelecionado: true, novoCliente: false, cpf: "" });
  expect(p?.campo).toBe("balcao-novo-cliente");
});
test("new customer requires email even with PIX Safra outside event mode", () => {
  expect(pendenciaBasica({ ...base, pagamento: "pix_safra", form: { ...base.form, email: "" } })?.campo).toBe("balcao-cliente-email");
});
test("shipping without recipient address focuses delivery rather than customer fields", () => {
  for (const modo of ["sedex_hoje", "sedex10", "sedex12", "sedex", "pac", "frete_fetely", "transportadora"] as const) {
    const p = pendenciaBasica({ ...base, modo, form: { ...base.form, numero: "" } });
    expect(p?.card).toBe("entrega"); expect(p?.campo).toBe("balcao-entrega-numero");
  }
});
test("existing customers require a phone and serialization strips its punctuation", () => {
  expect(pendenciaBasica({ ...base, clienteSelecionado: true, novoCliente: false, form: { ...base.form, telefone: "" } })?.campo).toBe("balcao-cliente-telefone");
  expect(clienteParaCriacaoBalcao({ ...base.form, telefone: "(11) 99999-9999" }, "cliente-teste").telefone).toBe("11999999999");
});
test("editing keeps its prior optional existing contact and collection address rules", () => {
  expect(pendenciaBasica({ ...base, edicao: true, clienteSelecionado: true, novoCliente: false, form: { ...base.form, telefone: "", email: "", cep: "", numero: "" } })).toBeNull();
});
test("express Correios cards appear only when quoted ok, in fixed order", () => {
  expect(modosCorreiosVisiveis([opcao("sedex12", 40, 1), opcao("sedex_hoje", 60, 0), opcao("sedex10", 50, 1, false)])).toEqual(["retirada", "sedex_hoje", "sedex12", "sedex", "pac", "frete_fetely"]);
  expect(modosCorreiosVisiveis([])).toEqual(["retirada", "sedex", "pac", "frete_fetely"]);
});
test("dominance hiding never touches express modes", () => {
  const r = modalidadesVisiveis([opcao("sedex_hoje", 99, 5), opcao("sedex", 20, 1), opcao("pac", 25, 3)]);
  expect(r.oculto).toBe("pac"); expect(r.opcoes.map(o => o.modo)).toEqual(["sedex_hoje", "sedex"]);
});
test("express mode is kept when re-quoted ok", () => {
  expect(selecionarModoEntrega([opcao("sedex10", 50, 1)], "sedex10")).toBe("sedex10");
  expect(selecionarModoEntrega([opcao("sedex", 20, 2)], "sedex_hoje")).toBe("retirada");
});
test("expected delivery date reads hoje, amanhã or weekday", () => {
  const agora = new Date(2026, 10, 30, 10, 0);
  expect(textoEntregaPrevista("2026-11-30", agora)).toBe("Entrega prevista: hoje");
  expect(textoEntregaPrevista("2026-12-01", agora)).toBe("Entrega prevista: amanhã");
  expect(textoEntregaPrevista("2026-12-02", agora)).toBe("Entrega prevista: qua, 02/12");
  expect(textoEntregaPrevista(null, agora)).toBeNull();
});
test("stored express modes are recognised when editing", () => {
  expect(modoEntregaDe("SEDEX_HOJE")).toBe("sedex_hoje"); expect(modoEntregaDe("sedex12")).toBe("sedex12"); expect(modoEntregaDe("xyz")).toBe("retirada");
});
