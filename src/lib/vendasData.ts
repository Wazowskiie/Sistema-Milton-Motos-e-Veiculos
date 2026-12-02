import { supabase } from "./supabase";

export interface VendaResumo {
  id: string;
  code: string;
  cliente: string | null;
  soldAt: string;
  status: string;
  total: number;
  formasPagamento: string[];
}

export interface VendaItem {
  id: string;
  descricao: string;
  quantidade: number;
  quantidadeDevolvida: number;
  precoUnitario: number;
  total: number;
}

export interface VendaDetalhe extends VendaResumo {
  itens: VendaItem[];
  vendedor: string | null;
  cashSessionId: string | null;
}

export interface FiltroVendas {
  dataInicio?: string; // yyyy-mm-dd
  dataFim?: string;
  status?: string;
  termo?: string; // busca por código ou nome do cliente
}

const STATUS_LABEL: Record<string, string> = {
  finalized: "Finalizada",
  cancelled: "Cancelada",
  partially_returned: "Devolução parcial",
  returned: "Devolvida",
};
export { STATUS_LABEL };

export async function fetchVendas(companyId: string, branchId: string, filtro: FiltroVendas = {}): Promise<VendaResumo[]> {
  let query = supabase
    .from("sales")
    .select("id, code, sold_at, status, total, customers(name), sale_payments(payment_methods(name))")
    .eq("company_id", companyId).eq("branch_id", branchId)
    .order("sold_at", { ascending: false })
    .limit(200);

  if (filtro.dataInicio) query = query.gte("sold_at", filtro.dataInicio);
  if (filtro.dataFim) query = query.lte("sold_at", filtro.dataFim + "T23:59:59");
  if (filtro.status) query = query.eq("status", filtro.status);
  if (filtro.termo) query = query.ilike("code", `%${filtro.termo}%`);

  const { data, error } = await query;
  if (error) throw error;

  return (data ?? []).map((v: any) => ({
    id: v.id,
    code: v.code,
    cliente: v.customers?.name ?? null,
    soldAt: v.sold_at,
    status: v.status,
    total: Number(v.total),
    formasPagamento: [...new Set((v.sale_payments ?? []).map((p: any) => p.payment_methods?.name).filter(Boolean))] as string[],
  }));
}

export async function fetchVendaDetalhe(saleId: string): Promise<VendaDetalhe> {
  const { data, error } = await supabase
    .from("sales")
    .select(`
      id, code, sold_at, status, total, salesperson_name, cash_session_id,
      customers(name),
      sale_items(id, description_snapshot, quantity, returned_quantity, unit_price, total),
      sale_payments(payment_methods(name))
    `)
    .eq("id", saleId)
    .single();
  if (error) throw error;

  const v: any = data;
  return {
    id: v.id,
    code: v.code,
    cliente: v.customers?.name ?? null,
    soldAt: v.sold_at,
    status: v.status,
    total: Number(v.total),
    formasPagamento: [...new Set((v.sale_payments ?? []).map((p: any) => p.payment_methods?.name).filter(Boolean))] as string[],
    vendedor: v.salesperson_name ?? null,
    cashSessionId: v.cash_session_id,
    itens: (v.sale_items ?? []).map((i: any) => ({
      id: i.id, descricao: i.description_snapshot, quantidade: Number(i.quantity),
      quantidadeDevolvida: Number(i.returned_quantity ?? 0),
      precoUnitario: Number(i.unit_price), total: Number(i.total),
    })),
  };
}

export async function cancelarVenda(saleId: string, motivo: string, reporEstoque: boolean): Promise<{ cashReversed: boolean }> {
  const { data, error } = await supabase.rpc("cancel_sale", {
    p_sale_id: saleId, p_reason: motivo, p_restock: reporEstoque,
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
  return { cashReversed: (data as any)?.cash_reversed ?? true };
}

export interface ItemDevolucao { saleItemId: string; quantidade: number; }

export async function registrarDevolucao(saleId: string, itens: ItemDevolucao[], motivo: string, cashSessionId: string | null): Promise<void> {
  const { error } = await supabase.rpc("register_sale_return", {
    p_payload: {
      sale_id: saleId,
      reason: motivo,
      cash_session_id: cashSessionId,
      refund_method: cashSessionId ? "cash" : undefined,
      items: itens.map(i => ({ sale_item_id: i.saleItemId, quantity: i.quantidade, restock: true })),
    },
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}