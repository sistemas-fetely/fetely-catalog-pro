CREATE TABLE public.email_campanhas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  assunto text NOT NULL DEFAULT '',
  preheader text,
  remetente_nome text NOT NULL DEFAULT 'Fetély',
  remetente_email text NOT NULL DEFAULT 'novidades@notify.fetelycorp.com.br',
  reply_to text,
  html text NOT NULL DEFAULT '',
  link_destino text,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','enviando','pausada','concluida')),
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_campanhas TO authenticated;
GRANT ALL ON public.email_campanhas TO service_role;
ALTER TABLE public.email_campanhas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin gerencia campanhas" ON public.email_campanhas FOR ALL TO authenticated
  USING ((select public.is_admin_or_master((select auth.uid())))) WITH CHECK ((select public.is_admin_or_master((select auth.uid()))));

CREATE TABLE public.email_destinatarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campanha_id uuid NOT NULL REFERENCES public.email_campanhas(id) ON DELETE CASCADE,
  email text NOT NULL CHECK (email = lower(email)),
  nome text, lista text, grupo text, cidade text, uf text, segmento text,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviando','enviado','entregue','falhou','bounce','spam','descadastrado','suprimido')),
  resend_id text, erro text,
  enviado_em timestamptz, entregue_em timestamptz,
  primeira_abertura_em timestamptz, ultima_abertura_em timestamptz, aberturas int NOT NULL DEFAULT 0,
  primeiro_clique_em timestamptz, cliques int NOT NULL DEFAULT 0,
  bounce_em timestamptz, descadastro_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campanha_id, email)
);
CREATE INDEX email_destinatarios_status_idx ON public.email_destinatarios (campanha_id, status);
CREATE INDEX email_destinatarios_status2_idx ON public.email_destinatarios (status);
CREATE INDEX email_destinatarios_resend_idx ON public.email_destinatarios (resend_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.email_destinatarios TO authenticated;
GRANT ALL ON public.email_destinatarios TO service_role;
ALTER TABLE public.email_destinatarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin gerencia destinatarios" ON public.email_destinatarios FOR ALL TO authenticated
  USING ((select public.is_admin_or_master((select auth.uid())))) WITH CHECK ((select public.is_admin_or_master((select auth.uid()))));

CREATE TABLE public.email_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destinatario_id uuid REFERENCES public.email_destinatarios(id) ON DELETE CASCADE,
  campanha_id uuid REFERENCES public.email_campanhas(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('enviado','entregue','abertura','clique','bounce','spam','descadastro','falha','atraso')),
  detalhe jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_eventos_dest_idx ON public.email_eventos (destinatario_id);
CREATE INDEX email_eventos_camp_idx ON public.email_eventos (campanha_id, created_at desc);
GRANT SELECT ON public.email_eventos TO authenticated;
GRANT ALL ON public.email_eventos TO service_role;
ALTER TABLE public.email_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin le eventos" ON public.email_eventos FOR SELECT TO authenticated
  USING ((select public.is_admin_or_master((select auth.uid()))));

CREATE TABLE public.email_descadastros (
  email text PRIMARY KEY CHECK (email = lower(email)),
  motivo text NOT NULL CHECK (motivo IN ('descadastro','bounce','spam')),
  campanha_id uuid REFERENCES public.email_campanhas(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_descadastros_camp_idx ON public.email_descadastros (campanha_id);
GRANT SELECT ON public.email_descadastros TO authenticated;
GRANT ALL ON public.email_descadastros TO service_role;
ALTER TABLE public.email_descadastros ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin le descadastros" ON public.email_descadastros FOR SELECT TO authenticated
  USING ((select public.is_admin_or_master((select auth.uid()))));

CREATE POLICY "email-assets leitura publica" ON storage.objects FOR SELECT TO public USING (bucket_id = 'email-assets');
CREATE POLICY "email-assets upload admin" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'email-assets' AND (select public.is_admin_or_master((select auth.uid()))));
CREATE POLICY "email-assets delete admin" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'email-assets' AND (select public.is_admin_or_master((select auth.uid()))));

INSERT INTO public.email_campanhas (nome, assunto, preheader, remetente_nome, remetente_email, reply_to, html, link_destino, status)
VALUES ('Black + Natal 2026: último dia', 'Último dia: até 25% + 20% de crédito para repor no Natal',
 'Até 25% de desconto + 20% de crédito para repor no Natal e Réveillon. Pedidos até hoje, 30/11.',
 'Fetély', 'novidades@notify.fetelycorp.com.br', NULL, '', NULL, 'rascunho');