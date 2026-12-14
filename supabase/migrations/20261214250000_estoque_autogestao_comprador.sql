-- Comprador da moto vendida com telefone e CPF: a Nova OS cadastra o cliente sozinha
alter table public.autogestao_estoque add column if not exists cliente_telefone text,
  add column if not exists cliente_documento text;

create or replace function public.autogestao_sync_estoque(p_vehicles jsonb)
 returns integer language plpgsql security definer set search_path to ''
as $function$
declare
  v_company uuid;
  v_count integer;
begin
  if jsonb_typeof(p_vehicles) <> 'array' then raise exception 'Lista inválida' using errcode = '22023'; end if;
  select c.id into v_company from public.companies c order by c.created_at limit 1;
  if v_company is null then return 0; end if;

  delete from public.autogestao_estoque e
   where e.company_id = v_company
     and e.id not in (select x->>'id' from jsonb_array_elements(p_vehicles) x);

  insert into public.autogestao_estoque as e (id, company_id, tipo, marca, modelo, versao, ano, cor, placa, km, chassi, situacao, cliente, cliente_telefone, cliente_documento, updated_at)
  select x->>'id', v_company, coalesce(x->>'type', 'moto'), coalesce(x->>'brand', ''), coalesce(x->>'model', ''), x->>'version',
         nullif(x->>'year', '')::integer, x->>'color', nullif(upper(regexp_replace(coalesce(x->>'plate', ''), '[^A-Za-z0-9]', '', 'g')), ''),
         nullif(x->>'km', '')::integer, x->>'chassis', x->>'status', nullif(x->>'customerName', ''), nullif(x->>'customerPhone', ''), nullif(x->>'customerDocument', ''), now()
    from jsonb_array_elements(p_vehicles) x
   where coalesce(x->>'id', '') <> ''
  on conflict (id) do update set tipo = excluded.tipo, marca = excluded.marca, modelo = excluded.modelo, versao = excluded.versao,
     ano = excluded.ano, cor = excluded.cor, placa = excluded.placa, km = excluded.km, chassi = excluded.chassi,
     situacao = excluded.situacao, cliente = excluded.cliente,
     cliente_telefone = excluded.cliente_telefone, cliente_documento = excluded.cliente_documento, updated_at = now();

  select count(*) into v_count from public.autogestao_estoque e where e.company_id = v_company;
  return v_count;
end;
$function$;

revoke all on function public.autogestao_sync_estoque(jsonb) from public, anon, authenticated;
grant execute on function public.autogestao_sync_estoque(jsonb) to autogestao_leitura;
