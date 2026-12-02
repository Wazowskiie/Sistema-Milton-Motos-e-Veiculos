import { supabase } from "./supabase";

export interface Cliente {
  id: string;
  nome: string;
  cpfCnpj: string | null;
  telefone: string | null;
  ultimaCompra: string | null;
  totalGasto: number;
  fidelidade: string | null;
  saldoFiado: number;
  ativo: boolean;
}

export interface CompraCliente {
  data: string;
  itens: string;
  valor: number;
  pg: string;
}

export interface LoyaltyTier { id: string; name: string; }

export async function fetchLoyaltyTiers(companyId: string): Promise<LoyaltyTier[]> {
  const { data, error } = await supabase
    .from("loyalty_tiers")
    .select("id, name")
    .eq("company_id", companyId)
    .eq("status", "active")
    .order("sort_order");
  if (error) throw error;
  return data ?? [];
}

export async function fetchClientes(companyId: string): Promise<Cliente[]> {
  const [{ data: customers, error: cErr }, { data: summary, error: sErr }, { data: balance, error: bErr }] = await Promise.all([
    supabase.from("customers")
      .select("id, name, tax_id, phone, mobile_phone, status, loyalty_tiers(name)")
      .eq("company_id", companyId).is("deleted_at", null).order("name"),
    supabase.from("v_customer_purchase_summary").select("customer_id, total_spent, last_purchase_at").eq("company_id", companyId),
    supabase.from("v_customer_balance").select("customer_id, used_credit").eq("company_id", companyId),
  ]);
  if (cErr) throw cErr;
  if (sErr) throw sErr;
  if (bErr) throw bErr;

  const summaryMap = new Map((summary ?? []).map((s: any) => [s.customer_id, s]));
  const balanceMap = new Map((balance ?? []).map((b: any) => [b.customer_id, b]));

  return (customers ?? []).map((c: any) => {
    const s = summaryMap.get(c.id);
    const b = balanceMap.get(c.id);
    return {
      id: c.id,
      nome: c.name,
      cpfCnpj: c.tax_id,
      telefone: c.mobile_phone || c.phone,
      ultimaCompra: s?.last_purchase_at ?? null,
      totalGasto: Number(s?.total_spent ?? 0),
      fidelidade: c.loyalty_tiers?.name ?? null,
      saldoFiado: Number(b?.used_credit ?? 0),
      ativo: c.status === "active",
    };
  });
}

export async function fetchHistoricoCliente(companyId: string, customerId: string): Promise<CompraCliente[]> {
  const { data, error } = await supabase
    .from("sales")
    .select("sold_at, total, sale_items(description_snapshot), sale_payments(payment_methods(name))")
    .eq("company_id", companyId)
    .eq("customer_id", customerId)
    .eq("status", "finalized")
    .order("sold_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []).map((v: any) => {
    const itens = (v.sale_items ?? []).map((i: any) => i.description_snapshot).join(", ");
    const pg = v.sale_payments?.[0]?.payment_methods?.name ?? "—";
    return { data: new Date(v.sold_at).toLocaleDateString("pt-BR"), itens: itens || "—", valor: Number(v.total), pg };
  });
}

export interface NovoCliente {
  companyId: string;
  nome: string;
  cpfCnpj: string;
  telefone: string;
  email: string;
  loyaltyTierId: string | null;
}

export async function criarCliente(c: NovoCliente): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("customers")
    .insert({
      company_id: c.companyId,
      person_type: "individual",
      name: c.nome,
      tax_id: c.cpfCnpj || null,
      mobile_phone: c.telefone || null,
      email: c.email || null,
      loyalty_tier_id: c.loyaltyTierId,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export interface EdicaoCliente {
  nome: string;
  cpfCnpj: string;
  telefone: string;
  email: string;
  loyaltyTierId: string | null;
}

export async function atualizarCliente(id: string, c: EdicaoCliente): Promise<void> {
  const { error } = await supabase.from("customers").update({
    name: c.nome, tax_id: c.cpfCnpj || null, mobile_phone: c.telefone || null,
    email: c.email || null, loyalty_tier_id: c.loyaltyTierId,
  }).eq("id", id);
  if (error) throw error;
}

export async function excluirCliente(id: string): Promise<void> {
  const { error } = await supabase.from("customers").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error("Este cliente já tem venda, OS ou agendamento vinculado, então não pode ser excluído — desative em vez de excluir.");
    }
    throw error;
  }
}

export async function alternarStatusCliente(id: string, ativo: boolean): Promise<void> {
  const { error } = await supabase.from("customers").update({ status: ativo ? "active" : "inactive" }).eq("id", id);
  if (error) throw error;
}