// B2C (Venda Direta) order PDF: pure content assembly + jsPDF render following the B2B orderPdf header.
import type { PedidoDetalhe } from "@/components/balcao/types";
import { MODO_LABEL, modoEntregaDe, textoEntregaPrevista, textoExpectativaCliente } from "@/lib/balcaoPedido";
import { rotuloPagamentoB2c } from "@/lib/balcaoPagamento";

export type DadosPedidoB2c = {
  numero: string; data: string; vendedor: string | null;
  cliente: { nome: string; cpf: string | null; telefone: string | null; email: string | null };
  itens: { codigo: string; descricao: string; quantidade: number; unitario: number }[];
  subtotal: number; desconto: number; frete: number; modalidade: string | null; dataPrevista: string | null;
  total: number; pagamento: string; pago: boolean; bonificado?: boolean; cancelado?: boolean; link: string | null;
  dataExpectativaCliente?: string | null;
};

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function situacaoB2c(d: Pick<DadosPedidoB2c, "pago" | "cancelado" | "bonificado">) {
  return d.cancelado ? "Cancelado" : d.pago ? "Pago" : d.bonificado ? "Bonificado" : "Aguardando pagamento";
}

/** Everything the PDF prints, as plain data (tested without jsPDF). */
export function conteudoPedidoB2cPdf(d: DadosPedidoB2c, agora: Date = new Date()) {
  const situacao = situacaoB2c(d);
  const entregaPrevista = textoEntregaPrevista(d.dataPrevista, agora);
  return {
    filename: `Pedido-${d.numero}.pdf`,
    numero: d.numero,
    data: new Date(d.data).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }),
    vendedor: d.vendedor || "—",
    cliente: [d.cliente.nome || "—", d.cliente.cpf ? `CPF ${d.cliente.cpf}` : null, d.cliente.telefone ? `Tel. ${d.cliente.telefone}` : null, d.cliente.email].filter((x): x is string => !!x),
    itens: d.itens.map(i => [i.codigo, i.descricao, String(i.quantidade), brl(i.unitario), brl(i.unitario * i.quantidade)]),
    totais: [
      ["Subtotal", brl(d.subtotal)],
      ...(d.desconto > 0.005 ? [["Desconto", `- ${brl(d.desconto)}`]] : []),
      [`Frete${d.modalidade ? ` (${d.modalidade})` : ""}`, d.frete === 0 ? "Grátis" : brl(d.frete)],
      ["Total", brl(d.total)],
    ] as [string, string][],
    entregaPrevista,
    expectativaCliente: textoExpectativaCliente(d.dataExpectativaCliente),
    pagamento: d.pagamento,
    situacao,
    link: situacao === "Aguardando pagamento" && d.link ? d.link : null,
  };
}

/** Modality label from SNCF modal/frete_tipo codes. */
export function modalidadeB2c(raw: unknown, cd?: string): string | null {
  if (!raw) return null;
  const m = modoEntregaDe(raw, "retirada");
  return m === "retirada" && cd ? `Retirada · ${cd}` : MODO_LABEL[m];
}

