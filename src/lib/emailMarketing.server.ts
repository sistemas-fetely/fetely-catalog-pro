import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { bloqueioCampanha, personalizarHtml, TRACK_BASE_URL } from "./emailMarketing";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Tabelas novas ainda podem não constar do client tipado em todos os ambientes.
const db = supabaseAdmin as any;

async function enviarResend(payload: Record<string, unknown>, idemKey?: string): Promise<{ id: string }> {
  const key = process.env["RESEND_API_KEY"];
  if (!key) throw new Error("RESEND_API_KEY não configurado");
  for (let t = 0; t < 5; t++) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(idemKey ? { "Idempotency-Key": idemKey } : {}) },
      body: JSON.stringify(payload),
    });
    if (res.status === 429) {
      await sleep(Math.max(1, Number(res.headers.get("retry-after") ?? "1")) * 1000);
      continue;
    }
    const text = await res.text();
    if (!res.ok) throw new Error(`Resend [${res.status}]: ${text}`);
    return JSON.parse(text);
  }
  throw new Error("Resend: limite de envio excedido após várias tentativas");
}

type Input = {
  campanha_id: string; modo: "teste" | "lote"; email_teste?: string;
  filtro?: { lista?: string; grupos?: string[] }; limite?: number;
};

export async function executarEnvio(userId: string, data: Input) {
  const { data: ok } = await supabaseAdmin.rpc("is_admin_or_master", { _user_id: userId });
  if (!ok) throw new Error("Apenas admin/master pode disparar campanhas.");

  const { data: c, error: ce } = await db.from("email_campanhas").select("*").eq("id", data.campanha_id).maybeSingle();
  if (ce) throw new Error(ce.message);
  if (!c) throw new Error("Campanha não encontrada.");
  const bloqueio = bloqueioCampanha(c);
  if (bloqueio) throw new Error(bloqueio);

  const from = `${c.remetente_nome} <${c.remetente_email}>`;
  const payload = (to: string, html: string, subject: string, token: string) => ({
    from, to: [to], subject, html,
    ...(c.reply_to ? { reply_to: c.reply_to } : {}),
    headers: { "List-Unsubscribe": `<${TRACK_BASE_URL}?t=${token}&a=u>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  });

  if (data.modo === "teste") {
    if (!data.email_teste) throw new Error("Informe o e-mail de teste.");
    const tk = crypto.randomUUID();
    const r = await enviarResend(payload(data.email_teste.toLowerCase(), personalizarHtml(c.html, tk, "Teste"), `[TESTE] ${c.assunto}`, tk));
    return { enviados: 1, falhas: 0, suprimidos: 0, restantes: 0, resend_id: r.id };
  }

  const filtro = data.filtro ?? {};
  const aplicar = (q: any) => {
    if (filtro.lista) q = q.eq("lista", filtro.lista);
    if (filtro.grupos?.length) q = q.in("grupo", filtro.grupos);
    return q;
  };
  // Libera reservas presas (>10 min sem resend_id) de chamadas interrompidas; a Idempotency-Key evita duplicidade.
  await db.from("email_destinatarios").update({ status: "pendente", reservado_em: null })
    .eq("campanha_id", c.id).eq("status", "enviando").is("resend_id", null)
    .or(`reservado_em.is.null,reservado_em.lt.${new Date(Date.now() - 10 * 60_000).toISOString()}`);
  const { data: dests, error: de } = await aplicar(
    db.from("email_destinatarios").select("id,email,nome,token").eq("campanha_id", c.id).eq("status", "pendente"),
  ).order("created_at").limit(data.limite ?? 100);
  if (de) throw new Error(de.message);

  if (c.status !== "enviando") await db.from("email_campanhas").update({ status: "enviando", updated_at: new Date().toISOString() }).eq("id", c.id);

  const lista = (dests ?? []) as { id: string; email: string; nome: string | null; token: string }[];
  const sup = new Set<string>();
  if (lista.length) {
    const { data: s } = await db.from("email_descadastros").select("email").in("email", lista.map((d) => d.email));
    (s ?? []).forEach((x: { email: string }) => sup.add(x.email));
  }

  let enviados = 0, falhas = 0, suprimidos = 0;
  for (const d of lista) {
    if (sup.has(d.email)) {
      await db.from("email_destinatarios").update({ status: "suprimido" }).eq("id", d.id).eq("status", "pendente");
      suprimidos++;
      continue;
    }
    // Reserva atômica pendente → enviando: só uma chamada envia para esta pessoa.
    const { data: lock } = await db.from("email_destinatarios").update({ status: "enviando", reservado_em: new Date().toISOString() }).eq("id", d.id).eq("status", "pendente").select("id");
    if (!lock?.length) continue;
    const t0 = Date.now();
    try {
      const r = await enviarResend(payload(d.email, personalizarHtml(c.html, d.token, d.nome), c.assunto, d.token), `${c.id}:${d.id}`);
      await db.from("email_destinatarios").update({ status: "enviado", resend_id: r.id, enviado_em: new Date().toISOString(), erro: null }).eq("id", d.id);
      await db.from("email_eventos").insert({ destinatario_id: d.id, campanha_id: c.id, tipo: "enviado", detalhe: { resend_id: r.id } });
      enviados++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db.from("email_destinatarios").update({ status: "falhou", erro: msg.slice(0, 1000) }).eq("id", d.id);
      await db.from("email_eventos").insert({ destinatario_id: d.id, campanha_id: c.id, tipo: "falha", detalhe: { erro: msg } });
      falhas++;
    }
    const dt = Date.now() - t0;
    if (dt < 550) await sleep(550 - dt); // no máx. 2 req/s
  }

  const { count: restantes } = await aplicar(
    db.from("email_destinatarios").select("id", { count: "exact", head: true }).eq("campanha_id", c.id).eq("status", "pendente"),
  );
  const { count: pendTotal } = await db.from("email_destinatarios").select("id", { count: "exact", head: true }).eq("campanha_id", c.id).eq("status", "pendente");
  if (!pendTotal) await db.from("email_campanhas").update({ status: "concluida", updated_at: new Date().toISOString() }).eq("id", c.id);

  return { enviados, falhas, suprimidos, restantes: restantes ?? 0 };
}
