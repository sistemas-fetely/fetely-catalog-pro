ALTER TABLE public.preco_canal_parametro
  DROP CONSTRAINT preco_canal_parametro_base_check;

ALTER TABLE public.preco_canal_parametro
  ADD CONSTRAINT preco_canal_parametro_base_check
  CHECK (base IN ('varejo', 'site'));

ALTER TABLE public.preco_canal_parametro_historico
  ADD COLUMN base_anterior text,
  ADD COLUMN base_novo text;

CREATE OR REPLACE FUNCTION public.fn_preco_canal_parametro_hist()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
begin
  if tg_op = 'INSERT'
    or new.percentual is distinct from old.percentual
    or new.base is distinct from old.base then
    insert into preco_canal_parametro_historico(
      slug,
      percentual_anterior,
      percentual_novo,
      base_anterior,
      base_novo,
      alterado_por_id,
      alterado_por_nome
    )
    values (
      new.slug,
      case when tg_op = 'UPDATE' then old.percentual end,
      new.percentual,
      case when tg_op = 'UPDATE' then old.base end,
      new.base,
      new.atualizado_por_id,
      new.atualizado_por_nome
    );
  end if;
  return new;
end
$function$;

UPDATE public.preco_canal_parametro
SET
  base = 'site',
  percentual = CASE slug
    WHEN 'ml_classico' THEN 7
    WHEN 'ml_premium' THEN 12
  END,
  atualizado_em = now(),
  atualizado_por_nome = 'Flavio'
WHERE slug IN ('ml_classico', 'ml_premium');

COMMENT ON COLUMN public.preco_canal_parametro_historico.base_anterior IS 'Base de cálculo antes da alteração: varejo ou site.';
COMMENT ON COLUMN public.preco_canal_parametro_historico.base_novo IS 'Base de cálculo depois da alteração: varejo ou site.';