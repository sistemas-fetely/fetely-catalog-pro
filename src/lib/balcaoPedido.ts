import { digits, formatCEP, formatCPF, isValidCPF } from "./documento";
import { PAGAMENTO_PADRAO_B2C } from "./balcaoPagamento";
import { FORM_VAZIO, type BalcaoCliente, type ClienteForm, type MeioPagamento, type ModoEntrega, type OpcaoEntrega } from "../components/balcao/types";

export function enderecoParaCotacao(form: ClienteForm) {
  const cep = digits(form.cep);
  if (cep.length !== 8) return null;
  return { cep, logradouro: form.logradouro, numero: form.numero, complemento: form.complemento,
    bairro: form.bairro, cidade: form.cidade, uf: form.uf };
}

export function preencherClientePreservandoEndereco(form: ClienteForm, cliente: BalcaoCliente | null) {
  const preenchido = { ...FORM_VAZIO };
  for (const k of Object.keys(preenchido) as (keyof ClienteForm)[]) preenchido[k] = cliente?.[k] ?? "";
  preenchido.cpf = formatCPF(preenchido.cpf);
  preenchido.cep = formatCEP(preenchido.cep);
  const endereco = enderecoParaCotacao(form);
  return endereco ? { ...preenchido, ...endereco, cep: form.cep } : preenchido;
}

const CAMPOS_ENDERECO = { cep: "CEP", logradouro: "logradouro", numero: "número", bairro: "bairro", cidade: "cidade", uf: "UF" } as const;
export function camposEnderecoFaltantes(form: ClienteForm) {
  return (Object.keys(CAMPOS_ENDERECO) as (keyof typeof CAMPOS_ENDERECO)[]).filter(k =>
    k === "cep" ? digits(form.cep).length !== 8 : !form[k].trim() || (k === "uf" && form.uf.trim().length !== 2));
}
export function cadastroClienteFaltante(form: ClienteForm) {
  const endereco = camposEnderecoFaltantes(form);
  return [...(!digits(form.telefone) ? ["telefone"] : []),
    ...(!form.email.trim().includes("@") ? ["e-mail"] : []),
    ...(endereco.length ? [`endereço (${endereco.map(k => CAMPOS_ENDERECO[k]).join(", ")})`] : [])];
}
export function pendenciaEnderecoClienteBalcao(form: ClienteForm, modo: ModoEntrega = "balcao"): Pendencia | null {
  const campo = camposEnderecoFaltantes(form)[0];
  const envio = exigeEnderecoEntrega(modo);
  return campo ? { card: envio ? "entrega" : "cliente", campo: `${envio ? "balcao-entrega" : "balcao-cliente-endereco"}-${campo}`,
    mensagem: `Informe ${CAMPOS_ENDERECO[campo]} do endereço ${envio ? "de entrega" : "do cliente"} — obrigatório para emitir a NF.` } : null;
}

// Fiscal address belongs to the customer record, never to immediate-sale delivery.
export function clienteParaCriacaoBalcao(form: ClienteForm, parceiroId?: string) {
  return {
    ...(parceiroId ? { parceiro_id: parceiroId } : { nome: form.nome.trim(), cpf: digits(form.cpf) }),
    telefone: digits(form.telefone),
    email: form.email.trim(), cep: digits(form.cep), logradouro: form.logradouro.trim(), numero: form.numero.trim(),
    endereco_complemento: form.complemento.trim(), bairro: form.bairro.trim(), cidade: form.cidade.trim(), uf: form.uf.trim().toUpperCase(),
  };
}

