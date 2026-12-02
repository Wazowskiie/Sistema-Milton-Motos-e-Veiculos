import { supabase } from "./supabase";

export interface PontoVenda { mes: string; valor: number; }
export interface MargemCategoria { cat: string; margem: number; }
export interface ProdutoVendido { nome: string; qtd: number; }
export interface FatiaCategoria { name: string; value: number; }
export interface ProdutoParado { nome: string; diasSemVenda: number; estoque: number; }
export interface ValorCategoria { cat: string; valor: number; }

function rangeParaPeriodo(periodo: string): { inicio: Date; fim: Date } {
  const fim = new Date();
  const inicio = new Date();
  if (periodo === "hoje") inicio.setHours(0, 0, 0, 0);
  else if (periodo === "semana") inicio.setDate(fim.getDate() - 6);
  else if (periodo === "mes") inicio.setDate(fim.getDate() - 29);
  else if (periodo === "trimestre") inicio.setMonth(fim.getMonth() - 3);
  else inicio.setFullYear(fim.getFullYear() - 1);
  return { inicio, fim };
}

export async function fetchVendasPorPeriodo(companyId: string, branchId: string, periodo: string): Promise<{ pontos: PontoVenda[]; total: number }> {
  const { inicio, fim } = rangeParaPeriodo(periodo);
  const { data, error } = await supabase
    .from("v_sales_by_period")
    .select("sale_date, net_amount")
    .eq("company_id", companyId).eq("branch_id", branchId)
    .gte("sale_date", inicio.toISOString().slice(0, 10))
    .lte("sale_date", fim.toISOString().slice(0, 10))
    .order("sale_date");
  if (error) throw error;

  const diasNoRange = Math.round((fim.getTime() - inicio.getTime()) / 86400000);
  const bucketMensal = diasNoRange > 31;

  const mapa = new Map<string, number>();
  for (const row of data ?? []) {
    const chave = bucketMensal ? String(row.sale_date).slice(0, 7) : String(row.sale_date);
    mapa.set(chave, (mapa.get(chave) ?? 0) + Number(row.net_amount));
  }
  const pontos = [...mapa.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([chave, valor]) => ({
    mes: bucketMensal
      ? new Date(chave + "-02").toLocaleDateString("pt-BR", { month: "short" })
      : new Date(chave + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
    valor,
  }));
  return { pontos, total: pontos.reduce((s, p) => s + p.valor, 0) };
}

/** Margem e mix de vendas por categoria, no período — não existe view pronta
 *  pra isso, então agrega a partir dos itens de venda. */
export async function fetchMargemEMix(companyId: string, branchId: string, periodo: string): Promise<{ margem: MargemCategoria[]; mix: FatiaCategoria[] }> {
  const { inicio, fim } = rangeParaPeriodo(periodo);
  const { data, error } = await supabase
    .from("sale_items")
    .select("quantity, total, unit_cost_snapshot, product:products(category:categories(name)), sales!inner(sold_at, status, company_id, branch_id)")
    .eq("sales.company_id", companyId).eq("sales.branch_id", branchId)
    .in("sales.status", ["finalized", "partially_returned"])
    .gte("sales.sold_at", inicio.toISOString())
    .lte("sales.sold_at", fim.toISOString());
  if (error) throw error;

  const porCategoria = new Map<string, { receita: number; custo: number }>();
  for (const item of (data ?? []) as any[]) {
    const cat = item.product?.category?.name ?? "Sem categoria";
    const cur = porCategoria.get(cat) ?? { receita: 0, custo: 0 };
    cur.receita += Number(item.total);
    cur.custo += Number(item.quantity) * Number(item.unit_cost_snapshot);
    porCategoria.set(cat, cur);
  }
  const receitaTotal = [...porCategoria.values()].reduce((s, v) => s + v.receita, 0);

  const margem = [...porCategoria.entries()].map(([cat, v]) => ({
    cat, margem: v.custo > 0 ? Math.round(((v.receita - v.custo) / v.custo) * 100) : 0,
  }));
  const mix = [...porCategoria.entries()].map(([name, v]) => ({
    name, value: receitaTotal > 0 ? Math.round((v.receita / receitaTotal) * 100) : 0,
  }));
  return { margem, mix };
}

export async function fetchMaisVendidos(companyId: string, branchId: string, periodo: string): Promise<ProdutoVendido[]> {
  const { inicio, fim } = rangeParaPeriodo(periodo);
  const { data, error } = await supabase
    .from("sale_items")
    .select("quantity, description_snapshot, sales!inner(sold_at, status, company_id, branch_id)")
    .eq("sales.company_id", companyId).eq("sales.branch_id", branchId)
    .in("sales.status", ["finalized", "partially_returned"])
    .gte("sales.sold_at", inicio.toISOString())
    .lte("sales.sold_at", fim.toISOString());
  if (error) throw error;

  const porProduto = new Map<string, number>();
  for (const item of (data ?? []) as any[]) {
    porProduto.set(item.description_snapshot, (porProduto.get(item.description_snapshot) ?? 0) + Number(item.quantity));
  }
  return [...porProduto.entries()]
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([nome, qtd]) => ({ nome, qtd }));
}

