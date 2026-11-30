CREATE TABLE public.email_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  mime text NOT NULL,
  tamanho integer NOT NULL,
  dados_base64 text NOT NULL,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.email_assets TO authenticated;
GRANT ALL ON public.email_assets TO service_role;
ALTER TABLE public.email_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "email_assets select admin" ON public.email_assets FOR SELECT TO authenticated USING ((select public.is_admin_or_master((select auth.uid()))));
CREATE POLICY "email_assets insert admin" ON public.email_assets FOR INSERT TO authenticated WITH CHECK ((select public.is_admin_or_master((select auth.uid()))) AND tamanho <= 614400 AND mime IN ('image/jpeg','image/png','image/gif','image/webp'));
CREATE POLICY "email_assets delete admin" ON public.email_assets FOR DELETE TO authenticated USING ((select public.is_admin_or_master((select auth.uid()))));
CREATE INDEX email_assets_created_idx ON public.email_assets (created_at DESC);
ALTER TABLE public.email_destinatarios ADD COLUMN reservado_em timestamptz;
DROP POLICY IF EXISTS "email-assets leitura admin" ON storage.objects;
DROP POLICY IF EXISTS "email-assets upload admin" ON storage.objects;
DROP POLICY IF EXISTS "email-assets delete admin" ON storage.objects;