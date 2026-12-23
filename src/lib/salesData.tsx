import { supabase } from "./supabase";
import { variantesCodigo } from "./codigoBarras";

export interface ProdutoBusca {
  id: string;
  sku: string;
  nome: string;
  preco: number;
  estoque: number;
  /** O termo buscado é exatamente o SKU ou o código de barras desta peça. */
  codigoExato: boolean;
}

export interface PaymentMethod {
  id: string;
  code: string; // cash | debit | credit | pix | store_credit ...
  name: string;
  allowsInstallments: boolean;
  allowsChange: boolean;
}

export interface OpenSession {
  id: string;
  cashRegisterId: string;
  openingAmount: number;
  openedAt: string;
}

export interface CashRegister {
  id: string;
  code: string;
  name: string;
}

/** Busca produtos por nome/SKU/código de barras já com saldo de estoque, para o PDV. */
export async function searchProdutos(companyId: string, branchId: string, term: string): Promise<ProdutoBusca[]> {
  let donos: string[] = [];
  if (/^\d{8,14}$/.test(term.trim())) {
    const { data: codigos, error: codErr } = await supabase
      .from("product_barcodes").select("product_id")
      .eq("company_id", companyId).in("code", variantesCodigo(term.trim()));
    if (codErr) throw codErr;
    donos = (codigos ?? []).map((c) => c.product_id);
  }

  const { data: products, error } = await supabase
    .from("products")
    .select("id, sku, name, price")
    .eq("company_id", companyId)
    .is("deleted_at", null)
    .or(`name.ilike.%${term}%,sku.ilike.%${term}%${donos.length ? `,id.in.(${donos.join(",")})` : ""}`)
    .limit(15);

  if (error) throw error;
  if (!products || products.length === 0) return [];

  const ids = products.map((p) => p.id);
  const { data: stock, error: stockErr } = await supabase
    .from("v_stock_availability")
    .select("product_id, on_hand")
    .eq("branch_id", branchId)
    .in("product_id", ids);
  if (stockErr) throw stockErr;

  const stockByProduct = new Map<string, number>();
  for (const row of stock ?? []) {
    stockByProduct.set(row.product_id, (stockByProduct.get(row.product_id) ?? 0) + (row.on_hand ?? 0));
  }

  return products.map((p) => ({
    id: p.id,
    sku: p.sku,
    nome: p.name,
    preco: Number(p.price),
    estoque: stockByProduct.get(p.id) ?? 0,
    codigoExato: donos.includes(p.id) || p.sku.toUpperCase() === term.trim().toUpperCase(),
  }));
}

export async function fetchPaymentMethods(companyId: string): Promise<PaymentMethod[]> {
  const { data, error } = await supabase
    .from("payment_methods")
    .select("id, code, name, allows_installments, allows_change")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw error;
  return (data ?? []).map((m) => ({
    id: m.id,
    code: m.code,
    name: m.name,
    allowsInstallments: m.allows_installments,
    allowsChange: m.allows_change,
  }));
}

export async function fetchCashRegisters(branchId: string): Promise<CashRegister[]> {
  const { data, error } = await supabase
    .from("cash_registers")
    .select("id, code, name")
    .eq("branch_id", branchId)
    .eq("status", "active");
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, code: r.code, name: r.name }));
}

/** Sessão de caixa já aberta para este caixa físico, se existir. */
export async function fetchOpenSession(cashRegisterId: string): Promise<OpenSession | null> {
  const { data, error } = await supabase
    .from("cash_sessions")
    .select("id, cash_register_id, opening_amount, opened_at")
    .eq("cash_register_id", cashRegisterId)
    .eq("status", "open")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    cashRegisterId: data.cash_register_id,
    openingAmount: Number(data.opening_amount),
    openedAt: data.opened_at,
  };
}

export async function openCashSession(cashRegisterId: string, openingAmount: number) {
  const { data, error } = await supabase.rpc("open_cash_session", {
    p_cash_register_id: cashRegisterId,
    p_opening_amount: openingAmount,
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
  return data;
}

export async function fetchDefaultWarehouse(branchId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("warehouses")
    .select("id")
    .eq("branch_id", branchId)
    .eq("is_default", true)
    .maybeSingle();
  if (error) throw error;
  return data?.id ?? null;
}

export interface FinalizeSaleItem {
  product_id: string;
  quantity: number;
  discount_amount?: number;
}
export interface FinalizeSalePayment {
  payment_method_id: string;
  amount: number;
  change_amount?: number;
  installments?: number;
}

export async function finalizeSale(params: {
  companyId: string;
  branchId: string;
  warehouseId: string;
  cashSessionId: string;
  customerId?: string | null;
  items: FinalizeSaleItem[];
  payments: FinalizeSalePayment[];
  discountAmount?: number;
}) {
  const payload = {
    company_id: params.companyId,
    branch_id: params.branchId,
    warehouse_id: params.warehouseId,
    cash_session_id: params.cashSessionId,
    channel: "pos",
    customer_id: params.customerId ?? null,
    discount_amount: params.discountAmount ?? 0,
    items: params.items,
    payments: params.payments,
  };

  const { data, error } = await supabase.rpc("finalize_sale", {
    p_payload: payload,
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
  return data as { sale_id: string; code: string; total: number; [k: string]: unknown };
}