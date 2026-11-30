import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { bloqueioCampanha } from "@/lib/emailMarketing";
import type { Campanha } from "./data";

const CAMPOS = ["nome", "assunto", "preheader", "remetente_nome", "remetente_email", "reply_to", "link_destino", "html"] as const;
type Form = Record<(typeof CAMPOS)[number], string>;

export function AbaConteudo({ campanha }: { campanha: Campanha }) {
  const qc = useQueryClient();
  const inicial = (): Form => Object.fromEntries(CAMPOS.map((k) => [k, (campanha[k] as string | null) ?? ""])) as Form;
  const [f, setF] = useState<Form>(inicial);
  const [salvando, setSalvando] = useState(false);
  const [preview, setPreview] = useState(campanha.html);
  const [enviando, setEnviando] = useState(false);
  const [imagens, setImagens] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => setF(inicial()), [campanha.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => setPreview(f.html), 400); return () => clearTimeout(t); }, [f.html]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const sujo = CAMPOS.some((k) => f[k] !== ((campanha[k] as string | null) ?? ""));
  const aviso = bloqueioCampanha(f);

  async function salvar() {
    if (!f.nome.trim()) return toast.error("Informe o nome da campanha.");
    setSalvando(true);
    const patch = { ...f, reply_to: f.reply_to.trim() || null, link_destino: f.link_destino.trim() || null, preheader: f.preheader || null, updated_at: new Date().toISOString() };
    const { error } = await supabase.from("email_campanhas").update(patch).eq("id", campanha.id);
    setSalvando(false);
    if (error) return toast.error(error.message);
    toast.success("Campanha salva");
    await qc.invalidateQueries({ queryKey: ["email-campanha", campanha.id] });
    await qc.invalidateQueries({ queryKey: ["email-campanhas"] });
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setEnviando(true);
    try {
      for (const file of Array.from(files)) {
        const nome = `${campanha.id}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const { error } = await supabase.storage.from("email-assets").upload(nome, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        const url = supabase.storage.from("email-assets").getPublicUrl(nome).data.publicUrl;
        setImagens((p) => [url, ...p]);
      }
      toast.success("Imagem enviada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setEnviando(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  // Preview com o preheader escondido e sem scripts (iframe sandbox).
  const doc = preview || "<p style='font-family:sans-serif;color:#888;padding:24px'>Sem HTML ainda.</p>";

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Campo label="Nome"><Input value={f.nome} onChange={set("nome")} /></Campo>
        <Campo label="Assunto"><Input value={f.assunto} onChange={set("assunto")} /></Campo>
        <Campo label="Preheader" className="md:col-span-2"><Input value={f.preheader} onChange={set("preheader")} /></Campo>
        <Campo label="Remetente (nome)"><Input value={f.remetente_nome} onChange={set("remetente_nome")} /></Campo>
        <Campo label="Remetente (e-mail)"><Input type="email" value={f.remetente_email} onChange={set("remetente_email")} /></Campo>
        <Campo label="Responder para (reply-to)"><Input type="email" value={f.reply_to} onChange={set("reply_to")} placeholder="opcional" /></Campo>
        <Campo label="Link de destino do botão"><Input value={f.link_destino} onChange={set("link_destino")} placeholder="https://" /></Campo>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 mb-3">
          <div className="min-w-0"><div className="font-medium">Imagens do e-mail</div><div className="text-xs text-text-secondary">Envie e copie a URL para usar no HTML.</div></div>
          <Button variant="outline" size="sm" disabled={enviando} onClick={() => fileRef.current?.click()}>
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Enviar imagem
          </Button>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload(e.target.files)} />
        </div>
        {imagens.length > 0 && (
          <ul className="space-y-2">
            {imagens.map((u) => (
              <li key={u} className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3">
                <img src={u} alt="" className="h-12 w-12 rounded object-cover border border-border" />
                <code className="text-xs truncate min-w-0">{u}</code>
                <Button size="sm" variant="ghost" aria-label="Copiar URL" onClick={() => { void navigator.clipboard.writeText(u); toast.success("URL copiada"); }}><Copy className="h-4 w-4" /> Copiar URL</Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <Label className="mb-1 block">HTML</Label>
          <p className="text-xs text-text-secondary mb-2">Use {"{{LINK}}"} no botão, {"{{UNSUB}}"} no descadastro e {"{{NOME}}"} para o primeiro nome.</p>
          <Textarea value={f.html} onChange={set("html")} spellCheck={false} className="font-mono text-xs min-h-[640px]" />
        </div>
        <div className="flex gap-4 overflow-x-auto">
          <PreviewFrame titulo="Celular · 390px" largura={390} html={doc} />
          <PreviewFrame titulo="Desktop · 600px" largura={600} html={doc} />
        </div>
      </div>

      <div className="sticky bottom-0 bg-background/90 backdrop-blur-sm border-t border-border py-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="text-xs text-text-secondary min-w-0 truncate">{aviso ? `Antes de enviar: ${aviso}` : "Pronta para envio."}</div>
        <Button onClick={salvar} disabled={!sujo || salvando}>{salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar</Button>
      </div>
    </div>
  );
}

function Campo({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return <div className={className}><Label className="mb-1 block">{label}</Label>{children}</div>;
}

function PreviewFrame({ titulo, largura, html }: { titulo: string; largura: number; html: string }) {
  return (
    <div className="shrink-0">
      <div className="text-xs text-text-secondary mb-1">{titulo}</div>
      <iframe title={titulo} sandbox="" srcDoc={html} style={{ width: largura }} className="h-[680px] rounded border border-border bg-white" />
    </div>
  );
}
