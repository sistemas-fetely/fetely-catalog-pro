import { createFileRoute } from "@tanstack/react-router";

const GIF_B64 = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FALLBACK = "https://fetely.com.br";

const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Fetély</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#EFE6DD;color:#64202B;font-family:Georgia,'Times New Roman',serif;text-align:center;padding:24px;box-sizing:border-box">
<div><div style="font-size:28px;letter-spacing:6px;margin-bottom:28px">FETÉLY</div><p style="font-size:22px;line-height:1.5;margin:0;max-width:480px">Pronto. Você não vai mais receber e-mails da Fetély.</p></div></body></html>`;

function gif() {
  const bytes = Uint8Array.from(atob(GIF_B64), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0" } });
}
const redirect = (url: string) => new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });

async function handle(request: Request) {
  const url = new URL(request.url);
  const t = url.searchParams.get("t") ?? "";
  const a = url.searchParams.get("a") ?? "";
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const agora = new Date().toISOString();
    let d: any = null;
    if (UUID.test(t)) {
      const { data } = await db.from("email_destinatarios")
        .select("id,campanha_id,email,aberturas,cliques,primeira_abertura_em,primeiro_clique_em").eq("token", t).maybeSingle();
      d = data;
    }
    const ua = request.headers.get("user-agent");
    if (a === "o") {
      if (d) {
        await db.from("email_destinatarios").update({ aberturas: (d.aberturas ?? 0) + 1, primeira_abertura_em: d.primeira_abertura_em ?? agora, ultima_abertura_em: agora }).eq("id", d.id);
        await db.from("email_eventos").insert({ destinatario_id: d.id, campanha_id: d.campanha_id, tipo: "abertura", detalhe: { ua } });
      }
      return gif();
    }
    if (a === "c") {
      if (!d) return redirect(FALLBACK);
      const { data: c } = await db.from("email_campanhas").select("link_destino").eq("id", d.campanha_id).maybeSingle();
      const patch: Record<string, unknown> = { cliques: (d.cliques ?? 0) + 1, primeiro_clique_em: d.primeiro_clique_em ?? agora };
      if (!d.primeira_abertura_em) {
        Object.assign(patch, { primeira_abertura_em: agora, ultima_abertura_em: agora, aberturas: (d.aberturas ?? 0) + 1 });
        await db.from("email_eventos").insert({ destinatario_id: d.id, campanha_id: d.campanha_id, tipo: "abertura", detalhe: { via: "clique" } });
      }
      await db.from("email_destinatarios").update(patch).eq("id", d.id);
      await db.from("email_eventos").insert({ destinatario_id: d.id, campanha_id: d.campanha_id, tipo: "clique", detalhe: { ua } });
      const destino = c?.link_destino && /^https?:\/\//i.test(c.link_destino) ? c.link_destino : FALLBACK;
      return redirect(destino);
    }
    if (a === "u") {
      if (d) {
        await db.from("email_destinatarios").update({ status: "descadastrado", descadastro_em: agora }).eq("id", d.id);
        await db.from("email_descadastros").upsert({ email: d.email, motivo: "descadastro", campanha_id: d.campanha_id }, { onConflict: "email", ignoreDuplicates: true });
        await db.from("email_eventos").insert({ destinatario_id: d.id, campanha_id: d.campanha_id, tipo: "descadastro", detalhe: { metodo: request.method } });
      }
      return new Response(PAGINA, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
  } catch (e) {
    console.error("[email-track]", e);
  }
  return a === "o" ? gif() : redirect(FALLBACK);
}

export const Route = createFileRoute("/api/public/email-track")({
  server: { handlers: { GET: ({ request }) => handle(request), POST: ({ request }) => handle(request) } },
});
