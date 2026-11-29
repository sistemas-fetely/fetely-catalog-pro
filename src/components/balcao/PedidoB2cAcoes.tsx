import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FileDown, Loader2, Mail, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { balcao } from "@/hooks/useBalcao";
import { baixarPedidoB2cPdf, gerarPedidoB2cPdf, mensagemEmailB2c, type DadosPedidoB2c } from "@/lib/pedidoB2cPdf";

const escapar = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

/** Shared e-mail dialog: prefilled when opened, PDF attached on send. */
export function EmailPedidoDialog({ dados, open, onOpenChange }: { dados: DadosPedidoB2c | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const [para, setPara] = useState("");
  const [assunto, setAssunto] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    if (!open || !dados) return;
    setPara(dados.cliente.email ?? ""); setAssunto(`Seu pedido Fetély ${dados.numero}`); setMensagem(mensagemEmailB2c(dados));
  }, [open, dados]);
  const enviar = async () => {
    if (!dados) return;
    if (!/^\S+@\S+\.\S+$/.test(para.trim())) { toast.error("Informe um e-mail válido"); return; }
    setEnviando(true);
    try {
      const { base64, filename } = await gerarPedidoB2cPdf(dados);
      const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1a1a1a">${escapar(mensagem).replace(/\n/g, "<br>")}</div>`;
      const { data, error } = await supabase.functions.invoke("send-email", { body: { to: para.trim(), subject: assunto, html, attachments: [{ filename, content: base64 }] } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`E-mail enviado para ${para.trim()}`); onOpenChange(false);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Falha ao enviar e-mail"); } finally { setEnviando(false); }
  };
  return <Dialog open={open} onOpenChange={v => !enviando && onOpenChange(v)}>
    <DialogContent>
      <DialogHeader><DialogTitle>Enviar pedido por e-mail</DialogTitle><DialogDescription>O PDF do pedido {dados?.numero} vai em anexo.</DialogDescription></DialogHeader>
      <div className="space-y-3">
        <div className="space-y-1"><Label htmlFor="b2c-email-para">Para</Label><Input id="b2c-email-para" type="email" value={para} onChange={e => setPara(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="b2c-email-assunto">Assunto</Label><Input id="b2c-email-assunto" value={assunto} onChange={e => setAssunto(e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="b2c-email-msg">Mensagem</Label><Textarea id="b2c-email-msg" rows={6} value={mensagem} onChange={e => setMensagem(e.target.value)} /></div>
      </div>
      <DialogFooter><Button variant="ghost" onClick={() => onOpenChange(false)} disabled={enviando}>Voltar</Button><Button onClick={() => void enviar()} disabled={enviando || !dados}>{enviando && <Loader2 className="animate-spin" />}Enviar</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

/** Shared cancel dialog (required reason ≥ 5 chars); SNCF re-validates and its message is shown as-is. */
export function CancelarPedidoDialog({ open, onOpenChange, userId, pedidoId, numero, onCancelado }: { open: boolean; onOpenChange: (v: boolean) => void; userId: string; pedidoId: string; numero: string; onCancelado: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [cancelando, setCancelando] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => { if (open) { setMotivo(""); setErro(""); } }, [open]);
  const valido = motivo.trim().length >= 5;
  const confirmar = async () => {
    if (!valido) return;
    setCancelando(true); setErro("");
    try {
      const r = await balcao<{ id_externo?: string; aviso_link?: string | null }>("balcao_cancelar", { fop_profile_id: userId, pedido_id: pedidoId, motivo: motivo.trim() });
      toast.success(`Pedido ${r?.id_externo ?? numero} cancelado`);
      if (r?.aviso_link) toast.warning(r.aviso_link);
      onOpenChange(false); onCancelado();
    } catch (e) {
      const m = e instanceof Error ? e.message : "Erro ao cancelar pedido";
      setErro(m); toast.error(m);
    } finally { setCancelando(false); }
  };
  return <Dialog open={open} onOpenChange={v => !cancelando && onOpenChange(v)}>
    <DialogContent>
      <DialogHeader><DialogTitle>Cancelar {numero}?</DialogTitle><DialogDescription>O pedido sai da fila e o link de pagamento é cancelado. Pedido pago não se cancela aqui.</DialogDescription></DialogHeader>
      <div className="space-y-1"><Label htmlFor="b2c-cancelar-motivo">Motivo</Label><Textarea id="b2c-cancelar-motivo" rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Mínimo 5 caracteres" />
        {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}</div>
      <DialogFooter><Button variant="ghost" onClick={() => onOpenChange(false)} disabled={cancelando}>Voltar</Button><Button variant="destructive" onClick={() => void confirmar()} disabled={!valido || cancelando}>{cancelando && <Loader2 className="animate-spin" />}Confirmar cancelamento</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

export function PedidoB2cAcoes({ dados }: { dados: DadosPedidoB2c }) {
  const [baixando, setBaixando] = useState(false);
  const [aberto, setAberto] = useState(false);
  const baixar = async () => {
    setBaixando(true);
    try { await baixarPedidoB2cPdf(dados); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível gerar o PDF"); } finally { setBaixando(false); }
  };
  return <div className="flex flex-wrap gap-2">
    <Button variant="outline" size="sm" onClick={() => void baixar()} disabled={baixando}>{baixando ? <Loader2 className="animate-spin" /> : <FileDown />}Baixar PDF</Button>
    <Button variant="outline" size="sm" onClick={() => setAberto(true)}><Mail />Enviar por e-mail</Button>
    <EmailPedidoDialog dados={dados} open={aberto} onOpenChange={setAberto} />
  </div>;
}

export function CancelarPedidoB2c(props: { userId: string; pedidoId: string; numero: string; onCancelado: () => void }) {
  const [aberto, setAberto] = useState(false);
  return <>
    <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setAberto(true)}><XCircle />Cancelar pedido</Button>
    <CancelarPedidoDialog {...props} open={aberto} onOpenChange={setAberto} />
  </>;
}
