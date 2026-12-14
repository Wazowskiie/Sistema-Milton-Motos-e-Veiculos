-- 1) Valor do mecânico = mão de obra da OS: entra no total que o cliente paga
create or replace function private.recalculate_work_order_totals(p_work_order_id uuid)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare
  v_services numeric(15,2);
  v_parts    numeric(15,2);
begin
  select coalesce(sum(wos.total), 0) into v_services
  from public.work_order_services wos
  where wos.work_order_id = p_work_order_id and wos.status <> 'cancelled';

  select coalesce(sum(wop.total), 0) into v_parts
  from public.work_order_parts wop
  where wop.work_order_id = p_work_order_id and wop.status <> 'cancelled';

  update public.work_orders wo
  set services_total = v_services + coalesce(wo.mechanic_amount, 0),
      parts_total    = v_parts,
      final_amount   = greatest(v_services + coalesce(wo.mechanic_amount, 0) + v_parts - wo.discount_amount, 0)
  where wo.id = p_work_order_id;
end;
$function$;

create or replace function public.set_work_order_mechanic_amount(p_work_order_id uuid, p_amount numeric)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_wo public.work_orders;
begin
  select * into v_wo from public.work_orders wo where wo.id = p_work_order_id for update;
  if not found then raise exception 'OS inexistente' using errcode = '23503'; end if;
  perform private.assert_operation('workshop.manage', v_wo.company_id, v_wo.branch_id);
  if v_wo.status in ('cancelled', 'delivered') then raise exception 'OS já entregue ou cancelada' using errcode = '23514'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;
  update public.work_orders wo set mechanic_amount = round(p_amount, 2) where wo.id = p_work_order_id;
  perform private.recalculate_work_order_totals(p_work_order_id);
  return jsonb_build_object('work_order_id', p_work_order_id, 'mechanic_amount', round(p_amount, 2));
end;
$function$;

-- 2) Estoque de motos/carros do AutoGestão, para escolher na Nova OS.
--    Só o AutoGestão escreve (pela função abaixo); a oficina só lê.
create table if not exists public.autogestao_estoque (
  id          text primary key,
  company_id  uuid not null references public.companies(id) on delete cascade,
  tipo        text not null default 'moto',
  marca       text not null,
  modelo      text not null,
  versao      text,
  ano         integer,
  cor         text,
  placa       text,
  km          integer,
  chassi      text,
  situacao    text,
  updated_at  timestamptz not null default now()
);
create index if not exists autogestao_estoque_company_idx on public.autogestao_estoque (company_id);
alter table public.autogestao_estoque enable row level security;

drop policy if exists autogestao_estoque_select on public.autogestao_estoque;
create policy autogestao_estoque_select on public.autogestao_estoque for select to authenticated
  using (private.current_user_belongs_to_company(company_id) and private.current_user_has_permission('workshop.read', company_id));

revoke all on public.autogestao_estoque from anon, public;
grant select on public.autogestao_estoque to authenticated;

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

  insert into public.autogestao_estoque as e (id, company_id, tipo, marca, modelo, versao, ano, cor, placa, km, chassi, situacao, updated_at)
  select x->>'id', v_company, coalesce(x->>'type', 'moto'), coalesce(x->>'brand', ''), coalesce(x->>'model', ''), x->>'version',
         nullif(x->>'year', '')::integer, x->>'color', nullif(upper(regexp_replace(coalesce(x->>'plate', ''), '[^A-Za-z0-9]', '', 'g')), ''),
         nullif(x->>'km', '')::integer, x->>'chassis', x->>'status', now()
    from jsonb_array_elements(p_vehicles) x
   where coalesce(x->>'id', '') <> ''
  on conflict (id) do update set tipo = excluded.tipo, marca = excluded.marca, modelo = excluded.modelo, versao = excluded.versao,
     ano = excluded.ano, cor = excluded.cor, placa = excluded.placa, km = excluded.km, chassi = excluded.chassi,
     situacao = excluded.situacao, updated_at = now();

  select count(*) into v_count from public.autogestao_estoque e where e.company_id = v_company;
  return v_count;
end;
$function$;

revoke all on function public.autogestao_sync_estoque(jsonb) from public, anon, authenticated;
grant execute on function public.autogestao_sync_estoque(jsonb) to autogestao_leitura;
