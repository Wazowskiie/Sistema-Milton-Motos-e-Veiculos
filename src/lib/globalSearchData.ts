import { supabase } from "./supabase";

export interface ResultadoBusca {
  tipo: "peca" | "cliente" | "fornecedor";
  label: string;
  sub: string;
  screen: "estoque" | "clientes" | "fornecedores";
}

export async function buscarGlobal(companyId: string, termo: string): Promise<ResultadoBusca[]> {
  const [{ data: pecas }, { data: clientes }, { data: fornecedores }] = await Promise.all([
    supabase.from("products").select("name, sku, categories(name)")
      .eq("company_id", companyId).eq("is_active", true).is("deleted_at", null)
      .or(`name.ilike.%${termo}%,sku.ilike.%${termo}%`).limit(5),
    supabase.from("customers").select("name, tax_id")
      .eq("company_id", companyId).is("deleted_at", null)
      .or(`name.ilike.%${termo}%,tax_id.ilike.%${termo}%`).limit(5),
    supabase.from("suppliers").select("legal_name, tax_id")
      .eq("company_id", companyId).is("deleted_at", null)
      .or(`legal_name.ilike.%${termo}%,tax_id.ilike.%${termo}%`).limit(5),
  ]);

  const resultados: ResultadoBusca[] = [];
  for (const p of pecas ?? []) {
    resultados.push({ tipo: "peca", label: (p as any).name, sub: `${(p as any).sku} · ${(p as any).categories?.name ?? "Sem categoria"}`, screen: "estoque" });
  }
  for (const c of clientes ?? []) {
    resultados.push({ tipo: "cliente", label: (c as any).name, sub: (c as any).tax_id ? `Doc. ${(c as any).tax_id}` : "Sem documento", screen: "clientes" });
  }
  for (const f of fornecedores ?? []) {
    resultados.push({ tipo: "fornecedor", label: (f as any).legal_name, sub: (f as any).tax_id ? `CNPJ ${(f as any).tax_id}` : "Sem CNPJ", screen: "fornecedores" });
  }
  return resultados;
}