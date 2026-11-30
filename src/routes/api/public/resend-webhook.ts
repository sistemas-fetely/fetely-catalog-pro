import { createFileRoute } from "@tanstack/react-router";
import { verificarSvix } from "@/lib/emailMarketing";

export const Route = createFileRoute("/api/public/resend-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.text();
        const secret = process.env["RESEND_WEBHOOK_SECRET"];
        if (!secret) return Response.json({ ok: true, ignorado: "secret não configurado" });
        const ok = await verificarSvix(secret, request.headers.get("svix-id") ?? "", request.headers.get("svix-timestamp") ?? "", request.headers.get("svix-signature") ?? "", body);
        if (!ok) return new Response("assinatura inválida", { status: 401 });

        let ev: any;
        try { ev = JSON.parse(body); } catch { return new Response("json inválido", { status: 400 }); }
        const resendId = ev?.data?.email_id;
        if (typeof resendId !== "string") return Response.json({ ok: true });

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;
        const { data: d } = await db.from("email_destinatarios").select("id,campanha_id,email,status").eq("resend_id", resendId).maybeSingle();
        if (!d) return Response.json({ ok: true });
        const quando = typeof ev.created_at === "string" ? ev.created_at : new Date().toISOString();
        const evento = (tipo: string) => db.from("email_eventos").insert({ destinatario_id: d.id, campanha_id: d.campanha_id, tipo, detalhe: ev.data ?? null });
        const suprimir = (motivo: string) => db.from("email_descadastros").upsert({ email: d.email, motivo, campanha_id: d.campanha_id }, { onConflict: "email", ignoreDuplicates: true });

        switch (ev.type) {
          case "email.delivered":
            if (d.status === "enviado" || d.status === "falhou") await db.from("email_destinatarios").update({ status: "entregue", entregue_em: quando }).eq("id", d.id);
            else await db.from("email_destinatarios").update({ entregue_em: quando }).eq("id", d.id);
            await evento("entregue");
            break;
          case "email.bounced":
            await db.from("email_destinatarios").update({ status: "bounce", bounce_em: quando, erro: ev.data?.bounce?.message ?? null }).eq("id", d.id);
            await suprimir("bounce");
            await evento("bounce");
            break;
          case "email.complained":
            await db.from("email_destinatarios").update({ status: "spam" }).eq("id", d.id);
            await suprimir("spam");
            await evento("spam");
            break;
          case "email.delivery_delayed":
            await evento("atraso");
            break;
        }
        return Response.json({ ok: true });
      },
    },
  },
});
