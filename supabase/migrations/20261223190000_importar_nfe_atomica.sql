-- Importação de NF-e em uma única transação: ou entra a nota inteira, ou não entra nada.

-- 1) receive_purchase: cada item precisa da própria chave de idempotência.
--    Antes todos usavam a mesma, e ux_sm_idempotency recusava compras com 2+ itens.
create or replace function public.receive_purchase(p_purchase_id uuid, p_idempotency_key text default null::text)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_purchase public.purchases;
  v_item     record;
  v_cached   jsonb;
  v_result   jsonb;
begin
  select * into v_purchase from public.purchases pu where pu.id = p_purchase_id for update;
  if not found then
    raise exception 'Compra inexistente' using errcode = '23503';
  end if;

  perform private.assert_operation('purchases.receive', v_purchase.company_id, v_purchase.branch_id);

  v_cached := private.check_idempotency(
    'receive_purchase', p_idempotency_key, v_purchase.company_id,
    jsonb_build_object('purchase_id', p_purchase_id)
  );
  if v_cached is not null then
    return v_cached;
  end if;

  if v_purchase.status = 'posted' then
    return jsonb_build_object('purchase_id', p_purchase_id, 'status', 'posted', 'note', 'Compra já lançada.');
  end if;
  if v_purchase.status = 'cancelled' then
    raise exception 'Compra cancelada não pode ser lançada' using errcode = '23514';
  end if;

  for v_item in
    select * from public.purchase_items pi where pi.purchase_id = p_purchase_id order by pi.line_number
  loop
    perform private.apply_stock_movement(
      v_purchase.company_id, v_purchase.branch_id, v_purchase.warehouse_id,
      v_item.product_id, v_item.variant_id, v_item.lot_id, null,
      'purchase_in', v_item.quantity, coalesce(nullif(v_item.landed_unit_cost, 0), v_item.unit_cost),
      'purchase', p_purchase_id, 'Compra ' || coalesce(v_purchase.document_number, p_purchase_id::text),
      p_idempotency_key || ':' || v_item.line_number, null
    );

    -- Custo corrente = último custo de entrada. É o sistema que altera, não o usuário.
    perform set_config('app.internal_operation', 'on', true);
    update public.products p
    set current_cost = coalesce(nullif(v_item.landed_unit_cost, 0), v_item.unit_cost)
    where p.id = v_item.product_id;
    perform set_config('app.internal_operation', '', true);
  end loop;

  update public.purchases pu set status = 'posted' where pu.id = p_purchase_id;

  perform private.write_audit_log(
    'rpc', 'purchases', p_purchase_id, v_purchase.company_id, v_purchase.branch_id,
    jsonb_build_object('status', v_purchase.status), jsonb_build_object('status', 'posted')
  );

  v_result := jsonb_build_object('purchase_id', p_purchase_id, 'status', 'posted');
  perform private.store_idempotency('receive_purchase', p_idempotency_key, v_purchase.company_id, v_result);
  return v_result;
end;
$function$;

-- 2) Importa a nota: fornecedor, produtos (com NCM/CEST/código de barras), compra e estoque.
create or replace function public.import_nfe(p_payload jsonb)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare
  v_company    uuid := (p_payload ->> 'company_id')::uuid;
  v_branch     uuid := (p_payload ->> 'branch_id')::uuid;
  v_warehouse  uuid := (p_payload ->> 'warehouse_id')::uuid;
  v_key        text := p_payload ->> 'access_key';
  v_tax_id     text := nullif(regexp_replace(coalesce(p_payload ->> 'issuer_tax_id', ''), '\D', '', 'g'), '');
  v_person     text;
  v_uid        uuid;
  v_supplier   uuid;
  v_import     uuid;
  v_purchase   uuid;
  v_item       jsonb;
  v_line       integer := 0;
  v_product    uuid;
  v_sku        text;
  v_prefix     text;
  v_seq        integer;
  v_ncm        text;
  v_cest       text;
  v_code       text;
  v_gtin       text;
  v_owner      record;
  v_created    uuid[] := '{}';
