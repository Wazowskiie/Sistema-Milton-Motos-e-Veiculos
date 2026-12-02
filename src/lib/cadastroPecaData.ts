import { supabase } from "./supabase";

export interface Categoria { id: string; name: string; }
export interface Marca { id: string; name: string; }
export interface Unidade { id: string; code: string; description: string; }

export async function fetchCategorias(companyId: string): Promise<Categoria[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name")
    .eq("company_id", companyId)
    .is("deleted_at", null)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function fetchMarcas(companyId: string): Promise<Marca[]> {
  const { data, error } = await supabase
    .from("brands")
    .select("id, name")
    .eq("company_id", companyId)
    .is("deleted_at", null)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

export async function fetchUnidades(companyId: string): Promise<Unidade[]> {
  const { data, error } = await supabase
    .from("units")
    .select("id, code, description")
    .eq("company_id", companyId)
    .order("code");
  if (error) throw error;
  return data ?? [];
}

/** Gera um SKU simples e único: prefixo (3 letras do nome) + sequência. */
export async function gerarProximoSku(companyId: string, nome: string): Promise<string> {
  const prefixo = nome.replace(/[^A-Za-zÀ-ú]/g, "").slice(0, 3).toUpperCase().padEnd(3, "X");
  const { count, error } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("company_id", companyId)
    .ilike("sku", `${prefixo}-%`);
  if (error) throw error;
  const proximo = (count ?? 0) + 1;
  return `${prefixo}-${String(proximo).padStart(4, "0")}`;
}

export interface NovaPeca {
  companyId: string;
  branchId: string;
  warehouseId: string;
  sku: string;
  nome: string;
  categoryId: string | null;
  brandId: string | null;
  unitId: string;
  precoEntrada: number;
  precoVenda: number;
  estoqueMinimo: number;
  quantidadeInicial: number;
  modelosCompativeis?: string[]; // ids de vehicle_versions
  fornecedorId?: string | null;
  notaFiscal?: string;
  dataEntrada?: string; // yyyy-mm-dd
}

/**
 * Cria o produto, grava a compatibilidade com modelos de moto (se marcada),
 * e dá entrada no estoque:
 * - Se um fornecedor foi selecionado: cria uma compra de verdade (mesmo
 *   caminho da importação de NF-e) e usa receive_purchase pra dar entrada.
 * - Sem fornecedor: usa o ajuste manual de estoque (register_stock_movement),
 *   igual antes.
 */
export async function criarPeca(p: NovaPeca): Promise<{ id: string }> {
  const { data: created, error: insertErr } = await supabase
    .from("products")
    .insert({
      company_id: p.companyId,
      sku: p.sku,
      name: p.nome,
      category_id: p.categoryId,
      brand_id: p.brandId,
      commercial_unit_id: p.unitId,
      current_cost: p.precoEntrada,
      price: p.precoVenda,
      min_stock: p.estoqueMinimo,
    })
    .select("id")
    .single();

  if (insertErr) throw insertErr;

  if (p.modelosCompativeis && p.modelosCompativeis.length > 0) {
    const { error: compatErr } = await supabase.from("product_vehicle_compatibility").insert(
      p.modelosCompativeis.map(versionId => ({
        company_id: p.companyId, product_id: created.id, vehicle_version_id: versionId,
      }))
    );
    if (compatErr) throw compatErr;
  }

  if (p.quantidadeInicial > 0 && p.fornecedorId) {
    // Entrada via compra de verdade (fica no histórico do fornecedor).
    const { data: compra, error: compraErr } = await supabase
      .from("purchases")
      .insert({
        company_id: p.companyId, branch_id: p.branchId, supplier_id: p.fornecedorId, warehouse_id: p.warehouseId,
        document_number: p.notaFiscal || null, issued_at: p.dataEntrada || new Date().toISOString().slice(0, 10),
        products_total: p.precoEntrada * p.quantidadeInicial, total: p.precoEntrada * p.quantidadeInicial, status: "draft",
      })
      .select("id").single();
    if (compraErr) throw compraErr;

    const { error: itemErr } = await supabase.from("purchase_items").insert({
      purchase_id: compra.id, line_number: 1, product_id: created.id,
      sku_snapshot: p.sku, description_snapshot: p.nome, unit_snapshot: "UN",
      quantity: p.quantidadeInicial, unit_cost: p.precoEntrada, total: p.precoEntrada * p.quantidadeInicial,
      landed_unit_cost: p.precoEntrada,
    });
    if (itemErr) throw itemErr;

    const { error: receiveErr } = await supabase.rpc("receive_purchase", {
      p_purchase_id: compra.id, p_idempotency_key: crypto.randomUUID(),
    });
    if (receiveErr) throw receiveErr;
  } else if (p.quantidadeInicial > 0) {
    const { error: rpcErr } = await supabase.rpc("register_stock_movement", {
      p_payload: {
        company_id: p.companyId,
        branch_id: p.branchId,
        warehouse_id: p.warehouseId,
        product_id: created.id,
        movement_type: "adjust_in",
        quantity: p.quantidadeInicial,
        unit_cost: p.precoEntrada,
        notes: "Estoque inicial no cadastro da peça",
      },
      p_idempotency_key: crypto.randomUUID(),
    });
    if (rpcErr) throw rpcErr;
  }

  return { id: created.id };
}

export interface VersaoVeiculo { id: string; label: string; }

export async function fetchVersoesVeiculo(): Promise<VersaoVeiculo[]> {
  const { data, error } = await supabase
    .from("vehicle_versions")
    .select("id, name, engine_cc, year_from, year_to, vehicle_models(name, vehicle_makes(name))")
    .order("id");
  if (error) throw error;
  return (data ?? []).map((v: any) => ({
    id: v.id,
    label: [v.vehicle_models?.vehicle_makes?.name, v.vehicle_models?.name, v.name, v.engine_cc ? `${v.engine_cc}cc` : null]
      .filter(Boolean).join(" "),
  }));
}

export interface FornecedorSimples { id: string; nome: string; }

export async function fetchFornecedoresSimples(companyId: string): Promise<FornecedorSimples[]> {
  const { data, error } = await supabase
    .from("suppliers").select("id, legal_name").eq("company_id", companyId).eq("status", "active").is("deleted_at", null).order("legal_name");
  if (error) throw error;
  return (data ?? []).map((s: any) => ({ id: s.id, nome: s.legal_name }));
}