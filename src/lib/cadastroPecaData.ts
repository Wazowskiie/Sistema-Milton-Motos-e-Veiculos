import { supabase } from "./supabase";
import { buscarPorCodigoBarras, ehGtin, tipoCodigo } from "./codigoBarras";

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

/** Gera um SKU simples e único: prefixo (3 letras do nome) + sequência.
 *  `reservados` são SKUs já sugeridos e ainda não salvos (outros itens da mesma nota). */
export async function gerarProximoSku(companyId: string, nome: string, reservados: string[] = []): Promise<string> {
  const prefixo = nome.replace(/[^A-Za-zÀ-ú]/g, "").slice(0, 3).toUpperCase().padEnd(3, "X");
  const { data, error } = await supabase
    .from("products")
    .select("sku")
    .eq("company_id", companyId)
    .ilike("sku", `${prefixo}-%`)
    .order("sku", { ascending: false });
  if (error) throw error;
  // Usa o maior número existente (contar repetia SKU quando uma peça era excluída).
  const numeros = [...(data ?? []).map(p => p.sku as string), ...reservados]
    .map(sku => sku.toUpperCase().startsWith(`${prefixo}-`) ? Number(sku.slice(prefixo.length + 1)) : NaN)
    .filter(Number.isInteger);
  const proximo = Math.max(0, ...numeros) + 1;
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
  codigoBarras?: string;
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
  const codigo = p.codigoBarras?.trim() || null;
  if (codigo) {
    if (codigo.length < 4 || codigo.length > 48) throw new Error("Código de barras inválido.");
    const dono = await buscarPorCodigoBarras(p.companyId, codigo);
    if (dono) throw new Error(`Esse código de barras já é da peça ${dono.nome} (${dono.sku}).`);
  }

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
      gtin: codigo && ehGtin(codigo) ? codigo : null,
    })
    .select("id")
    .single();

  if (insertErr) throw insertErr;

  if (codigo) {
    const { error: codErr } = await supabase.from("product_barcodes").insert({
      company_id: p.companyId, product_id: created.id, code: codigo, code_type: tipoCodigo(codigo), is_primary: true,
    });
    if (codErr) throw codErr;
  }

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
// ================= Edição de peça =================

export interface PecaDetalhe {
  id: string; sku: string; nome: string;
  categoryId: string | null; brandId: string | null; unitId: string | null;
  precoEntrada: number; precoVenda: number; estoqueMinimo: number;
  localizacao: string; modelos: string[];
}

/** Dados da peça para a tela de edição (inclui os modelos compatíveis) */
export async function fetchPecaDetalhe(id: string): Promise<PecaDetalhe> {
  const { data: p, error } = await supabase
    .from("products")
    .select("id, sku, name, category_id, brand_id, commercial_unit_id, current_cost, price, min_stock, default_location")
    .eq("id", id).single();
  if (error) throw error;
  const { data: compat, error: cErr } = await supabase
    .from("product_vehicle_compatibility").select("vehicle_version_id").eq("product_id", id);
  if (cErr) throw cErr;
  return {
    id: p.id, sku: p.sku, nome: p.name,
    categoryId: p.category_id, brandId: p.brand_id, unitId: p.commercial_unit_id,
    precoEntrada: Number(p.current_cost ?? 0), precoVenda: Number(p.price ?? 0), estoqueMinimo: Number(p.min_stock ?? 0),
    localizacao: p.default_location ?? "", modelos: (compat ?? []).map((c: any) => c.vehicle_version_id),
  };
}

export interface AlteracaoPeca {
  companyId: string;
  id: string;
  nome: string;
  categoryId: string | null;
  brandId: string | null;
  unitId: string | null;
  precoEntrada: number;
  precoVenda: number;
  estoqueMinimo: number;
  localizacao: string;
  modelos: string[];
}

/**
 * Salva a edição da peça. Só manda preço e custo se mudaram: o banco exige
 * permissão própria para cada um (products.change_price / change_cost).
 */
export async function atualizarPeca(a: AlteracaoPeca, antes: PecaDetalhe): Promise<void> {
  const patch: Record<string, unknown> = {
    name: a.nome,
    category_id: a.categoryId,
    brand_id: a.brandId,
    commercial_unit_id: a.unitId,
    min_stock: a.estoqueMinimo,
    default_location: a.localizacao.trim() || null,
  };
  if (Math.abs(a.precoVenda - antes.precoVenda) >= 0.005) patch.price = a.precoVenda;
  if (Math.abs(a.precoEntrada - antes.precoEntrada) >= 0.005) patch.current_cost = a.precoEntrada;
  const { error } = await supabase.from("products").update(patch).eq("id", a.id);
  if (error) {
    if (error.code === "42501") throw new Error(error.message.includes("preço") || error.message.includes("custo") ? error.message : "Seu usuário não tem permissão para editar peças.");
    throw error;
  }

  // Modelos compatíveis: tira os desmarcados e grava os novos
  const tirar = antes.modelos.filter((m) => !a.modelos.includes(m));
  const colocar = a.modelos.filter((m) => !antes.modelos.includes(m));
  if (tirar.length) {
    const { error: dErr } = await supabase.from("product_vehicle_compatibility").delete().eq("product_id", a.id).in("vehicle_version_id", tirar);
    if (dErr) throw dErr;
  }
  if (colocar.length) {
    const { error: iErr } = await supabase.from("product_vehicle_compatibility").insert(
      colocar.map((versionId) => ({ company_id: a.companyId, product_id: a.id, vehicle_version_id: versionId })));
    if (iErr) throw iErr;
  }
}

/**
 * Corrige a quantidade em estoque com um ajuste registrado (entrada ou saída),
 * que fica no histórico de movimentos com o motivo. Não mexe direto no saldo.
 */
export async function ajustarEstoquePeca(p: {
  companyId: string; branchId: string; warehouseId: string; productId: string;
  diferenca: number; custoUnitario: number; motivo: string;
}): Promise<void> {
  if (!p.diferenca) return;
  const { error } = await supabase.rpc("register_stock_movement", {
    p_payload: {
      company_id: p.companyId, branch_id: p.branchId, warehouse_id: p.warehouseId, product_id: p.productId,
      movement_type: p.diferenca > 0 ? "adjust_in" : "adjust_out",
      quantity: Math.abs(p.diferenca), unit_cost: p.custoUnitario,
      notes: `Ajuste na edição da peça: ${p.motivo}`,
    },
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) {
    if (error.code === "42501") throw new Error("Seu usuário não tem permissão para ajustar estoque.");
    throw error;
  }
}