export async function gerarPedidoB2cPdf(d: DadosPedidoB2c) {
  const [{ jsPDF }, autoTableMod] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableMod.default;
  const c = conteudoPedidoB2cPdf(d);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth(); const m = 15;
  doc.setFillColor("#1a1a1a"); doc.rect(0, 0, w, 28, "F");
  doc.setTextColor("#b8923a"); doc.setFont("helvetica", "normal"); doc.setFontSize(22); doc.text("FETÉLY", m, 17);
  doc.setFontSize(7); doc.setTextColor("#cccccc"); doc.text("VENDA DIRETA", m, 22);
  doc.setTextColor("#ffffff"); doc.setFontSize(9); doc.text("PEDIDO", w - m, 14, { align: "right" });
  doc.setFontSize(13); doc.setFont("helvetica", "bold"); doc.text(c.numero, w - m, 20, { align: "right" });
  doc.setFontSize(8); doc.setFont("helvetica", "normal"); doc.setTextColor("#cccccc"); doc.text(c.data, w - m, 25, { align: "right" });
  let y = 38;
  doc.setFontSize(8); doc.setTextColor("#6a6a6a"); doc.text("CLIENTE", m, y); doc.text("VENDEDOR", w - m, y, { align: "right" });
  y += 5; doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.setTextColor("#1a1a1a"); doc.text(c.cliente[0], m, y);
  doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.text(c.vendedor, w - m, y, { align: "right" });
  doc.setTextColor("#6a6a6a");
  for (const l of c.cliente.slice(1)) { y += 5; doc.text(l, m, y); }
  y += 6;
  autoTable(doc, {
    startY: y, head: [["Código", "Descrição", "Qtd", "Unitário", "Total"]], body: c.itens, margin: { left: m, right: m },
    styles: { fontSize: 8.5, cellPadding: 2 }, headStyles: { fillColor: "#1a1a1a", textColor: "#b8923a" },
    columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
  });
  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;
  doc.setFontSize(9);
  for (const [label, valor] of c.totais) {
    const total = label === "Total";
    doc.setFont("helvetica", total ? "bold" : "normal"); doc.setTextColor("#1a1a1a"); if (total) doc.setFontSize(11);
    doc.text(label, w - m - 60, y); doc.text(valor, w - m, y, { align: "right" }); y += total ? 7 : 5;
  }
  doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.setTextColor("#6a6a6a");
  if (c.entregaPrevista) { doc.text(c.entregaPrevista, m, y); y += 5; }
  if (c.expectativaCliente) { doc.text(c.expectativaCliente, m, y); y += 5; }
  doc.text(`Pagamento: ${c.pagamento} · Situação: ${c.situacao}`, m, y); y += 5;
  if (c.link) {
    doc.setTextColor("#b8923a"); doc.text("Link de pagamento:", m, y); y += 5;
    const linhas = doc.splitTextToSize(c.link, w - m * 2) as string[];
    const link = c.link;
    linhas.forEach((l, i) => doc.textWithLink(l, m, y + i * 4.5, { url: link }));
  }
  const blob = doc.output("blob");
  const base64 = (doc.output("datauristring") as string).split(",")[1] ?? "";
  return { blob, base64, filename: c.filename };
}

export async function baixarPedidoB2cPdf(d: DadosPedidoB2c) {
  const { blob, filename } = await gerarPedidoB2cPdf(d);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mensagemEmailB2c(d: DadosPedidoB2c) {
  const c = conteudoPedidoB2cPdf(d);
  const base = `Olá, ${d.cliente.nome.split(" ")[0] || "cliente"}!\n\nSegue em anexo o seu pedido Fetély ${d.numero}, no total de ${brl(d.total)}.`;
  return c.link ? `${base}\n\nPara pagar, use o link: ${c.link}\n\nObrigado!` : `${base}\n\nObrigado!`;
}

/** Maps the SNCF balcao_detalhe payload to PDF data (used by the detail screen and the list row). */
export function dadosPdfDoDetalhe(d: PedidoDetalhe): DadosPedidoB2c {
  const end = d.pedido.endereco_entrega && typeof d.pedido.endereco_entrega === "object" ? d.pedido.endereco_entrega : {};
  const frete = end.frete && typeof end.frete === "object" ? end.frete as Record<string, unknown> : {};
  return {
    numero: d.pedido.id_externo, data: d.pedido.criado_em ?? new Date().toISOString(), vendedor: d.pedido.vendedor_nome,
    cliente: { nome: d.cliente.nome, cpf: d.cliente.cpf, telefone: d.cliente.telefone, email: d.cliente.email },
    itens: d.pedido.itens.map(i => ({ codigo: i.sku, descricao: i.descricao, quantidade: i.quantidade, unitario: i.valor_unitario })),
    subtotal: d.pedido.valor_bruto, desconto: Math.max(0, d.pedido.valor_bruto + d.pedido.valor_frete - d.pedido.valor_liquido), frete: d.pedido.valor_frete,
    modalidade: modalidadeB2c(d.pedido.modal ?? d.pedido.frete_tipo), dataPrevista: typeof frete.data_prevista === "string" ? frete.data_prevista : null,
    total: d.pedido.valor_liquido, pagamento: rotuloPagamentoB2c(d.pedido.pagamento), pago: !!d.pedido.pagamento_confirmado_em,
    bonificado: d.pedido.pagamento === "sem_pagamento", cancelado: !!d.pedido.cancelado_em, link: d.pedido.link_pagamento,
    dataExpectativaCliente: d.pedido.data_expectativa_cliente ?? null,
  };
}
