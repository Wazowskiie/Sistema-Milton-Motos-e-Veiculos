import { supabase } from "./supabase";

export interface ItemNFe {
  numero: number;
  codigoFornecedor: string;
  descricao: string;
  ncm: string;
  cfop: string;
  unidade: string;
  gtin: string | null;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  // preenchido na revisão:
  produtoExistenteId: string | null;
  categoryId: string;
  skuNovo: string;
  precoVenda: number;
}

export interface DadosNFe {
  chaveAcesso: string;
  numero: string;
  serie: string;
  emitenteCnpj: string;
  emitenteNome: string;
  dataEmissao: string; // ISO
  valorTotal: number;
  itens: ItemNFe[];
}

function textoTag(el: Element | Document, tag: string): string {
  return el.querySelector(tag)?.textContent?.trim() ?? "";
}

/** Faz o parse de um XML de NF-e (modelo 55, layout padrão SEFAZ) usando o
 *  parser de XML nativo do navegador — não depende de nenhuma biblioteca. */
export function parseNfeXml(xmlText: string): DadosNFe {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.querySelector("parsererror")) {
    throw new Error("Arquivo XML inválido ou corrompido.");
  }

  const infNFe = doc.querySelector("infNFe");
  if (!infNFe) throw new Error("Este arquivo não parece ser uma NF-e (tag infNFe não encontrada).");

  const chaveAcesso = (infNFe.getAttribute("Id") ?? "").replace(/^NFe/, "");
  const ide = infNFe.querySelector("ide");
  const emit = infNFe.querySelector("emit");
  const total = infNFe.querySelector("total > ICMSTot");

  const detEls = Array.from(infNFe.querySelectorAll("det"));
  if (detEls.length === 0) throw new Error("Nenhum item (tag det) encontrado no XML.");

  const itens: ItemNFe[] = detEls.map((det, i) => {
    const prod = det.querySelector("prod");
    if (!prod) throw new Error(`Item ${i + 1} sem tag <prod>.`);
    const qtd = parseFloat(textoTag(prod, "qCom") || "0");
    const vUnit = parseFloat(textoTag(prod, "vUnCom") || "0");
    return {
      numero: i + 1,
      codigoFornecedor: textoTag(prod, "cProd"),
      descricao: textoTag(prod, "xProd"),
      ncm: textoTag(prod, "NCM"),
      cfop: textoTag(prod, "CFOP"),
      unidade: textoTag(prod, "uCom") || "UN",
      gtin: (() => { const g = textoTag(prod, "cEAN"); return g && g !== "SEM GTIN" ? g : null; })(),
      quantidade: qtd,
      valorUnitario: vUnit,
      valorTotal: parseFloat(textoTag(prod, "vProd") || String(qtd * vUnit)),
      produtoExistenteId: null,
      categoryId: "",
      skuNovo: "",
      precoVenda: +(vUnit * 1.8).toFixed(2), // sugestão inicial: 80% de margem
    };
  });

  return {
    chaveAcesso,
    numero: textoTag(ide ?? doc, "nNF"),
    serie: textoTag(ide ?? doc, "serie"),
    emitenteCnpj: textoTag(emit ?? doc, "CNPJ"),
    emitenteNome: textoTag(emit ?? doc, "xNome"),
    dataEmissao: textoTag(ide ?? doc, "dhEmi") || textoTag(ide ?? doc, "dEmi"),
    valorTotal: parseFloat(textoTag(total ?? doc, "vNF") || "0"),
    itens,
  };
}

/** Acha o fornecedor pelo CNPJ do emitente; cria um cadastro básico se não existir. */
export async function encontrarOuCriarFornecedor(companyId: string, cnpj: string, nome: string): Promise<string> {
  const cnpjLimpo = cnpj.replace(/\D/g, "");
  const { data: existente, error: bErr } = await supabase
    .from("suppliers").select("id").eq("company_id", companyId).eq("tax_id", cnpjLimpo).maybeSingle();
  if (bErr) throw bErr;
  if (existente) return existente.id;

  const { data: novo, error: cErr } = await supabase
    .from("suppliers")
    .insert({ company_id: companyId, person_type: "company", legal_name: nome, tax_id: cnpjLimpo || null })
    .select("id").single();
  if (cErr) throw cErr;
  return novo.id;
}

export interface ProdutoEncontrado { id: string; nome: string; sku: string; }

