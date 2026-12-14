-- OS editável: peças e serviços com valor digitado por quem opera, e valor do mecânico.

-- 1) Valor que a loja paga ao mecânico pela OS (não entra no total do cliente)
alter table public.work_orders add column if not exists mechanic_amount numeric(15,2) not null default 0;

-- 2) Peça na OS: o preço vem do que o operador digitou (unit_price); sem ele, usa o do catálogo
create or replace function public.add_work_order_part(p_payload jsonb, p_idempotency_key text default null::text)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_wo       public.work_orders;
  v_product  public.products;
  v_variant  public.product_variants;
  v_quantity numeric := (p_payload ->> 'quantity')::numeric;
  v_price    numeric(18,6);
  v_reservation jsonb;
  v_part_id  uuid;
begin
  select * into v_wo from public.work_orders wo where wo.id = (p_payload ->> 'work_order_id')::uuid for update;
  if not found then raise exception 'Ordem de serviço inexistente' using errcode = '23503'; end if;
  perform private.assert_operation('workshop.manage', v_wo.company_id, v_wo.branch_id);
  if v_wo.status in ('completed', 'delivered', 'cancelled') then
    raise exception 'OS % está % e não aceita novas peças', v_wo.code, v_wo.status using errcode = '23514';
  end if;
  if v_quantity is null or v_quantity <= 0 then raise exception 'Quantidade inválida' using errcode = '23514'; end if;

  select * into v_product from public.products p where p.id = (p_payload ->> 'product_id')::uuid and p.company_id = v_wo.company_id;
  if not found then raise exception 'Produto inexistente nesta empresa' using errcode = '23503'; end if;
  if (p_payload ->> 'variant_id') is not null then
    select * into v_variant from public.product_variants pv where pv.id = (p_payload ->> 'variant_id')::uuid;
  end if;

  v_price := coalesce((p_payload ->> 'unit_price')::numeric, v_variant.price, nullif(v_product.promo_price, 0), v_product.price);
  if v_price < 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;

  v_reservation := public.reserve_stock(jsonb_build_object(
    'company_id', v_wo.company_id, 'branch_id', v_wo.branch_id, 'warehouse_id', v_wo.warehouse_id,
    'product_id', v_product.id, 'variant_id', v_variant.id, 'quantity', v_quantity,
    'source_document', 'work_order', 'source_id', v_wo.id), p_idempotency_key);

  insert into public.work_order_parts (work_order_id, product_id, variant_id, reservation_id, description_snapshot,
    quantity, unit_price, unit_cost_snapshot, discount_amount, total, status)
  values (v_wo.id, v_product.id, v_variant.id, (v_reservation ->> 'reservation_id')::uuid,
    v_product.name || coalesce(' - ' || v_variant.name, ''), v_quantity, v_price,
    coalesce(v_variant.cost, v_product.current_cost),
    coalesce((p_payload ->> 'discount_amount')::numeric, 0),
    round(v_quantity * v_price - coalesce((p_payload ->> 'discount_amount')::numeric, 0), 2), 'reserved')
  returning id into v_part_id;

  perform private.recalculate_work_order_totals(v_wo.id);
  return jsonb_build_object('work_order_part_id', v_part_id, 'reservation_id', v_reservation ->> 'reservation_id', 'status', 'reserved');
end;
$function$;

-- 3) Editar quantidade/valor de uma peça (refaz a reserva se a quantidade mudar)
create or replace function public.update_work_order_part(p_part_id uuid, p_quantity numeric, p_unit_price numeric)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_part public.work_order_parts;
  v_wo   public.work_orders;
  v_res  jsonb;
  v_res_id uuid;
begin
  select * into v_part from public.work_order_parts wop where wop.id = p_part_id for update;
  if not found then raise exception 'Peça não encontrada na OS' using errcode = '23503'; end if;
  select * into v_wo from public.work_orders wo where wo.id = v_part.work_order_id for update;
  perform private.assert_operation('workshop.manage', v_wo.company_id, v_wo.branch_id);
  if v_wo.status in ('completed', 'delivered', 'cancelled') or v_part.status <> 'reserved' then
    raise exception 'Esta peça não pode mais ser alterada (OS %)', v_wo.code using errcode = '23514';
  end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Quantidade inválida' using errcode = '23514'; end if;
  if p_unit_price is null or p_unit_price < 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;

  v_res_id := v_part.reservation_id;
  if p_quantity <> v_part.quantity then
    if v_part.reservation_id is not null then perform public.release_stock_reservation(v_part.reservation_id, null); end if;
    v_res := public.reserve_stock(jsonb_build_object(
      'company_id', v_wo.company_id, 'branch_id', v_wo.branch_id, 'warehouse_id', v_wo.warehouse_id,
      'product_id', v_part.product_id, 'variant_id', v_part.variant_id, 'quantity', p_quantity,
      'source_document', 'work_order', 'source_id', v_wo.id), null);
    v_res_id := (v_res ->> 'reservation_id')::uuid;
  end if;

  update public.work_order_parts wop
  set quantity = p_quantity, unit_price = p_unit_price, reservation_id = v_res_id,
      total = round(p_quantity * p_unit_price - wop.discount_amount, 2), updated_at = now()
  where wop.id = p_part_id;
  perform private.recalculate_work_order_totals(v_wo.id);
  return jsonb_build_object('work_order_part_id', p_part_id);
end;
$function$;

-- 4) Tirar uma peça da OS (volta para o estoque)
create or replace function public.remove_work_order_part(p_part_id uuid)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_part public.work_order_parts;
  v_wo   public.work_orders;
