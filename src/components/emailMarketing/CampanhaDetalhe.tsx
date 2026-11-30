import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { STATUS_CAMPANHA, listarDestinatarios, type Campanha } from "./data";
import { AbaConteudo } from "./AbaConteudo";
import { AbaDestinatarios } from "./AbaDestinatarios";
import { AbaDisparo } from "./AbaDisparo";
import { AbaResultados } from "./AbaResultados";

export function CampanhaDetalhe({ campanhaId }: { campanhaId: string }) {
  const campanha = useQuery({
    queryKey: ["email-campanha", campanhaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("email_campanhas").select("*").eq("id", campanhaId).maybeSingle();
      if (error) throw error;
      return data as Campanha | null;
    },
  });
  const c = campanha.data;
  const recente = (ts: string | null | undefined) => !!ts && Date.now() - new Date(ts).getTime() < 48 * 3600e3;
  const dests = useQuery({
    queryKey: ["email-destinatarios", campanhaId],
    queryFn: () => listarDestinatarios(campanhaId),
    refetchInterval: (q) => {
      const rows = q.state.data ?? [];
      const ativo = c?.status === "enviando" || rows.some((d) => recente(d.enviado_em));
      return ativo ? 30_000 : false;
    },
  });

  if (campanha.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (campanha.error) return <div className="text-destructive">{(campanha.error as Error).message}</div>;
  if (!c) return <div className="text-text-secondary">Campanha não encontrada.</div>;

  return (
    <div>
      <div className="flex items-center gap-3 mb-4 min-w-0">
        <h1 className="font-display text-2xl truncate min-w-0">{c.nome}</h1>
        <Badge variant="outline" className="shrink-0">{STATUS_CAMPANHA[c.status] ?? c.status}</Badge>
      </div>
      <Tabs defaultValue="conteudo">
        <TabsList className="mb-4 flex-wrap h-auto">
          <TabsTrigger value="conteudo">Conteúdo</TabsTrigger>
          <TabsTrigger value="destinatarios">Destinatários</TabsTrigger>
          <TabsTrigger value="disparo">Disparo</TabsTrigger>
          <TabsTrigger value="resultados">Resultados</TabsTrigger>
        </TabsList>
        <TabsContent value="conteudo"><AbaConteudo campanha={c} /></TabsContent>
        <TabsContent value="destinatarios"><AbaDestinatarios campanhaId={c.id} dests={dests.data ?? []} loading={dests.isLoading} /></TabsContent>
        <TabsContent value="disparo"><AbaDisparo campanha={c} dests={dests.data ?? []} /></TabsContent>
        <TabsContent value="resultados"><AbaResultados campanha={c} dests={dests.data ?? []} loading={dests.isLoading} /></TabsContent>
      </Tabs>
    </div>
  );
}
