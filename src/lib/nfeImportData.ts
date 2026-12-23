import { supabase } from "./supabase";
import { ehGtin } from "./codigoBarras";

export interface ItemNFe {
  numero: number;
  codigoFornecedor: string;
  descricao: string;
  ncm: string;
  cest: string;
  cfop: string;
  unidade: string;
  codigoBarras: string; // vem do XML (cEAN) ou do leitor, na revisão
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
  valorProdutos: number;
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
      cest: textoTag(prod, "CEST"),
      cfop: textoTag(prod, "CFOP"),
      unidade: textoTag(prod, "uCom") || "UN",
      codigoBarras: ehGtin(textoTag(prod, "cEAN")) ? textoTag(prod, "cEAN") : "", // ignora "SEM GTIN"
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
    emitenteCnpj: emit ? textoTag(emit, "CNPJ") || textoTag(emit, "CPF") : "",
    emitenteNome: textoTag(emit ?? doc, "xNome"),
    dataEmissao: textoTag(ide ?? doc, "dhEmi") || textoTag(ide ?? doc, "dEmi"),
    valorProdutos: itens.reduce((s, it) => s + it.valorTotal, 0),
    valorTotal: parseFloat(textoTag(total ?? doc, "vNF") || "0"),
    itens,
  };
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
  unitId: string; // unidade padrão pra produtos novos
}

/** Importa a nota inteira de uma vez no banco (função import_nfe): fornecedor,
 *  peças, compra e estoque. Se algo falhar, nada é gravado e dá pra tentar de novo. */
export async function importarNota(p: ImportarNotaParams): Promise<{ purchaseId: string }> {
  const { data, error } = await supabase.rpc("import_nfe", {
    p_payload: {
      company_id: p.companyId, branch_id: p.branchId, warehouse_id: p.warehouseId, unit_id: p.unitId,
      access_key: p.nota.chaveAcesso, number: p.nota.numero, series: p.nota.serie,
      issuer_tax_id: p.nota.emitenteCnpj, issuer_name: p.nota.emitenteNome,
      issued_at: p.nota.dataEmissao || null, products_total: p.nota.valorProdutos, total: p.nota.valorTotal,
      items: p.nota.itens.map(it => ({
        supplier_code: it.codigoFornecedor, description: it.descricao, ncm: it.ncm, cest: it.cest, cfop: it.cfop,
        unit: it.unidade, barcode: it.codigoBarras.trim() || null, quantity: it.quantidade,
        unit_cost: it.valorUnitario, total: it.valorTotal, product_id: it.produtoExistenteId,
        sku: it.skuNovo, category_id: it.categoryId || null, price: it.precoVenda,
      })),
    },
  });
  if (error) throw error;
  return { purchaseId: (data as any).purchase_id };
}