begin
  select * into v_part from public.work_order_parts wop where wop.id = p_part_id for update;
  if not found then raise exception 'Peça não encontrada na OS' using errcode = '23503'; end if;
  select * into v_wo from public.work_orders wo where wo.id = v_part.work_order_id for update;
  perform private.assert_operation('workshop.manage', v_wo.company_id, v_wo.branch_id);
  if v_wo.status in ('completed', 'delivered', 'cancelled') or v_part.status not in ('reserved', 'planned') then
    raise exception 'Esta peça não pode mais ser retirada (OS %)', v_wo.code using errcode = '23514';
  end if;
  if v_part.status = 'reserved' and v_part.reservation_id is not null then
    perform public.release_stock_reservation(v_part.reservation_id, null);
  end if;
  update public.work_order_parts wop set status = 'cancelled', updated_at = now() where wop.id = p_part_id;
  perform private.recalculate_work_order_totals(v_wo.id);
  return jsonb_build_object('work_order_part_id', p_part_id, 'status', 'cancelled');
end;
$function$;

-- 5) Serviço da OS: incluir (p_service_id nulo) ou editar, com valor digitado
create or replace function public.save_work_order_service(p_work_order_id uuid, p_service_id uuid, p_description text, p_quantity numeric, p_unit_price numeric)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_wo public.work_orders;
  v_id uuid := p_service_id;
begin
  select * into v_wo from public.work_orders wo where wo.id = p_work_order_id for update;
  if not found then raise exception 'OS inexistente' using errcode = '23503'; end if;
  perform private.assert_operation('workshop.manage', v_wo.company_id, v_wo.branch_id);
  if v_wo.status in ('completed', 'delivered', 'cancelled') then
    raise exception 'OS % está % e não aceita mudanças nos serviços', v_wo.code, v_wo.status using errcode = '23514';
  end if;
  if coalesce(trim(p_description), '') = '' then raise exception 'Informe o serviço' using errcode = '23514'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'Quantidade inválida' using errcode = '23514'; end if;
  if p_unit_price is null or p_unit_price < 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;

  if v_id is null then
    insert into public.work_order_services (work_order_id, description_snapshot, quantity, unit_price, total)
    values (p_work_order_id, trim(p_description), p_quantity, p_unit_price, round(p_quantity * p_unit_price, 2))
    returning id into v_id;
  else
    update public.work_order_services wos
    set description_snapshot = trim(p_description), quantity = p_quantity, unit_price = p_unit_price,
        total = round(p_quantity * p_unit_price - wos.discount_amount, 2), updated_at = now()
    where wos.id = v_id and wos.work_order_id = p_work_order_id;
    if not found then raise exception 'Serviço não encontrado na OS' using errcode = '23503'; end if;
  end if;
  perform private.recalculate_work_order_totals(p_work_order_id);
  return jsonb_build_object('work_order_service_id', v_id);
end;
$function$;

create or replace function public.remove_work_order_service(p_service_id uuid)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_wo public.work_orders;
  v_wo_id uuid;
begin
  select wos.work_order_id into v_wo_id from public.work_order_services wos where wos.id = p_service_id;
  if not found then raise exception 'Serviço não encontrado na OS' using errcode = '23503'; end if;
  select * into v_wo from public.work_orders wo where wo.id = v_wo_id for update;
  perform private.assert_operation('workshop.manage', v_wo.company_id, v_wo.branch_id);
  if v_wo.status in ('completed', 'delivered', 'cancelled') then
    raise exception 'OS % está % e não aceita mudanças nos serviços', v_wo.code, v_wo.status using errcode = '23514';
  end if;
  update public.work_order_services wos set status = 'cancelled', updated_at = now() where wos.id = p_service_id;
  perform private.recalculate_work_order_totals(v_wo_id);
  return jsonb_build_object('work_order_service_id', p_service_id, 'status', 'cancelled');
end;
$function$;

-- 6) Valor do mecânico: pode ser informado até a OS ser entregue (não mexe no total do cliente)
create or replace function public.set_work_order_mechanic_amount(p_work_order_id uuid, p_amount numeric)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_wo public.work_orders;
begin
  select * into v_wo from public.work_orders wo where wo.id = p_work_order_id for update;
  if not found then raise exception 'OS inexistente' using errcode = '23503'; end if;
  perform private.assert_operation('workshop.manage', v_wo.company_id, v_wo.branch_id);
  if v_wo.status = 'cancelled' then raise exception 'OS cancelada' using errcode = '23514'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'Valor inválido' using errcode = '23514'; end if;
  update public.work_orders wo set mechanic_amount = round(p_amount, 2) where wo.id = p_work_order_id;
  return jsonb_build_object('work_order_id', p_work_order_id, 'mechanic_amount', round(p_amount, 2));
end;
$function$;

revoke all on function public.update_work_order_part(uuid, numeric, numeric) from public, anon;
revoke all on function public.remove_work_order_part(uuid) from public, anon;
revoke all on function public.save_work_order_service(uuid, uuid, text, numeric, numeric) from public, anon;
revoke all on function public.remove_work_order_service(uuid) from public, anon;
revoke all on function public.set_work_order_mechanic_amount(uuid, numeric) from public, anon;
grant execute on function public.update_work_order_part(uuid, numeric, numeric) to authenticated;
grant execute on function public.remove_work_order_part(uuid) to authenticated;
grant execute on function public.save_work_order_service(uuid, uuid, text, numeric, numeric) to authenticated;
grant execute on function public.remove_work_order_service(uuid) to authenticated;
grant execute on function public.set_work_order_mechanic_amount(uuid, numeric) to authenticated;
