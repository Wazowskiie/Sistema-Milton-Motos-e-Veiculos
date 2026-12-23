import { supabase } from "./supabase";

export interface PecaEstoque {
  id: string;
  sku: string;
  nome: string;
  cat: string;
  marca: string;
  entrada: number;
  venda: number;
  margem: number;
  qtd: number;
  min: number;
  codigos: string[];
}

/**
 * Busca peças/produtos da empresa + estoque disponível, já no formato que a
 * tela de Estoque espera. Usa a view v_stock_availability (criada pelo
 * primo em 00000000000025_views.sql) para pegar o saldo, e junta com
 * products/categories/brands para nome, categoria e marca.
 */
export async function fetchPecasEstoque(companyId: string): Promise<PecaEstoque[]> {
  const { data: products, error: prodErr } = await supabase
    .from("products")
    .select("id, sku, name, price, current_cost, min_stock, category:categories(name), brand:brands(name), product_barcodes(code)")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .is("deleted_at", null);

  if (prodErr) throw prodErr;

  const { data: stock, error: stockErr } = await supabase
    .from("v_stock_availability")
    .select("product_id, on_hand")
    .eq("company_id", companyId);

  if (stockErr) throw stockErr;

  // Soma o saldo de todos os depósitos/filiais de cada produto.
  const stockByProduct = new Map<string, number>();
  for (const row of stock ?? []) {
    stockByProduct.set(row.product_id, (stockByProduct.get(row.product_id) ?? 0) + (row.on_hand ?? 0));
  }

  return (products ?? []).map((p: any) => {
    const entrada = Number(p.current_cost ?? 0);
    const venda = Number(p.price ?? 0);
    const margem = entrada > 0 ? Math.round(((venda - entrada) / entrada) * 100) : 0;
    return {
      id: p.id,
      sku: p.sku,
      nome: p.name,
      cat: p.category?.name ?? "—",
      marca: p.brand?.name ?? "—",
      entrada,
      venda,
      margem,
      qtd: stockByProduct.get(p.id) ?? 0,
      min: p.min_stock ?? 0,
      codigos: (p.product_barcodes ?? []).map((c: any) => c.code),
    };
  });
}

export async function deletePeca(id: string): Promise<void> {
  // Exclusão real. O banco recusa (erro de chave estrangeira) se o produto
  // já tiver venda, compra ou movimento de estoque vinculado — é uma
  // proteção do próprio schema, não um bug. Nesse caso, orientamos a
  // desativar em vez de excluir.
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error(
        "Este produto já tem venda, compra ou movimento de estoque vinculado, então não pode ser apagado — " +
        "o banco protege esse histórico. Use \"Desativar\" para tirá-lo de circulação sem perder o histórico."
      );
    }
    throw error;
  }
}

export async function deactivatePeca(id: string, motivo: string): Promise<void> {
  const { error } = await supabase.from("products").update({
    is_active: false, deactivation_reason: motivo, deactivated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw error;
}

export interface PecaDesativada {
  id: string; sku: string; nome: string; motivo: string | null; desativadoEm: string | null;
}

export async function fetchPecasDesativadas(companyId: string): Promise<PecaDesativada[]> {
  const { data, error } = await supabase
    .from("products")
    .select("id, sku, name, deactivation_reason, deactivated_at")
    .eq("company_id", companyId).eq("is_active", false).is("deleted_at", null)
    .order("deactivated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p: any) => ({ id: p.id, sku: p.sku, nome: p.name, motivo: p.deactivation_reason, desativadoEm: p.deactivated_at }));
}

export async function reativarPeca(id: string): Promise<void> {
  const { error } = await supabase.from("products").update({
    is_active: true, deactivation_reason: null, deactivated_at: null,
  }).eq("id", id);
  if (error) throw error;
}

/**
 * Mesma coisa que fetchPecasEstoque, mas filtrada por categoria (usado nas
 * telas de Capacetes e Acessórios, que são recortes da mesma lista de
 * produtos por categoria — não existem tabelas separadas pra isso no banco).
 */
export async function fetchPecasPorCategoria(companyId: string, categoriaNome: string): Promise<PecaEstoque[]> {
  const todas = await fetchPecasEstoque(companyId);
  return todas.filter(p => p.cat.toLowerCase() === categoriaNome.toLowerCase());
}