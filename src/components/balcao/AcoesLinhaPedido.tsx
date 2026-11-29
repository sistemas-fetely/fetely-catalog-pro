import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { FileDown, Link as LinkIcon, Loader2, Mail, Pencil, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { balcao } from "@/hooks/useBalcao";
import { podeCancelarLinhaB2c } from "@/lib/balcaoPedido";
import { usaLinkPagamentoB2c } from "@/lib/balcaoPagamento";
import { baixarPedidoB2cPdf, dadosPdfDoDetalhe, type DadosPedidoB2c } from "@/lib/pedidoB2cPdf";
import { CancelarPedidoDialog, EmailPedidoDialog } from "./PedidoB2cAcoes";
import type { PedidoDetalhe } from "./types";

export type PedidoLinhaB2c = {
  id: string; id_externo: string | null; estagio: string | null; pagamento: string | null; pagamento_confirmado_em: string | null;
  link_pagamento: string | null; nf_numero: string | null; cancelado_em: string | null;
};

function Icone({ rotulo, onClick, disabled, carregando, className, children }: { rotulo: string; onClick: () => void; disabled: boolean; carregando?: boolean; className?: string; children: ReactNode }) {
  return <Tooltip><TooltipTrigger asChild>
    <Button variant="ghost" size="sm" className={`h-8 w-8 p-0 ${className ?? ""}`} aria-label={rotulo} disabled={disabled} onClick={onClick}>
      {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : children}
    </Button>
  </TooltipTrigger><TooltipContent>{rotulo}</TooltipContent></Tooltip>;
}

export function AcoesLinhaPedido({ p, userId, abrindo, gerandoLink, ocupadoFora, onAbrir, onNovoLink, onCopiarLink, onCancelado }: {
  p: PedidoLinhaB2c; userId: string | undefined; abrindo: boolean; gerandoLink: boolean; ocupadoFora: boolean;
  onAbrir: () => void; onNovoLink: () => void; onCopiarLink: (url: string) => void; onCancelado: () => void;
}) {
  const [rodando, setRodando] = useState<"pdf" | "email" | null>(null);
  const [dadosEmail, setDadosEmail] = useState<DadosPedidoB2c | null>(null);
  const [emailAberto, setEmailAberto] = useState(false);
  const [cancelarAberto, setCancelarAberto] = useState(false);
  const ocupado = rodando !== null || abrindo || gerandoLink || ocupadoFora;
  const aberto = !p.pagamento_confirmado_em && !p.cancelado_em;
  const comLink = aberto && usaLinkPagamentoB2c(p.pagamento as never);
  const buscar = async (acao: "pdf" | "email") => {
    if (!userId) { toast.error("Faça login para continuar."); return null; }
    setRodando(acao);
    try { return dadosPdfDoDetalhe(await balcao<PedidoDetalhe>("balcao_detalhe", { fop_profile_id: userId, pedido_id: p.id })); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Erro ao carregar o pedido"); return null; }
  };
  const pdf = async () => {
    try { const d = await buscar("pdf"); if (d) await baixarPedidoB2cPdf(d); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível gerar o PDF"); }
    finally { setRodando(null); }
  };
  const email = async () => {
    const d = await buscar("email"); setRodando(null);
    if (d) { setDadosEmail(d); setEmailAberto(true); }
  };
  const numero = p.id_externo ?? "";
  return <TooltipProvider delayDuration={200}>
    <div className="flex max-w-[8.5rem] flex-wrap gap-0.5">
      <Icone rotulo="Abrir / editar pedido" onClick={onAbrir} disabled={ocupado} carregando={abrindo}><Pencil className="h-4 w-4" /></Icone>
      <Icone rotulo="Baixar PDF" onClick={() => void pdf()} disabled={ocupado} carregando={rodando === "pdf"}><FileDown className="h-4 w-4" /></Icone>
      <Icone rotulo="Enviar por e-mail" onClick={() => void email()} disabled={ocupado} carregando={rodando === "email"}><Mail className="h-4 w-4" /></Icone>
      {comLink && p.link_pagamento && <Icone rotulo="Copiar link de pagamento" onClick={() => onCopiarLink(p.link_pagamento!)} disabled={ocupado}><LinkIcon className="h-4 w-4" /></Icone>}
      {comLink && <Icone rotulo="Gerar novo link de pagamento" onClick={onNovoLink} disabled={ocupado} carregando={gerandoLink}><RefreshCw className="h-4 w-4" /></Icone>}
      {podeCancelarLinhaB2c(p) && userId && <Icone rotulo="Cancelar pedido" onClick={() => setCancelarAberto(true)} disabled={ocupado} className="text-destructive hover:bg-destructive/10 hover:text-destructive"><XCircle className="h-4 w-4" /></Icone>}
    </div>
    <EmailPedidoDialog dados={dadosEmail} open={emailAberto} onOpenChange={setEmailAberto} />
    {userId && <CancelarPedidoDialog open={cancelarAberto} onOpenChange={setCancelarAberto} userId={userId} pedidoId={p.id} numero={numero} onCancelado={onCancelado} />}
  </TooltipProvider>;
}