export const brl = (v: number | null | undefined) =>
  (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function cpfPrivado(cpf: string | null) {
  const d = digits(cpf ?? "");
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : "sem CPF";
}

export const MODOS_EXPRESSO = ["sedex_hoje", "sedex10", "sedex12"] as const;
export const MODOS_CORREIOS: readonly ModoEntrega[] = [...MODOS_EXPRESSO, "sedex", "pac"];
const MODOS_VALIDOS: readonly ModoEntrega[] = ["retirada", ...MODOS_CORREIOS, "frete_fetely", "balcao", "transportadora"];
export const MODO_LABEL: Record<ModoEntrega, string> = { retirada: "Retirada", sedex_hoje: "Correios SEDEX Hoje", sedex10: "Correios SEDEX 10", sedex12: "Correios SEDEX 12", sedex: "Correios SEDEX", pac: "Correios PAC", frete_fetely: "Frete Fetely", balcao: "Entrega imediata — cliente leva agora", transportadora: "Transportadora" };
export function modoEntregaDe(raw: unknown, padrao: ModoEntrega = "retirada"): ModoEntrega {
  const m = String(raw ?? "").toLowerCase() as ModoEntrega;
  return MODOS_VALIDOS.includes(m) ? m : padrao;
}
/** Correios cards order: express only when SNCF quoted them ok; SEDEX/PAC/Frete Fetely always listed. */
export function modosCorreiosVisiveis(opcoes: OpcaoEntrega[]): ModoEntrega[] {
  const expressos = MODOS_EXPRESSO.filter(m => opcoes.some(o => o.modo === m && o.ok));
  return ["retirada", ...expressos, "sedex", "pac", "frete_fetely"];
}
const dataLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Calendar-only values are parsed locally, never as UTC ISO instants. */
export function dataCalendarioLocal(valor: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor ?? "");
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dataLocal(d) === valor ? d : null;
}
export function hojeSaoPaulo(agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(agora);
  const parte = (tipo: string) => partes.find(p => p.type === tipo)?.value ?? "";
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}
export function formatarExpectativaCliente(valor: string | null | undefined, curta = false): string | null {
  if (!dataCalendarioLocal(valor)) return null;
  const [ano, mes, dia] = (valor ?? "").split("-");
  return `${dia}/${mes}${curta ? "" : `/${ano}`}`;
}
export function textoExpectativaCliente(valor: string | null | undefined): string | null {
  const data = formatarExpectativaCliente(valor);
  return data ? `Cliente espera receber em ${data}` : null;
}
export function expectativaParaEnvio(valor: string, original?: string | null): { data_expectativa_cliente?: string } {
  return original === undefined ? valor ? { data_expectativa_cliente: valor } : {} : valor !== (original ?? "") ? { data_expectativa_cliente: valor } : {};
}
export function erroExpectativaCliente(valor: string, original?: string | null, agora: Date = new Date()): string | null {
  if (!valor || original !== undefined && valor === (original ?? "")) return null;
  if (!dataCalendarioLocal(valor)) return "Informe uma data válida para a expectativa do cliente.";
  return valor < hojeSaoPaulo(agora) ? `Data de expectativa do cliente (${formatarExpectativaCliente(valor)}) não pode ser no passado.` : null;
}
export function tomExpectativaCliente(valor: string | null | undefined, pedido: { estagio: string | null; situacao: string | null; cancelado_em: string | null }, agora: Date = new Date()): "normal" | "atencao" | "erro" {
  const alvo = dataCalendarioLocal(valor);
  const hoje = dataCalendarioLocal(hojeSaoPaulo(agora));
  if (!alvo || !hoje || pedido.cancelado_em || [pedido.estagio, pedido.situacao].some(s => /^(entregue|entregues|entregado|cancelado)$/i.test(s?.trim() ?? ""))) return "normal";
  const ordinal = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  const dias = ordinal(alvo) - ordinal(hoje);
  return dias < 0 ? "erro" : dias <= 1 ? "atencao" : "normal";
}
export function textoMensagemPedidoB2c(p: { instrucao_expedicao?: string | null; observacao_pedido?: string | null }): string {
  return [p.instrucao_expedicao?.trim() ? `Instrução para expedição: ${p.instrucao_expedicao.trim()}` : "", p.observacao_pedido?.trim() ? `Observação: ${p.observacao_pedido.trim()}` : ""].filter(Boolean).join("\n\n");
}
/** SNCF data_prevista (YYYY-MM-DD) as "hoje", "amanhã" or "qua, 02/12"; null when absent/invalid. */
export function textoEntregaPrevista(data: string | null | undefined, agora: Date = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data ?? "");
  if (!m) return null;
  const alvo = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1);
  if (dataLocal(alvo) === dataLocal(agora)) return "Entrega prevista: hoje";
  if (dataLocal(alvo) === dataLocal(amanha)) return "Entrega prevista: amanhã";
  const dia = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"][alvo.getDay()];
  return `Entrega prevista: ${dia}, ${m[3]}/${m[2]}`;
}

