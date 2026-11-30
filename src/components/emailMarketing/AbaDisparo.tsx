import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pause, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { enviarCampanhaEmail } from "@/lib/emailMarketing.functions";
import { bloqueioCampanha } from "@/lib/emailMarketing";
import type { Campanha, Destinatario } from "./data";

export function AbaDisparo({ campanha, dests }: { campanha: Campanha; dests: Destinatario[] }) {
  const qc = useQueryClient();
  const enviar = useServerFn(enviarCampanhaEmail);
  const bloqueio = bloqueioCampanha(campanha);
  const [emailTeste, setEmailTeste] = useState("");
  const [testando, setTestando] = useState(false);
  const [lista, setLista] = useState<string>("");
  const [grupos, setGrupos] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [digitado, setDigitado] = useState("");
  const [rodando, setRodando] = useState(false);
  const [prog, setProg] = useState({ total: 0, enviados: 0, falhas: 0, suprimidos: 0 });
  const pausar = useRef(false);

  const pend = useMemo(() => dests.filter((d) => d.status === "pendente"), [dests]);
  const listas = useMemo(() => contar(pend, "lista"), [pend]);
  const pendLista = useMemo(() => pend.filter((d) => !lista || d.lista === lista), [pend, lista]);
  const gruposDisp = useMemo(() => contar(pendLista, "grupo"), [pendLista]);
  const alvo = pendLista.filter((d) => !grupos.length || grupos.includes(d.grupo ?? "")).length;
  const temSemGrupo = gruposDisp.some(([g]) => g === "");

  async function teste() {
    setTestando(true);
    try {
      await enviar({ data: { campanha_id: campanha.id, modo: "teste", email_teste: emailTeste.trim() } });
      toast.success(`Teste enviado para ${emailTeste.trim()}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no teste");
    } finally {
      setTestando(false);
    }
  }

  async function disparar() {
    setConfirmar(false); setDigitado("");
    pausar.current = false;
    setRodando(true);
    setProg({ total: alvo, enviados: 0, falhas: 0, suprimidos: 0 });
    const filtro = { ...(lista ? { lista } : {}), ...(grupos.length ? { grupos } : {}) };
    try {
      for (;;) {
        const r = await enviar({ data: { campanha_id: campanha.id, modo: "lote", filtro, limite: 50 } });
        setProg((p) => ({ ...p, enviados: p.enviados + r.enviados, falhas: p.falhas + r.falhas, suprimidos: p.suprimidos + r.suprimidos }));
        void qc.invalidateQueries({ queryKey: ["email-destinatarios", campanha.id] });
        if (!r.restantes) { toast.success("Disparo concluído"); break; }
        if (r.enviados + r.falhas + r.suprimidos === 0) { toast.warning("Nenhum envio processado nesta rodada; disparo interrompido."); break; }
        if (pausar.current) {
          await supabase.from("email_campanhas").update({ status: "pausada", updated_at: new Date().toISOString() }).eq("id", campanha.id);
          toast("Disparo pausado"); break;
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no disparo");
    } finally {
      setRodando(false);
      void qc.invalidateQueries({ queryKey: ["email-campanha", campanha.id] });
      void qc.invalidateQueries({ queryKey: ["email-campanhas"] });
      void qc.invalidateQueries({ queryKey: ["email-campanhas-stats"] });
    }
  }

  const feitos = prog.enviados + prog.falhas + prog.suprimidos;
  return (
    <div className="space-y-6 max-w-3xl">
      {bloqueio && <div className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">Envio bloqueado: {bloqueio}</div>}

      <section className="rounded-lg border border-border bg-card p-4">
        <h2 className="font-medium mb-3">Enviar teste</h2>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <Input type="email" placeholder="seu@email.com" value={emailTeste} onChange={(e) => setEmailTeste(e.target.value)} aria-label="E-mail de teste" />
          <Button variant="outline" onClick={teste} disabled={testando || !!bloqueio || !emailTeste.includes("@")}>{testando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Enviar teste</Button>
        </div>
        <p className="text-xs text-text-secondary mt-2">O assunto vai com “[TESTE]” e não entra nos resultados.</p>
      </section>

      <section className="rounded-lg border border-border bg-card p-4 space-y-4">
        <h2 className="font-medium">Disparo</h2>
        <div>
          <Label className="mb-2 block">Lista</Label>
          <div className="flex flex-wrap gap-2">
            {[["", pend.length] as [string, number], ...listas].map(([l, n]) => (
              <Button key={l || "todas"} size="sm" variant={lista === l ? "default" : "outline"} onClick={() => { setLista(l); setGrupos([]); }} disabled={rodando}>
                {l || "Todas"} <span className="tabular-nums opacity-70">({n})</span>
              </Button>
            ))}
          </div>
        </div>
        <div>
          <Label className="mb-2 block">Grupos <span className="text-text-secondary font-normal">(nenhum marcado = todos)</span></Label>
          <div className="grid gap-2 sm:grid-cols-2">
            {gruposDisp.filter(([g]) => g !== "").map(([g, n]) => (
              <label key={g} className="flex items-center gap-2 text-sm">
                <Checkbox checked={grupos.includes(g)} disabled={rodando} onCheckedChange={(v) => setGrupos((p) => (v ? [...p, g] : p.filter((x) => x !== g)))} />
                <span className="truncate min-w-0">{g}</span><span className="tabular-nums text-text-secondary">({n})</span>
              </label>
            ))}
            {!gruposDisp.length && <div className="text-sm text-text-secondary">Nenhum pendente.</div>}
          </div>
          {temSemGrupo && grupos.length > 0 && <p className="text-xs text-text-secondary mt-2">Pessoas sem grupo só entram quando nenhum grupo está marcado.</p>}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-border pt-4">
          <div className="text-sm min-w-0"><span className="font-display text-2xl tabular-nums">{alvo}</span> pendentes nesta seleção</div>
          {rodando ? (
            <Button variant="outline" onClick={() => { pausar.current = true; toast("Pausando após o lote atual…"); }}><Pause className="h-4 w-4" /> Pausar</Button>
          ) : (
            <Button onClick={() => setConfirmar(true)} disabled={!!bloqueio || alvo === 0}><Send className="h-4 w-4" /> Disparar</Button>
          )}
        </div>
        {(rodando || feitos > 0) && (
          <div className="space-y-1">
            <Progress value={prog.total ? (feitos / prog.total) * 100 : 0} />
            <div className="text-xs text-text-secondary tabular-nums">{feitos}/{prog.total} · {prog.enviados} enviados · {prog.falhas} falhas · {prog.suprimidos} suprimidos</div>
          </div>
        )}
      </section>

      <Dialog open={confirmar} onOpenChange={(o) => { setConfirmar(o); if (!o) setDigitado(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Você vai enviar para {alvo} pessoas</DialogTitle>
            <DialogDescription>Quem estiver na lista de descadastros é pulado automaticamente. Digite ENVIAR para confirmar.</DialogDescription>
          </DialogHeader>
          <Input value={digitado} onChange={(e) => setDigitado(e.target.value)} placeholder="ENVIAR" aria-label="Digite ENVIAR para confirmar" autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmar(false)}>Cancelar</Button>
            <Button onClick={disparar} disabled={digitado !== "ENVIAR"}>Enviar agora</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function contar(rows: Destinatario[], k: "lista" | "grupo"): [string, number][] {
  const m = new Map<string, number>();
  rows.forEach((d) => m.set(d[k] ?? "", (m.get(d[k] ?? "") ?? 0) + 1));
  return [...m.entries()].filter(([n]) => k === "grupo" || n !== "").sort((a, b) => b[1] - a[1]);
}
