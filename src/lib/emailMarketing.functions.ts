import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const schema = z.object({
  campanha_id: z.string().uuid(),
  modo: z.enum(["teste", "lote"]),
  email_teste: z.string().trim().email().max(255).optional(),
  filtro: z.object({ lista: z.string().max(200).optional(), grupos: z.array(z.string().max(200)).max(500).optional() }).optional(),
  limite: z.number().int().min(1).max(200).optional(),
});

export const enviarCampanhaEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => schema.parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context as { userId: string };
    const { executarEnvio } = await import("./emailMarketing.server");
    return executarEnvio(userId, data);
  });
