import { supabase } from "./supabase";

export interface VendaDia { dia: string; valor: number; }
export interface VendaRecente { id: string; produto: string; qtd: number; valor: number; pg: string; }
export interface TopProduto { nome: string; vendas: number; }
export interface AlertaEstoque { nome: string; atual: number; min: number; }

export interface DashboardData {
  totalEstoque: number;
  vendasHoje: number;
  vendasOntem: number;
  alertasCount: number;
  alertasCriticos: number;
  vendas7dias: VendaDia[];
  totalVendas7dias: number;
  topProdutos: TopProduto[];
  ultimasVendas: VendaRecente[];
  alertas: AlertaEstoque[];
}

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export async function fetchDashboard(companyId: string, branchId: string): Promise<DashboardData> {
  const hoje = new Date();
  const seteDiasAtras = new Date(hoje);
  seteDiasAtras.setDate(hoje.getDate() - 6);
  seteDiasAtras.setHours(0, 0, 0, 0);

  const [
    { count: totalEstoque },
    { data: vendasPeriodo, error: vpErr },
    { data: topProdutosRaw, error: tpErr },
    { data: stockBelow, error: sbErr },
    { data: ultimasVendasRaw, error: uvErr },
  ] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true })
      .eq("company_id", companyId).eq("is_active", true).is("deleted_at", null),
    supabase.from("v_sales_by_period").select("sale_date, net_amount")
      .eq("company_id", companyId).eq("branch_id", branchId)
      .gte("sale_date", seteDiasAtras.toISOString().slice(0, 10)),
    supabase.from("v_top_selling_products").select("product_name, quantity_sold")
      .eq("company_id", companyId).eq("branch_id", branchId)
      .order("quantity_sold", { ascending: false }).limit(5),
    supabase.from("v_stock_below_minimum").select("product_id, product_name, on_hand, min_stock")
      .eq("company_id", companyId).eq("branch_id", branchId),
    supabase.from("sales")
      .select("id, code, total, sold_at, sale_items(quantity, description_snapshot), sale_payments(amount, payment_methods(name))")
      .eq("company_id", companyId).eq("branch_id", branchId)
      .eq("status", "finalized")
      .order("sold_at", { ascending: false }).limit(5),
  ]);

  if (vpErr) throw vpErr;
  if (tpErr) throw tpErr;
  if (sbErr) throw sbErr;
  if (uvErr) throw uvErr;

  // Monta os últimos 7 dias, preenchendo com zero os dias sem venda.
  const porDia = new Map<string, number>();
  for (const row of vendasPeriodo ?? []) {
    porDia.set(row.sale_date, Number(row.net_amount));
  }
  const vendas7dias: VendaDia[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(hoje);
    d.setDate(hoje.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    vendas7dias.push({ dia: DIAS[d.getDay()], valor: porDia.get(iso) ?? 0 });
  }
  const totalVendas7dias = vendas7dias.reduce((s, v) => s + v.valor, 0);

  const hojeIso = hoje.toISOString().slice(0, 10);
  const ontem = new Date(hoje); ontem.setDate(hoje.getDate() - 1);
  const ontemIso = ontem.toISOString().slice(0, 10);
  const vendasHoje = porDia.get(hojeIso) ?? 0;
  const vendasOntem = porDia.get(ontemIso) ?? 0;

  const topProdutos: TopProduto[] = (topProdutosRaw ?? []).map((p: any) => ({
    nome: p.product_name, vendas: Number(p.quantity_sold),
  }));

  const alertas: AlertaEstoque[] = (stockBelow ?? []).map((a: any) => ({
    nome: a.product_name, atual: Number(a.on_hand), min: Number(a.min_stock),
  }));

  const ultimasVendas: VendaRecente[] = (ultimasVendasRaw ?? []).map((v: any) => {
    const primeiroItem = v.sale_items?.[0];
    const qtdTotal = (v.sale_items ?? []).reduce((s: number, it: any) => s + Number(it.quantity), 0);
    const primeiroPg = v.sale_payments?.[0]?.payment_methods?.name ?? "—";
    const produtoLabel = (v.sale_items ?? []).length > 1
      ? `${primeiroItem?.description_snapshot ?? "Item"} +${(v.sale_items ?? []).length - 1}`
      : (primeiroItem?.description_snapshot ?? "—");
    return { id: v.code, produto: produtoLabel, qtd: qtdTotal, valor: Number(v.total), pg: primeiroPg };
  });

  return {
    totalEstoque: totalEstoque ?? 0,
    vendasHoje,
    vendasOntem,
    alertasCount: alertas.length,
    alertasCriticos: alertas.filter(a => a.atual === 0).length,
    vendas7dias,
    totalVendas7dias,
    topProdutos,
    ultimasVendas,
    alertas,
  };
}