// Only compare valid SNCF quotes; never calculate a commercial price locally.
export function modalidadesVisiveis(opcoes: OpcaoEntrega[]) {
  const sedex = opcoes.find(o => o.modo === "sedex" && o.ok);
  const pac = opcoes.find(o => o.modo === "pac" && o.ok);
  const domina = (a: OpcaoEntrega, b: OpcaoEntrega) =>
    a.prazo_dias != null && b.prazo_dias != null &&
    a.frete_cobrado <= b.frete_cobrado && a.prazo_dias <= b.prazo_dias &&
    (a.frete_cobrado < b.frete_cobrado || a.prazo_dias < b.prazo_dias);
  const oculto: ModoEntrega | null = sedex && pac ? domina(sedex, pac) ? "pac" : domina(pac, sedex) ? "sedex" : null : null;
  return { opcoes: opcoes.filter(o => o.modo !== oculto), oculto };
}

// SNCF metadata enables immediate presentation before the first quote; missing flags do not infer a mode.
export function balcaoDosCds(cds: { codigo: string; balcao?: boolean }[]): Record<string, boolean> {
  return Object.fromEntries(cds.filter(cd => cd.balcao === true).map(cd => [cd.codigo, true]));
}
// The quoted options, never a warehouse code, confirm or adjust an immediate event sale.
export const somenteBalcao = (opcoes: OpcaoEntrega[]) => opcoes.length > 0 && opcoes.every(o => o.modo === "balcao");
export const exigeEnderecoEntrega = (modo: ModoEntrega) => modo !== "retirada" && modo !== "balcao";
export const normalizarNsu = (valor: string) => valor.replace(/[^a-zA-Z0-9]/g, "");
export function selecionarModoEntrega(opcoes: OpcaoEntrega[], atual: ModoEntrega): ModoEntrega {
  if (somenteBalcao(opcoes)) return "balcao";
  if (!opcoes.some(o => o.modo === atual && o.ok)) return "retirada";
  const oculto = modalidadesVisiveis(opcoes).oculto;
  return atual === oculto ? oculto === "pac" ? "sedex" : "pac" : atual;
}
export function entregaImediata(centro_codigo: string, pagamento: MeioPagamento | null, nsu: string) {
  return { modo: "balcao" as const, centro_codigo, ...(pagamento === "cartao_maquininha" ? { nsu: normalizarNsu(nsu) } : {}) };
}
export const vendaImediataConcluida = (modo: ModoEntrega, pagamento: MeioPagamento | null, declarado: boolean) =>
  modo === "balcao" && (pagamento === "cartao_maquininha" || pagamento === "pix" && declarado);
export const prepararProximaVenda = (centro_codigo: string, imediato: boolean) => ({
  centro_codigo, modo: imediato ? "balcao" as const : "retirada" as const, pagamento: PAGAMENTO_PADRAO_B2C, nsu: "",
});

// The bridge has only observacao. Keep the expedition instruction at its start.
export function separarObservacao(valor: string) {
  if (!valor.startsWith("EXPEDIÇÃO: ")) return { expedicao: "", observacao: valor };
  const [primeira = "", ...resto] = valor.split("\n\n");
  return { expedicao: primeira.slice("EXPEDIÇÃO: ".length), observacao: resto.join("\n\n") };
}
export function juntarObservacao(expedicao: string, observacao: string) {
  return [expedicao.trim() ? `EXPEDIÇÃO: ${expedicao.trim()}` : "", observacao.trim()].filter(Boolean).join("\n\n");
}

