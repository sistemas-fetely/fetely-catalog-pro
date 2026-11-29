ALTER TABLE public.product_prices ADD COLUMN IF NOT EXISTS preco_site numeric;
ALTER TABLE public.product_price_history ADD COLUMN IF NOT EXISTS preco_site_anterior numeric;
ALTER TABLE public.product_price_history ADD COLUMN IF NOT EXISTS preco_site_novo numeric;

UPDATE public.product_prices pp SET preco_site = p.preco_site
  FROM public.products p WHERE p.id = pp.product_id AND pp.ativo = true AND pp.preco_site IS NULL;

-- Vigência sem preco_site informado herda o valor atual do produto (0 = sem preço site)
CREATE OR REPLACE FUNCTION public.close_previous_price_vigencia()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.preco_site IS NULL THEN
    SELECT preco_site INTO NEW.preco_site FROM public.products WHERE id = NEW.product_id;
  END IF;
  IF NEW.ativo IS TRUE THEN
    UPDATE public.product_prices
       SET ativo = false,
           vigencia_fim = COALESCE(vigencia_fim, now())
     WHERE product_id = NEW.product_id
       AND ativo = true
       AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);
  END IF;
  IF NEW.vigencia_inicio IS NULL THEN
    NEW.vigencia_inicio := now();
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.sync_price_and_history()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_old_atacado numeric;
  v_old_varejo  numeric;
  v_old_site    numeric;
  v_new_site    numeric;
  v_sku text;
  v_nome text;
  v_user_id uuid;
  v_user_nome text;
BEGIN
  SELECT preco_atacado, preco_varejo, preco_site
    INTO v_old_atacado, v_old_varejo, v_old_site
  FROM public.product_prices
  WHERE product_id = NEW.product_id
    AND id <> NEW.id
  ORDER BY vigencia_inicio DESC
  LIMIT 1;

  v_new_site := NULLIF(NEW.preco_site, 0);

  SELECT sku, nome_comercial INTO v_sku, v_nome
  FROM public.products WHERE id = NEW.product_id;

  v_user_id := COALESCE(NEW.criado_por_id, auth.uid());
  v_user_nome := COALESCE(NEW.criado_por_nome,
    (SELECT nome_completo FROM public.profiles WHERE id = v_user_id));

  UPDATE public.products
     SET preco_atacado = NEW.preco_atacado,
         preco_varejo  = NEW.preco_varejo,
         preco_site    = v_new_site,
         updated_at    = now()
   WHERE id = NEW.product_id
     AND (preco_atacado IS DISTINCT FROM NEW.preco_atacado
       OR preco_varejo  IS DISTINCT FROM NEW.preco_varejo
       OR preco_site    IS DISTINCT FROM v_new_site);

  INSERT INTO public.product_price_history(
    product_id, sku, nome_comercial,
    preco_atacado_anterior, preco_varejo_anterior,
    preco_atacado_novo, preco_varejo_novo,
    variacao_atacado_percent, variacao_varejo_percent,
    preco_site_anterior, preco_site_novo,
    acao, alterado_por_id, alterado_por_nome, observacao
  ) VALUES (
    NEW.product_id, v_sku, v_nome,
    v_old_atacado, v_old_varejo,
    NEW.preco_atacado, NEW.preco_varejo,
    CASE WHEN COALESCE(v_old_atacado,0) = 0 THEN NULL
         ELSE ROUND(((NEW.preco_atacado - v_old_atacado) / v_old_atacado * 100)::numeric, 2) END,
    CASE WHEN COALESCE(v_old_varejo,0) = 0 THEN NULL
         ELSE ROUND(((NEW.preco_varejo - v_old_varejo) / v_old_varejo * 100)::numeric, 2) END,
    NULLIF(v_old_site, 0), v_new_site,
    CASE WHEN v_old_atacado IS NULL THEN 'create' ELSE 'update' END,
    v_user_id, v_user_nome, NEW.observacao
  );

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.route_product_price_to_prices_table()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_active_atacado numeric;
  v_active_varejo  numeric;
  v_active_site    numeric;
  v_user_id uuid;
  v_user_nome text;
BEGIN
  SELECT preco_atacado, preco_varejo, NULLIF(preco_site, 0)
    INTO v_active_atacado, v_active_varejo, v_active_site
  FROM public.product_prices
  WHERE product_id = NEW.id AND ativo = true
  ORDER BY vigencia_inicio DESC LIMIT 1;

  IF (NEW.preco_atacado IS DISTINCT FROM COALESCE(v_active_atacado, OLD.preco_atacado)
     OR NEW.preco_varejo IS DISTINCT FROM COALESCE(v_active_varejo, OLD.preco_varejo)
     OR (NEW.preco_site IS DISTINCT FROM OLD.preco_site
         AND NULLIF(NEW.preco_site, 0) IS DISTINCT FROM v_active_site))
  THEN
    v_user_id := auth.uid();
    SELECT nome_completo INTO v_user_nome FROM public.profiles WHERE id = v_user_id;

    INSERT INTO public.product_prices(
      product_id, preco_atacado, preco_varejo, preco_site,
      ativo, vigencia_inicio,
      criado_por_id, criado_por_nome
    ) VALUES (
      NEW.id, NEW.preco_atacado, NEW.preco_varejo, COALESCE(NEW.preco_site, 0),
      true, now(),
      v_user_id, v_user_nome
    );
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_products_route_price ON public.products;
CREATE TRIGGER trg_products_route_price AFTER UPDATE OF preco_atacado, preco_varejo, preco_site ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.route_product_price_to_prices_table();