import { supabase } from "./supabase";

/** Código de barras padrão (EAN-8, UPC-12, EAN-13 ou DUN-14)? */
export function ehGtin(codigo: string): boolean {
  return /^(\d{8}|\d{12,14})$/.test(codigo);
}

/** Texto que parece ter vindo do leitor: só números, ou um SKU como FIL-0001. */
export function pareceCodigo(texto: string): boolean {
  return /^\d{8,14}$/.test(texto) || /^\S+-\d+$/.test(texto);
}

/** Alguns leitores tiram ou põem um zero na frente (UPC-12 x EAN-13). */
export function variantesCodigo(codigo: string): string[] {
  if (/^\d{12}$/.test(codigo)) return [codigo, `0${codigo}`];
  if (/^0\d{12}$/.test(codigo)) return [codigo, codigo.slice(1)];
  return [codigo];
}

export function tipoCodigo(codigo: string): string {
  if (!ehGtin(codigo)) return "INTERNAL";
  return ({ 8: "EAN8", 12: "UPC", 13: "EAN13", 14: "DUN14" } as Record<number, string>)[codigo.length];
}

export interface ProdutoDoCodigo { id: string; sku: string; nome: string; }

/** Acha a peça dona de um código de barras. */
export async function buscarPorCodigoBarras(companyId: string, codigo: string): Promise<ProdutoDoCodigo | null> {
  const limpo = codigo.trim();
  if (limpo.length < 4) return null;
  const { data, error } = await supabase
    .from("product_barcodes")
    .select("product:products(id, sku, name)")
    .eq("company_id", companyId).in("code", variantesCodigo(limpo)).limit(1);
  if (error) throw error;
  const p = (data?.[0] as any)?.product;
  return p ? { id: p.id, sku: p.sku, nome: p.name } : null;
}