export async function buscarProdutoSimilar(companyId: string, descricao: string): Promise<ProdutoEncontrado[]> {
  const termo = descricao.split(" ").slice(0, 3).join(" ");
  const { data, error } = await supabase
    .from("products").select("id, name, sku")
    .eq("company_id", companyId).ilike("name", `%${termo}%`).limit(5);
  if (error) throw error;
  return (data ?? []).map((p: any) => ({ id: p.id, nome: p.name, sku: p.sku }));
}

export interface ImportarNotaParams {
  companyId: string;
  branchId: string;
  warehouseId: string;
  nota: DadosNFe;
  supplierId: string;
  unitId: string; // unidade padrão pra produtos novos
}

/** Cria o registro da importação, a compra e os itens, vincula/cria produtos,
 *  e por fim chama receive_purchase para dar entrada real no estoque. */
export async function importarNota(p: ImportarNotaParams): Promise<{ purchaseId: string }> {
  // 1. Cabeçalho da importação (histórico/rastreabilidade da NF-e em si).
  const { data: nfeImport, error: nfeErr } = await supabase
    .from("nfe_imports")
    .insert({
      company_id: p.companyId, branch_id: p.branchId, supplier_id: p.supplierId,
      access_key: p.nota.chaveAcesso || "0".repeat(44),
      document_number: p.nota.numero, document_series: p.nota.serie,
      issuer_tax_id: p.nota.emitenteCnpj.replace(/\D/g, ""), issuer_name: p.nota.emitenteNome,
      issued_at: p.nota.dataEmissao || null, entered_at: new Date().toISOString().slice(0, 10),
      total_document: p.nota.valorTotal, status: "parsed",
    })
    .select("id").single();
  if (nfeErr) throw nfeErr;

  await supabase.from("nfe_import_items").insert(
    p.nota.itens.map(it => ({
      import_id: nfeImport.id, item_number: it.numero, supplier_product_code: it.codigoFornecedor,
      description: it.descricao, ncm: it.ncm, cfop: it.cfop, unit: it.unidade, gtin: it.gtin,
      quantity: it.quantidade, unit_value: it.valorUnitario, total_value: it.valorTotal,
    }))
  );

  // 2. Garante que cada item tem um produto (usa o vinculado ou cria um novo).
  const produtoIdPorItem = new Map<number, string>();
  for (const it of p.nota.itens) {
    if (it.produtoExistenteId) {
      produtoIdPorItem.set(it.numero, it.produtoExistenteId);
      continue;
    }
    const { data: novoProduto, error: prodErr } = await supabase
      .from("products")
      .insert({
        company_id: p.companyId, sku: it.skuNovo, name: it.descricao,
        category_id: it.categoryId || null, commercial_unit_id: p.unitId,
        current_cost: it.valorUnitario, price: it.precoVenda, min_stock: 0,
      })
      .select("id").single();
    if (prodErr) throw prodErr;
    produtoIdPorItem.set(it.numero, novoProduto.id);
  }

  // 3. Compra (documento financeiro/estoque).
  const { data: compra, error: compraErr } = await supabase
    .from("purchases")
    .insert({
      company_id: p.companyId, branch_id: p.branchId, supplier_id: p.supplierId, warehouse_id: p.warehouseId,
      document_number: p.nota.numero, document_series: p.nota.serie, document_model: "55",
      access_key: p.nota.chaveAcesso || null, issued_at: p.nota.dataEmissao?.slice(0, 10) || null,
      products_total: p.nota.valorTotal, total: p.nota.valorTotal, status: "draft",
    })
    .select("id").single();
  if (compraErr) throw compraErr;

  await supabase.from("purchase_items").insert(
    p.nota.itens.map((it, i) => ({
      purchase_id: compra.id, line_number: i + 1, product_id: produtoIdPorItem.get(it.numero)!,
      sku_snapshot: it.skuNovo || it.codigoFornecedor, description_snapshot: it.descricao,
      unit_snapshot: it.unidade, ncm_snapshot: it.ncm, cfop_snapshot: it.cfop,
      quantity: it.quantidade, unit_cost: it.valorUnitario, total: it.valorTotal,
      landed_unit_cost: it.valorUnitario,
    }))
  );

  await supabase.from("nfe_imports").update({ purchase_id: compra.id, status: "linked" }).eq("id", nfeImport.id);

  // 4. Lança a compra de verdade: dá entrada no estoque.
  const { error: receiveErr } = await supabase.rpc("receive_purchase", {
    p_purchase_id: compra.id, p_idempotency_key: crypto.randomUUID(),
  });
  if (receiveErr) throw receiveErr;

  await supabase.from("nfe_imports").update({ status: "posted" }).eq("id", nfeImport.id);

  return { purchaseId: compra.id };
}