begin
  v_uid := private.assert_operation('nfe_import.manage', v_company, v_branch);
  perform private.assert_operation('purchases.create', v_company, v_branch);

  if v_key is null or v_key !~ '^[0-9]{44}$' then
    raise exception 'O XML não tem uma chave de acesso válida (44 números)' using errcode = '23514';
  end if;
  if jsonb_typeof(p_payload -> 'items') is distinct from 'array' or jsonb_array_length(p_payload -> 'items') = 0 then
    raise exception 'Nota sem itens' using errcode = '23514';
  end if;
  if not exists (select 1 from public.warehouses w where w.id = v_warehouse and w.branch_id = v_branch) then
    raise exception 'Depósito não pertence à filial' using errcode = '42501';
  end if;

  -- Uma importação por vez na empresa: evita SKU repetido entre dois usuários.
  perform pg_advisory_xact_lock(hashtextextended('import_nfe:' || v_company::text, 0));

  if exists (select 1 from public.nfe_imports ni where ni.access_key = v_key)
     or exists (select 1 from public.purchases pu where pu.company_id = v_company and pu.access_key = v_key) then
    raise exception 'Esta nota já foi importada' using errcode = '23505';
  end if;

  -- Fornecedor
  v_person := case when length(v_tax_id) = 11 then 'individual' else 'company' end;
  if v_tax_id is not null then
    select s.id into v_supplier from public.suppliers s
    where s.company_id = v_company and s.tax_id = v_tax_id and s.deleted_at is null;
  end if;
  if v_supplier is null then
    perform private.assert_operation('suppliers.manage', v_company, null);
    insert into public.suppliers (company_id, person_type, legal_name, tax_id, created_by)
    values (v_company, v_person, coalesce(nullif(p_payload ->> 'issuer_name', ''), 'Fornecedor sem nome'), v_tax_id, v_uid)
    returning id into v_supplier;
  end if;

  insert into public.nfe_imports (company_id, branch_id, supplier_id, access_key, document_number, document_series,
    issuer_tax_id, issuer_name, issued_at, entered_at, total_products, total_document, status, created_by, created_by_name)
  values (v_company, v_branch, v_supplier, v_key, p_payload ->> 'number', p_payload ->> 'series',
    v_tax_id, p_payload ->> 'issuer_name', (p_payload ->> 'issued_at')::timestamptz, current_date,
    (p_payload ->> 'products_total')::numeric, (p_payload ->> 'total')::numeric, 'parsed', v_uid, private.current_user_name())
  returning id into v_import;

  insert into public.purchases (company_id, branch_id, supplier_id, warehouse_id, document_number, document_series,
    document_model, access_key, issued_at, products_total, total, status, created_by, created_by_name)
  values (v_company, v_branch, v_supplier, v_warehouse, p_payload ->> 'number', p_payload ->> 'series', '55', v_key,
    left(p_payload ->> 'issued_at', 10)::date, (p_payload ->> 'products_total')::numeric,
    (p_payload ->> 'total')::numeric, 'draft', v_uid, private.current_user_name())
  returning id into v_purchase;

  for v_item in select value from jsonb_array_elements(p_payload -> 'items') with ordinality as t(value, n) order by n
  loop
    v_line    := v_line + 1;
    v_product := (v_item ->> 'product_id')::uuid;
    v_sku     := nullif(trim(v_item ->> 'sku'), '');
    v_ncm     := case when v_item ->> 'ncm' ~ '^[0-9]{8}$' and v_item ->> 'ncm' <> '00000000' then v_item ->> 'ncm' end;
    v_cest    := case when v_item ->> 'cest' ~ '^[0-9]{7}$' then v_item ->> 'cest' end;
    v_code    := nullif(trim(v_item ->> 'barcode'), '');
    v_gtin    := case when v_code ~ '^([0-9]{8}|[0-9]{12,14})$' then v_code end;

    if v_code is not null and length(v_code) not between 4 and 48 then
      raise exception 'Código de barras inválido no item % (%)', v_line, v_code using errcode = '23514';
    end if;

    if v_ncm is not null then
      insert into public.ncm_codes (code, description) values (v_ncm, 'NCM ' || v_ncm || ' (importado de NF-e)')
      on conflict (code) do nothing;
    end if;
    if v_cest is not null then
      insert into public.cest_codes (code, ncm_code, description) values (v_cest, v_ncm, 'CEST ' || v_cest || ' (importado de NF-e)')
      on conflict (code) do nothing;
    end if;

    -- O código de barras já é de alguma peça?
    if v_code is not null then
      select p.id, p.name, p.sku into v_owner
      from public.product_barcodes pb join public.products p on p.id = pb.product_id
      where pb.company_id = v_company and pb.code = v_code;
      if found and v_owner.id is distinct from v_product then
        if v_product is null and v_owner.id = any (v_created) then
          v_product := v_owner.id;  -- mesma peça repetida em outra linha da nota
        else
          raise exception 'O código de barras % já é da peça % (%). Vincule o item % a ela.',
            v_code, v_owner.name, v_owner.sku, v_line using errcode = '23505';
        end if;
      end if;
    end if;

    if v_product is not null then
      update public.products p
      set ncm_code = coalesce(p.ncm_code, v_ncm), cest_code = coalesce(p.cest_code, v_cest), gtin = coalesce(p.gtin, v_gtin)
      where p.id = v_product and p.company_id = v_company and p.deleted_at is null
      returning p.sku into v_sku;
      if not found then
        raise exception 'Produto vinculado ao item % não existe', v_line using errcode = '23503';
      end if;
    else
      perform private.assert_operation('products.create', v_company, null);
      if v_sku is null or exists (select 1 from public.products p where p.company_id = v_company and p.sku = v_sku) then
        v_prefix := rpad(upper(left(regexp_replace(v_item ->> 'description', '[^A-Za-zÀ-ú]', '', 'g'), 3)), 3, 'X');
        select coalesce(max(substring(p.sku from '-([0-9]{1,8})$')::integer), 0) into v_seq
        from public.products p where p.company_id = v_company and p.sku ~ ('^' || v_prefix || '-[0-9]{1,8}$');
        v_sku := v_prefix || '-' || lpad((v_seq + 1)::text, greatest(4, length((v_seq + 1)::text)), '0');
      end if;
      insert into public.products (company_id, sku, name, category_id, commercial_unit_id, current_cost, price,
        gtin, ncm_code, cest_code, created_by)
      values (v_company, v_sku, v_item ->> 'description', (v_item ->> 'category_id')::uuid, (p_payload ->> 'unit_id')::uuid,
        (v_item ->> 'unit_cost')::numeric, coalesce((v_item ->> 'price')::numeric, 0), v_gtin, v_ncm, v_cest, v_uid)
      returning id into v_product;
      v_created := v_created || v_product;
    end if;

    if v_code is not null then
      insert into public.product_barcodes (company_id, product_id, code, code_type, is_primary)
      values (v_company, v_product, v_code,
        case when v_gtin is null then 'INTERNAL' else
          case length(v_gtin) when 8 then 'EAN8' when 12 then 'UPC' when 13 then 'EAN13' else 'DUN14' end end,
        not exists (select 1 from public.product_barcodes pb where pb.product_id = v_product))
      on conflict (company_id, code) do nothing;
    end if;

    insert into public.nfe_import_items (import_id, item_number, supplier_product_code, description, ncm, cest, cfop,
      unit, gtin, quantity, unit_value, total_value)
    values (v_import, v_line, v_item ->> 'supplier_code', v_item ->> 'description', v_item ->> 'ncm', v_item ->> 'cest',
      v_item ->> 'cfop', v_item ->> 'unit', v_gtin, (v_item ->> 'quantity')::numeric,
      (v_item ->> 'unit_cost')::numeric, (v_item ->> 'total')::numeric);

    insert into public.purchase_items (purchase_id, line_number, product_id, sku_snapshot, description_snapshot,
      unit_snapshot, ncm_snapshot, cfop_snapshot, quantity, unit_cost, total, landed_unit_cost)
    values (v_purchase, v_line, v_product, v_sku, v_item ->> 'description', v_item ->> 'unit', v_item ->> 'ncm',
      v_item ->> 'cfop', (v_item ->> 'quantity')::numeric, (v_item ->> 'unit_cost')::numeric,
      (v_item ->> 'total')::numeric, (v_item ->> 'unit_cost')::numeric);
  end loop;

  perform public.receive_purchase(v_purchase, null);
  update public.nfe_imports ni set purchase_id = v_purchase, status = 'posted' where ni.id = v_import;

  return jsonb_build_object('import_id', v_import, 'purchase_id', v_purchase, 'items', v_line,
    'created_products', coalesce(array_length(v_created, 1), 0));
end;
$function$;

revoke all on function public.import_nfe(jsonb) from public, anon;
grant execute on function public.import_nfe(jsonb) to authenticated, service_role;
