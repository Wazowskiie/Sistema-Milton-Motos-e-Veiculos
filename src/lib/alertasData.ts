import { supabase } from "./supabase";

export interface AlertaItem {
  productId: string;
  sku: string;
  nome: string;
  atual: number;
  min: number;
  falta: number;
  nivel: "critico" | "baixo";
  ultimaVenda: string | null;
}

export async function fetchAlertas(companyId: string, branchId: string): Promise<AlertaItem[]> {
  const { data, error } = await supabase
    .from("v_stock_below_minimum")
    .select("product_id, sku, product_name, on_hand, min_stock, shortage, severity, products!inner(is_active)")
    .eq("company_id", companyId).eq("branch_id", branchId)
    .eq("products.is_active", true)
    .order("severity");
  if (error) throw error;

  const ids = (data ?? []).map((a: any) => a.product_id);
  const ultimaVendaPorProduto = new Map<string, string>();
  if (ids.length > 0) {
    const { data: vendas } = await supabase
      .from("sale_items")
      .select("product_id, sales(sold_at)")
      .in("product_id", ids)
      .order("sales(sold_at)", { ascending: false });
    for (const v of vendas ?? []) {
      const pid = (v as any).product_id;
      const data = (v as any).sales?.sold_at;
      if (data && !ultimaVendaPorProduto.has(pid)) ultimaVendaPorProduto.set(pid, data);
    }
  }

  return (data ?? []).map((a: any) => ({
    productId: a.product_id,
    sku: a.sku,
    nome: a.product_name,
    atual: Number(a.on_hand),
    min: Number(a.min_stock),
    falta: Number(a.shortage),
    nivel: a.severity === "zero" ? "critico" : "baixo",
    ultimaVenda: ultimaVendaPorProduto.get(a.product_id) ?? null,
  }));
}

export async function reporEstoque(companyId: string, branchId: string, warehouseId: string, productId: string, quantidade: number) {
  const { error } = await supabase.rpc("register_stock_movement", {
    p_payload: {
      company_id: companyId, branch_id: branchId, warehouse_id: warehouseId,
      product_id: productId, movement_type: "adjust_in", quantity: quantidade,
      notes: "Reposição via tela de Alertas",
    },
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}

export async function fetchContagemAlertas(companyId: string, branchId: string): Promise<number> {
  const { count, error } = await supabase
    .from("v_stock_below_minimum")
    .select("*, products!inner(is_active)", { count: "exact", head: true })
    .eq("company_id", companyId).eq("branch_id", branchId)
    .eq("products.is_active", true);
  if (error) throw error;
  return count ?? 0;
}