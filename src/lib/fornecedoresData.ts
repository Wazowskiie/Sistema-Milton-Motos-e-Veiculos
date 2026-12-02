import { supabase } from "./supabase";

export interface Fornecedor {
  id: string;
  razao: string;
  cnpj: string | null;
  contato: string | null;
  telefone: string | null;
  email: string | null;
  ativo: boolean;
  totalComprado: number;
  ultimaCompra: string | null;
  pedidos: number;
}

export interface CompraFornecedor {
  data: string;
  nf: string;
  valor: number;
  itens: number;
}

export async function fetchFornecedores(companyId: string): Promise<Fornecedor[]> {
  const [{ data: suppliers, error: sErr }, { data: purchases, error: pErr }] = await Promise.all([
    supabase.from("suppliers")
      .select("id, legal_name, tax_id, contact_name, phone, email, status")
      .eq("company_id", companyId).is("deleted_at", null).order("legal_name"),
    supabase.from("purchases")
      .select("supplier_id, total, entered_at")
      .eq("company_id", companyId).eq("status", "posted"),
  ]);
  if (sErr) throw sErr;
  if (pErr) throw pErr;

  const agg = new Map<string, { total: number; count: number; last: string | null }>();
  for (const p of purchases ?? []) {
    const cur = agg.get(p.supplier_id) ?? { total: 0, count: 0, last: null };
    cur.total += Number(p.total);
    cur.count += 1;
    if (!cur.last || p.entered_at > cur.last) cur.last = p.entered_at;
    agg.set(p.supplier_id, cur);
  }

  return (suppliers ?? []).map((s: any) => {
    const a = agg.get(s.id);
    return {
      id: s.id,
      razao: s.legal_name,
      cnpj: s.tax_id,
      contato: s.contact_name,
      telefone: s.phone,
      email: s.email,
      ativo: s.status === "active",
      totalComprado: a?.total ?? 0,
      ultimaCompra: a?.last ?? null,
      pedidos: a?.count ?? 0,
    };
  });
}

export async function fetchHistoricoFornecedor(companyId: string, supplierId: string): Promise<CompraFornecedor[]> {
  const { data, error } = await supabase
    .from("purchases")
    .select("entered_at, document_number, total, purchase_items(id)")
    .eq("company_id", companyId)
    .eq("supplier_id", supplierId)
    .eq("status", "posted")
    .order("entered_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []).map((p: any) => ({
    data: new Date(p.entered_at).toLocaleDateString("pt-BR"),
    nf: p.document_number ?? "—",
    valor: Number(p.total),
    itens: (p.purchase_items ?? []).length,
  }));
}

export async function alternarStatusFornecedor(id: string, ativo: boolean): Promise<void> {
  const { error } = await supabase.from("suppliers").update({ status: ativo ? "active" : "inactive" }).eq("id", id);
  if (error) throw error;
}

export interface NovoFornecedor {
  companyId: string;
  razao: string;
  cnpj: string;
  contato: string;
  telefone: string;
  email: string;
}

export async function criarFornecedor(f: NovoFornecedor): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("suppliers")
    .insert({
      company_id: f.companyId,
      person_type: "company",
      legal_name: f.razao,
      tax_id: f.cnpj || null,
      contact_name: f.contato || null,
      phone: f.telefone || null,
      email: f.email || null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function atualizarFornecedor(id: string, dados: { razao: string; cnpj: string; contato: string; telefone: string; email: string }): Promise<void> {
  const { error } = await supabase.from("suppliers").update({
    legal_name: dados.razao, tax_id: dados.cnpj || null, contact_name: dados.contato || null,
    phone: dados.telefone || null, email: dados.email || null,
  }).eq("id", id);
  if (error) throw error;
}

export async function excluirFornecedor(id: string): Promise<void> {
  const { error } = await supabase.from("suppliers").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error("Este fornecedor já tem compra ou nota vinculada, então não pode ser excluído — use o interruptor pra desativar em vez de excluir.");
    }
    throw error;
  }
} 