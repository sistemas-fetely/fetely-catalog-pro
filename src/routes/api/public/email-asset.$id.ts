import { createFileRoute } from "@tanstack/react-router";

const UUID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(\.[a-z0-9]{2,5})?$/i;

export const Route = createFileRoute("/api/public/email-asset/$id")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const m = UUID.exec(params.id);
        if (!m) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await (supabaseAdmin as any).from("email_assets").select("mime,dados_base64").eq("id", m[1]).maybeSingle();
        if (!data) return new Response("Not found", { status: 404 });
        const bytes = Uint8Array.from(atob(data.dados_base64), (c) => c.charCodeAt(0));
        return new Response(bytes, { headers: { "Content-Type": data.mime, "Cache-Control": "public, max-age=31536000, immutable" } });
      },
    },
  },
});
