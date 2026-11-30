import { supabase } from "@/integrations/supabase/client";

export interface Campanha {
  id: string; nome: string; assunto: string; preheader: string | null; remetente_nome: string; remetente_email: string;
  reply_to: string | null; html: string; link_destino: string | null; status: string; created_at: string; updated_at: string;
}
export interface Destinatario {
  id: string; campanha_id: string; email: string; nome: string | null; lista: string | null; grupo: string | null;
  cidade: string | null; uf: string | null; segmento: string | null; status: string; erro: string | null;
  enviado_em: string | null; entregue_em: string | null; primeira_abertura_em: string | null; aberturas: number;
  primeiro_clique_em: string | null; cliques: number; bounce_em: string | null; descadastro_em: string | null;
}

export async function listarCampanhas(): Promise<Campanha[]> {
  const { data, error } = await supabase.from("email_campanhas").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Campanha[];
}

/** Lê todos os destinatários de uma campanha, paginando de 1000 em 1000. */
export async function listarDestinatarios(campanhaId: string): Promise<Destinatario[]> {
  const out: Destinatario[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from("email_destinatarios")
      .select("id,campanha_id,email,nome,lista,grupo,cidade,uf,segmento,status,erro,enviado_em,entregue_em,primeira_abertura_em,aberturas,primeiro_clique_em,cliques,bounce_em,descadastro_em")
      .eq("campanha_id", campanhaId).order("created_at").range(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as Destinatario[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export const ENVIADOS = new Set(["enviado", "entregue", "bounce", "spam", "descadastrado"]);
export const pct = (n: number, d: number) => (d ? `${((n / d) * 100).toFixed(1).replace(".", ",")}%` : "—");
export const dataHora = (v: string | null) => (v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

export const STATUS_CAMPANHA: Record<string, string> = { rascunho: "Rascunho", enviando: "Enviando", pausada: "Pausada", concluida: "Concluída" };
export const STATUS_DEST: Record<string, string> = {
  pendente: "Pendente", enviando: "Enviando", enviado: "Enviado", entregue: "Entregue", falhou: "Falhou",
  bounce: "Bounce", spam: "Spam", descadastrado: "Descadastrado", suprimido: "Suprimido",
};
