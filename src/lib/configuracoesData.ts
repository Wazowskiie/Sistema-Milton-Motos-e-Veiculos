import { supabase } from "./supabase";

// ---------- Empresa ----------
export interface DadosEmpresa {
  id: string;
  legalName: string;
  tradeName: string | null;
  taxId: string;
  stateRegistration: string | null;
  phone: string | null;
  email: string | null;
}

export async function fetchEmpresa(companyId: string): Promise<DadosEmpresa> {
  const { data, error } = await supabase
    .from("companies").select("id, legal_name, trade_name, tax_id, state_registration, phone, email")
    .eq("id", companyId).single();
  if (error) throw error;
  return {
    id: data.id, legalName: data.legal_name, tradeName: data.trade_name, taxId: data.tax_id,
    stateRegistration: data.state_registration, phone: data.phone, email: data.email,
  };
}

export async function salvarEmpresa(companyId: string, dados: Partial<DadosEmpresa>): Promise<void> {
  const { error } = await supabase.from("companies").update({
    legal_name: dados.legalName, trade_name: dados.tradeName, state_registration: dados.stateRegistration,
    phone: dados.phone, email: dados.email, tax_id: dados.taxId,
  }).eq("id", companyId);
  if (error) {
    if (error.code === "23505") throw new Error("Esse CNPJ já está sendo usado por outra empresa no sistema.");
    throw error;
  }
}

// ---------- Usuários ----------
export interface Papel { id: string; code: string; name: string; }

export async function fetchPapeis(companyId: string): Promise<Papel[]> {
  const { data, error } = await supabase
    .from("roles").select("id, code, name")
    .or(`company_id.eq.${companyId},is_system.eq.true`)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export interface UsuarioComPapel {
  userId: string;
  nome: string;
  papel: string;
  papelId: string;
  status: string;
}

export async function fetchUsuariosComPapel(companyId: string): Promise<UsuarioComPapel[]> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("user_id, status, profiles(full_name, display_name), roles(id, name)")
    .eq("company_id", companyId).eq("status", "active");
  if (error) throw error;
  return (data ?? []).map((u: any) => ({
    userId: u.user_id,
    nome: u.profiles?.display_name || u.profiles?.full_name || "(sem nome)",
    papel: u.roles?.name ?? "—",
    papelId: u.roles?.id ?? "",
    status: u.status,
  }));
}

/** Perfis que existem (fizeram login em algum momento — a trigger do banco já
 *  criou o profile) mas ainda não têm empresa/papel vinculado. É exatamente
 *  o caso do "semvinculo@loja.test" que o seed criou de propósito. */
export async function fetchPerfisSemVinculo(companyId: string): Promise<{ id: string; nome: string }[]> {
  const { data: todosPerfis, error: pErr } = await supabase.from("profiles").select("id, full_name, display_name");
  if (pErr) throw pErr;
  const { data: vinculados, error: vErr } = await supabase.from("user_roles").select("user_id");
  if (vErr) throw vErr;
  const idsVinculados = new Set((vinculados ?? []).map((v: any) => v.user_id));
  void companyId; // profiles não tem company_id — o vínculo é que define a empresa
  return (todosPerfis ?? [])
    .filter((p: any) => !idsVinculados.has(p.id))
    .map((p: any) => ({ id: p.id, nome: p.display_name || p.full_name || "(sem nome)" }));
}

export async function vincularUsuario(companyId: string, userId: string, roleId: string): Promise<void> {
  const { error } = await supabase.from("user_roles").insert({ company_id: companyId, user_id: userId, role_id: roleId });
  if (error) throw error;
}

export async function alterarPapelUsuario(companyId: string, userId: string, novoRoleId: string): Promise<void> {
  const { error } = await supabase.from("user_roles").update({ role_id: novoRoleId }).eq("company_id", companyId).eq("user_id", userId);
  if (error) throw error;
}

export async function revogarUsuario(companyId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("user_roles").update({ status: "revoked" }).eq("company_id", companyId).eq("user_id", userId);
  if (error) throw error;
}

export async function editarNomeUsuario(userId: string, nome: string): Promise<void> {
  const { error } = await supabase.from("profiles").update({ display_name: nome }).eq("id", userId);
  if (error) throw error;
}

// ---------- Categorias ----------
export interface CategoriaConf { id: string; name: string; }

export async function fetchCategoriasConf(companyId: string): Promise<CategoriaConf[]> {
  const { data, error } = await supabase.from("categories").select("id, name").eq("company_id", companyId).is("deleted_at", null).order("name");
  if (error) throw error;
  return data ?? [];
}

export async function criarCategoria(companyId: string, nome: string): Promise<void> {
  const slug = nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const { error } = await supabase.from("categories").insert({ company_id: companyId, name: nome, slug });
  if (error) throw error;
}

export async function renomearCategoria(id: string, nome: string): Promise<void> {
  const { error } = await supabase.from("categories").update({ name: nome }).eq("id", id);
  if (error) throw error;
}

export async function excluirCategoria(id: string): Promise<void> {
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") throw new Error("Essa categoria tem produtos vinculados e não pode ser excluída.");
    throw error;
  }
}

// ---------- Marcas ----------
export interface MarcaConf { id: string; name: string; }

export async function fetchMarcasConf(companyId: string): Promise<MarcaConf[]> {
  const { data, error } = await supabase.from("brands").select("id, name").eq("company_id", companyId).is("deleted_at", null).order("name");
  if (error) throw error;
  return data ?? [];
}

export async function criarMarca(companyId: string, nome: string): Promise<void> {
  const { error } = await supabase.from("brands").insert({ company_id: companyId, name: nome });
  if (error) throw error;
}

export async function renomearMarca(id: string, nome: string): Promise<void> {
  const { error } = await supabase.from("brands").update({ name: nome }).eq("id", id);
  if (error) throw error;
}

export async function excluirMarca(id: string): Promise<void> {
  const { error } = await supabase.from("brands").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") throw new Error("Essa marca tem produtos vinculados e não pode ser excluída.");
    throw error;
  }
}

// ---------- Formas de pagamento ----------
export interface FormaPagamentoConf { id: string; name: string; isActive: boolean; allowsInstallments: boolean; }

export async function fetchFormasPagamento(companyId: string): Promise<FormaPagamentoConf[]> {
  const { data, error } = await supabase.from("payment_methods").select("id, name, is_active, allows_installments").eq("company_id", companyId).order("sort_order");
  if (error) throw error;
  return (data ?? []).map((p: any) => ({ id: p.id, name: p.name, isActive: p.is_active, allowsInstallments: p.allows_installments }));
}

export async function alternarFormaPagamento(id: string, ativo: boolean): Promise<void> {
  const { error } = await supabase.from("payment_methods").update({ is_active: ativo }).eq("id", id);
  if (error) throw error;
}