export type Pendencia = { card: "cliente" | "itens" | "entrega" | "beneficio" | "pagamento" | "resumo"; campo?: string; mensagem: string };
export function pendenciaBasica(a: {
  clienteSelecionado: boolean; novoCliente: boolean; form: ClienteForm; cpf: string;
  itens: { quantidade: number }[]; modo: ModoEntrega; cotando: boolean; entregaDisponivel: boolean;
  motivoBeneficioOk: boolean; pagamento: string | null; bonificacaoOk: boolean;
  emailCartaoOk: boolean; nsu?: string; edicao?: boolean;
}): Pendencia | null {
  if (!a.clienteSelecionado && !a.novoCliente) return { card: "cliente", campo: "balcao-busca-cliente", mensagem: "Selecione ou cadastre um cliente" };
  if (a.novoCliente && a.form.nome.trim().length < 2) return { card: "cliente", campo: "balcao-cliente-nome", mensagem: "Informe o nome do cliente" };
  if (!a.edicao && a.clienteSelecionado && !digits(a.cpf)) return { card: "cliente", campo: "balcao-novo-cliente", mensagem: "Cliente sem CPF no cadastro — não é possível emitir NF. Use 'Novo cliente' informando o CPF." };
  if (!isValidCPF(a.cpf)) return { card: "cliente", campo: "balcao-cliente-cpf", mensagem: digits(a.cpf).length ? "Informe um CPF válido" : "CPF obrigatório para a NF" };
  if (!a.edicao) {
    if (!digits(a.form.telefone)) return { card: "cliente", campo: "balcao-cliente-telefone", mensagem: "Informe o telefone/WhatsApp — necessário para falar com o cliente." };
    if (!a.form.email.trim().includes("@")) return { card: "cliente", campo: "balcao-cliente-email", mensagem: "Informe o e-mail do cliente — necessário para enviar a NF e falar com o cliente." };
    const endereco = pendenciaEnderecoClienteBalcao(a.form, a.modo);
    if (endereco) return endereco;
  }
  if (a.novoCliente && !digits(a.form.telefone)) return { card: "cliente", campo: "balcao-cliente-telefone", mensagem: "Informe o telefone/WhatsApp" };
  if (a.modo === "balcao" && !a.form.email.trim().includes("@")) return { card: "cliente", campo: "balcao-cliente-email", mensagem: "Informe o e-mail do cliente — a NF vai por e-mail" };
  if (!a.itens.length) return { card: "itens", campo: "balcao-busca-produto", mensagem: "Adicione um item ao pedido" };
  if (a.itens.some(i => !Number.isInteger(i.quantidade) || i.quantidade <= 0)) return { card: "itens", mensagem: "Informe quantidades inteiras maiores que zero" };
  if (exigeEnderecoEntrega(a.modo)) {
    if (digits(a.form.cep).length !== 8) return { card: "entrega", campo: "balcao-entrega-cep", mensagem: "Informe o CEP de entrega" };
    for (const [campo, rotulo] of [["logradouro", "logradouro"], ["numero", "número"], ["bairro", "bairro"], ["cidade", "cidade"], ["uf", "UF"]] as const) {
      if (!a.form[campo].trim() || (campo === "uf" && a.form.uf.length !== 2)) return { card: "entrega", campo: `balcao-entrega-${campo}`, mensagem: `Informe ${rotulo} do endereço de entrega` };
    }
  }
  if (a.cotando) return { card: "entrega", mensagem: "Aguarde a cotação da entrega" };
  if (!a.entregaDisponivel) return { card: "entrega", mensagem: "A entrega precisa de uma cotação válida" };
  if (!a.motivoBeneficioOk) return { card: "beneficio", mensagem: "Informe o motivo de cada benefício (mín. 3 caracteres)" };
  if (!a.pagamento) return { card: "pagamento", mensagem: "Selecione o meio de pagamento" };
  if (a.modo === "balcao" && a.pagamento === "bonificacao") return { card: "pagamento", mensagem: "Selecione um meio de pagamento para o balcão" };
  if (a.modo === "balcao" && a.pagamento === "cartao_maquininha" && !/^[a-zA-Z0-9]+$/.test(a.nsu ?? "")) return { card: "pagamento", campo: "balcao-nsu", mensagem: "Informe o NSU da maquininha" };
  if (!a.emailCartaoOk) return { card: "cliente", campo: "balcao-cliente-email", mensagem: "Informe o e-mail para o link do cartão" };
  if (a.pagamento === "bonificacao" && !a.bonificacaoOk) return { card: "pagamento", campo: "bonif-autorizado", mensagem: "Informe a autorização e o motivo da bonificação" };
  return null;
}
/** "Cancelar pedido" shows only when SNCF grants permissoes.cancelar on an open order. */
export function podeCancelarB2c(d: { pedido: { pagamento_confirmado_em: string | null; cancelado_em: string | null }; permissoes: { cancelar?: boolean } } | null | undefined): boolean {
  return !!d?.permissoes.cancelar && !d.pedido.pagamento_confirmado_em && !d.pedido.cancelado_em;
}

/** List-row cancel icon: open, awaiting payment and without NF; SNCF re-validates on submit. */
export function podeCancelarLinhaB2c(p: { pagamento_confirmado_em: string | null; cancelado_em: string | null; estagio: string | null; nf_numero: string | null }): boolean {
  return !p.pagamento_confirmado_em && !p.cancelado_em && p.estagio === "aguardando_pagamento" && !p.nf_numero;
}
