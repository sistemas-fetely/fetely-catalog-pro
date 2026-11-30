import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Loader2, Mail, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/store/authStore";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ENVIADOS, STATUS_CAMPANHA, dataHora, listarCampanhas, pct } from "@/components/emailMarketing/data";
import { CampanhaDetalhe } from "@/components/emailMarketing/CampanhaDetalhe";

export const Route = createFileRoute("/admin/email-marketing")({
  validateSearch: (s: Record<string, unknown>) => ({ id: typeof s["id"] === "string" ? (s["id"] as string) : undefined }),
  head: () => ({ meta: [{ title: "E-mail Marketing · Fetély" }] }),
  component: EmailMarketingPage,
});

function EmailMarketingPage() {
  const roles = useAuth((s) => s.roles);
  const isAdmin = roles.includes("admin") || roles.includes("master");
  const { id } = Route.useSearch();
  return (
    <div className="mx-auto max-w-[1400px] px-4 md:px-6 py-6">
      {!isAdmin ? <div className="text-text-secondary">Sem permissão.</div> : id ? (
        <>
          <Link to="/admin/email-marketing" search={{ id: undefined }} className="inline-flex items-center gap-1 text-sm text-text-secondary hover:text-foreground mb-4">
            <ArrowLeft className="h-4 w-4" /> Campanhas
          </Link>
          <CampanhaDetalhe campanhaId={id} />
        </>
      ) : <ListaCampanhas />}
    </div>
  );
}

function ListaCampanhas() {
  const qc = useQueryClient();
  const navigate = Route.useNavigate();
  const [criando, setCriando] = useState(false);
  const campanhas = useQuery({ queryKey: ["email-campanhas"], queryFn: listarCampanhas });
  const stats = useQuery({
    queryKey: ["email-campanhas-stats"],
    queryFn: async () => {
      const map: Record<string, { env: number; abr: number; cli: number }> = {};
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("email_destinatarios").select("campanha_id,status,aberturas,cliques").range(from, from + 999);
        if (error) throw error;
        for (const d of data ?? []) {
          const m = (map[d.campanha_id] ??= { env: 0, abr: 0, cli: 0 });
          if (ENVIADOS.has(d.status)) m.env++;
          if (d.aberturas > 0) m.abr++;
          if (d.cliques > 0) m.cli++;
        }
        if (!data || data.length < 1000) break;
      }
      return map;
    },
  });

  async function nova() {
    setCriando(true);
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("email_campanhas").insert({ nome: "Nova campanha", criado_por: u.user?.id ?? null }).select("id").single();
    setCriando(false);
    if (error) return toast.error(error.message);
    await qc.invalidateQueries({ queryKey: ["email-campanhas"] });
    void navigate({ search: { id: data.id } });
  }

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 mb-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl md:text-3xl truncate flex items-center gap-2"><Mail className="h-6 w-6 shrink-0" /> E-mail Marketing</h1>
          <p className="text-sm text-text-secondary">Campanhas para leads e clientes, com entrega, abertura e clique.</p>
        </div>
        <Button onClick={nova} disabled={criando}>{criando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Nova campanha</Button>
      </div>
      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-text-secondary">
            <tr><th className="px-4 py-3">Campanha</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Enviados</th><th className="px-4 py-3 text-right">% abertura</th><th className="px-4 py-3 text-right">% clique</th><th className="px-4 py-3">Data</th></tr>
          </thead>
          <tbody>
            {campanhas.isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center"><Loader2 className="h-5 w-5 animate-spin inline" /></td></tr>}
            {campanhas.error && <tr><td colSpan={6} className="px-4 py-8 text-center text-destructive">{(campanhas.error as Error).message}</td></tr>}
            {campanhas.data?.map((c) => {
              const s = stats.data?.[c.id] ?? { env: 0, abr: 0, cli: 0 };
              return (
                <tr key={c.id} className="border-t border-border hover:bg-muted/30">
                  <td className="px-4 py-3"><Link to="/admin/email-marketing" search={{ id: c.id }} className="font-medium hover:underline">{c.nome}</Link><div className="text-xs text-text-secondary truncate max-w-[420px]">{c.assunto}</div></td>
                  <td className="px-4 py-3"><Badge variant="outline">{STATUS_CAMPANHA[c.status] ?? c.status}</Badge></td>
                  <td className="px-4 py-3 text-right tabular-nums">{s.env}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{pct(s.abr, s.env)}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{pct(s.cli, s.env)}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{dataHora(c.created_at)}</td>
                </tr>
              );
            })}
            {campanhas.data?.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-text-secondary">Nenhuma campanha.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