export async function fetchProdutosParados(companyId: string, branchId: string): Promise<ProdutoParado[]> {
  const { data, error } = await supabase
    .from("v_stagnant_products")
    .select("product_id, product_name, days_without_sale, on_hand, products!inner(is_active)")
    .eq("company_id", companyId).eq("branch_id", branchId)
    .eq("products.is_active", true);
  if (error) throw error;

  // A view traz uma linha por depósito — soma por produto pra não duplicar na tela.
  const porProduto = new Map<string, { nome: string; estoque: number; dias: number | null }>();
  for (const row of (data ?? []) as any[]) {
    const atual = porProduto.get(row.product_id) ?? { nome: row.product_name, estoque: 0, dias: row.days_without_sale };
    atual.estoque += Number(row.on_hand);
    // Mantém o maior número de dias parado entre os depósitos (o pior caso).
    if (row.days_without_sale === null || (atual.dias !== null && row.days_without_sale > atual.dias)) {
      atual.dias = row.days_without_sale;
    }
    porProduto.set(row.product_id, atual);
  }

  return [...porProduto.values()]
    .sort((a, b) => (b.dias ?? 999) - (a.dias ?? 999))
    .slice(0, 10)
    .map(p => ({ nome: p.nome, diasSemVenda: p.dias ?? 999, estoque: p.estoque }));
}

export async function fetchValorInventarioPorCategoria(companyId: string): Promise<{ itens: ValorCategoria[]; total: number }> {
  const { data, error } = await supabase
    .from("v_stock_availability")
    .select("product_id, on_hand, products!inner(current_cost, is_active, categories(name))")
    .eq("company_id", companyId)
    .eq("products.is_active", true);
  if (error) throw error;

  const porCategoria = new Map<string, number>();
  for (const row of (data ?? []) as any[]) {
    const cat = row.products?.categories?.name ?? "Sem categoria";
    const valor = Number(row.on_hand) * Number(row.products?.current_cost ?? 0);
    porCategoria.set(cat, (porCategoria.get(cat) ?? 0) + valor);
  }
  const itens = [...porCategoria.entries()].map(([cat, valor]) => ({ cat, valor })).sort((a, b) => b.valor - a.valor);
  return { itens, total: itens.reduce((s, i) => s + i.valor, 0) };
}

/** Baixa qualquer lista de objetos como CSV — usado nos botões de exportar. */
export function baixarCSV(nomeArquivo: string, linhas: Record<string, string | number>[]) {
  if (linhas.length === 0) return;
  const colunas = Object.keys(linhas[0]);
  const csv = [colunas.join(";"), ...linhas.map(l => colunas.map(c => l[c]).join(";"))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `${nomeArquivo}.csv`; a.click();
  URL.revokeObjectURL(url);
}