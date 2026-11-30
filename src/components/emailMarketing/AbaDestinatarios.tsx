import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileUp, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { prepararImportacao, type LinhaImportada } from "@/lib/emailMarketing";
import { STATUS_DEST, type Destinatario } from "./data";
import { lerPlanilha } from "./planilha";

const CAMPOS: { k: keyof LinhaImportada; label: string; dicas: RegExp }[] = [
  { k: "email", label: "E-mail *", dicas: /e-?mail/i },
  { k: "nome", label: "Nome", dicas: /nome|name|contato/i },
  { k: "lista", label: "Lista", dicas: /lista|origem|tipo/i },
  { k: "grupo", label: "Grupo", dicas: /grupo|group|segmenta/i },
  { k: "cidade", label: "Cidade", dicas: /cidade|city|munic/i },
  { k: "uf", label: "UF", dicas: /^uf$|estado/i },
  { k: "segmento", label: "Segmento", dicas: /segmento|ramo/i },
];

export function AbaDestinatarios({ campanhaId, dests, loading }: { campanhaId: string; dests: Destinatario[]; loading: boolean }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [planilha, setPlanilha] = useState<{ colunas: string[]; linhas: Record<string, unknown>[] } | null>(null);
  const [map, setMap] = useState<Record<keyof LinhaImportada, string>>({ email: "", nome: "", lista: "", grupo: "", cidade: "", uf: "", segmento: "" });
  const [importando, setImportando] = useState(false);
  const [resumo, setResumo] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  async function abrir(file: File | undefined) {
    if (!file) return;
    try {
      const p = await lerPlanilha(file);
      if (!p.linhas.length) return toast.error("A planilha está vazia.");
      const m = { ...map };
      for (const c of CAMPOS) m[c.k] = p.colunas.find((col) => c.dicas.test(col)) ?? "";
      setMap(m);
      setPlanilha(p);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler o arquivo");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function importar() {
    if (!planilha || !map.email) return toast.error("Escolha a coluna de e-mail.");
    setImportando(true);
    try {
      const { validas, invalidos, duplicados } = prepararImportacao(planilha.linhas, map);
      const existentes = new Set(dests.map((d) => d.email));
      const novas = validas.filter((v) => !existentes.has(v.email));
      for (let i = 0; i < novas.length; i += 500) {
        const lote = novas.slice(i, i + 500).map((v) => ({ ...v, campanha_id: campanhaId }));
        const { error } = await supabase.from("email_destinatarios").upsert(lote, { onConflict: "campanha_id,email", ignoreDuplicates: true });
        if (error) throw error;
      }
      const jaTinha = validas.length - novas.length;
      setResumo(`${novas.length} entraram · ${jaTinha} já estavam na campanha · ${duplicados} duplicados na planilha · ${invalidos} e-mails inválidos ignorados`);
      setPlanilha(null);
      await qc.invalidateQueries({ queryKey: ["email-destinatarios", campanhaId] });
      await qc.invalidateQueries({ queryKey: ["email-campanhas-stats"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao importar");
    } finally {
      setImportando(false);
    }
  }

  const contar = (k: "lista" | "grupo") => {
    const m = new Map<string, number>();
    dests.forEach((d) => m.set(d[k] ?? "(sem)", (m.get(d[k] ?? "(sem)") ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const r = q ? dests.filter((d) => [d.email, d.nome, d.lista, d.grupo, d.cidade, d.uf, d.segmento].some((v) => v?.toLowerCase().includes(q))) : dests;
    return r.slice(0, 500);
  }, [dests, busca]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0 text-sm text-text-secondary">{loading ? "Carregando…" : `${dests.length} destinatários`}</div>
        <Button variant="outline" onClick={() => fileRef.current?.click()}><FileUp className="h-4 w-4" /> Importar XLSX/CSV</Button>
        <input ref={fileRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => abrir(e.target.files?.[0])} />
      </div>
      {resumo && <div className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm">{resumo}</div>}

      <div className="grid gap-4 md:grid-cols-2">
        {(["lista", "grupo"] as const).map((k) => (
          <div key={k} className="rounded-lg border border-border bg-card p-4">
            <div className="text-xs uppercase tracking-wide text-text-secondary mb-2">Por {k}</div>
            <ul className="text-sm space-y-1 max-h-48 overflow-auto">
              {contar(k).map(([n, q]) => <li key={n} className="flex justify-between gap-3"><span className="truncate min-w-0">{n}</span><span className="tabular-nums shrink-0">{q}</span></li>)}
              {!dests.length && <li className="text-text-secondary">—</li>}
            </ul>
          </div>
        ))}
      </div>

      <div className="relative max-w-sm">
        <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
        <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar destinatário" className="pl-9" aria-label="Buscar destinatário" />
      </div>
      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-text-secondary">
            <tr>{["Nome", "E-mail", "Lista", "Grupo", "Cidade", "UF", "Segmento", "Status"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {filtrados.map((d) => (
              <tr key={d.id} className="border-t border-border">
                <td className="px-3 py-2">{d.nome ?? "—"}</td><td className="px-3 py-2">{d.email}</td><td className="px-3 py-2">{d.lista ?? "—"}</td>
                <td className="px-3 py-2">{d.grupo ?? "—"}</td><td className="px-3 py-2">{d.cidade ?? "—"}</td><td className="px-3 py-2">{d.uf ?? "—"}</td>
                <td className="px-3 py-2">{d.segmento ?? "—"}</td><td className="px-3 py-2">{STATUS_DEST[d.status] ?? d.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtrados.length === 500 && <div className="px-3 py-2 text-xs text-text-secondary">Mostrando os primeiros 500. Use a busca para refinar.</div>}
      </div>

      <Dialog open={!!planilha} onOpenChange={(o) => !o && setPlanilha(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Mapear colunas · {planilha?.linhas.length} linhas</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            {CAMPOS.map((c) => (
              <div key={c.k} className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-3">
                <Label htmlFor={`map-${c.k}`}>{c.label}</Label>
                <select id={`map-${c.k}`} value={map[c.k]} onChange={(e) => setMap((p) => ({ ...p, [c.k]: e.target.value }))} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                  <option value="">— não importar —</option>
                  {planilha?.colunas.map((col) => <option key={col} value={col}>{col}</option>)}
                </select>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPlanilha(null)}>Cancelar</Button>
            <Button onClick={importar} disabled={importando || !map.email}>{importando && <Loader2 className="h-4 w-4 animate-spin" />} Importar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
