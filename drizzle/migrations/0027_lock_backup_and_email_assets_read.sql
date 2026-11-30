ALTER TABLE public.backup_apagar_02241_20261127 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.backup_apagar_02241_20261127 FROM anon, authenticated;
DROP POLICY IF EXISTS "email-assets leitura publica" ON storage.objects;
CREATE POLICY "email-assets leitura admin" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'email-assets' AND (select public.is_admin_or_master((select auth.uid()))));