import React, { useEffect, useState } from "react";
import { Upload, FileText, CheckCircle, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchCategorias, fetchUnidades, gerarProximoSku, type Categoria, type Unidade } from "../../lib/cadastroPecaData";
import { fetchDefaultWarehouse } from "../../lib/salesData";
import {
  parseNfeXml, buscarProdutoSimilar, importarNota,
  type DadosNFe, type ItemNFe, type ProdutoEncontrado,
} from "../../lib/nfeImportData";
import { buscarPorCodigoBarras } from "../../lib/codigoBarras";

type Step = "upload" | "revisao" | "sucesso";

export function ImportacaoNF() {
  const { membership } = useAuth();
  const [step, setStep] = useState<Step>("upload");
  const [drag, setDrag] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [importando, setImportando] = useState(false);

  const [nota, setNota] = useState<DadosNFe | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [sugestoes, setSugestoes] = useState<Record<number, ProdutoEncontrado[]>>({});

  useEffect(() => {
    if (!membership?.branchId) return;
    Promise.all([
      fetchCategorias(membership.companyId),
      fetchUnidades(membership.companyId),
      fetchDefaultWarehouse(membership.branchId),
    ]).then(([cats, uns, wh]) => { setCategorias(cats); setUnidades(uns); setWarehouseId(wh); });
  }, [membership]);

  async function processarArquivo(file: File) {
    if (!file.name.toLowerCase().endsWith(".xml")) {
      toast.error("Selecione um arquivo .xml da NF-e.");
      return;
    }
    setLendo(true);
    try {
      const texto = await file.text();
      const dados = parseNfeXml(texto);

      // Um de cada vez: cada item precisa saber os SKUs já sugeridos para os anteriores.
      const itensComSugestao: ItemNFe[] = [];
      for (const it of dados.itens) {
        const sku = membership
          ? await gerarProximoSku(membership.companyId, it.descricao, itensComSugestao.map(x => x.skuNovo))
          : "";
        itensComSugestao.push({ ...it, categoryId: categorias[0]?.id ?? "", skuNovo: sku });
      }
      setNota({ ...dados, itens: itensComSugestao });

      if (membership) {
        const buscas = await Promise.all(itensComSugestao.map(it => buscarProdutoSimilar(membership.companyId, it.descricao)));
        const mapa: Record<number, ProdutoEncontrado[]> = {};
        itensComSugestao.forEach((it, i) => { mapa[it.numero] = buscas[i]; });
        setSugestoes(mapa);
        await Promise.all(itensComSugestao.map(it => vincularPeloCodigo(it.numero, it.codigoBarras)));
      }

      setStep("revisao");
    } catch (e: any) {
      toast.error("Não foi possível ler esse XML", { description: e.message, duration: 8000 });
    } finally {
      setLendo(false);
    }
  }

  function atualizarItem(numero: number, patch: Partial<ItemNFe>) {
    setNota(prev => prev ? { ...prev, itens: prev.itens.map(it => it.numero === numero ? { ...it, ...patch } : it) } : prev);
  }

  /** Se o código de barras já é de uma peça cadastrada, vincula o item a ela. */
  async function vincularPeloCodigo(numero: number, codigo: string) {
    if (!membership || !codigo.trim()) return;
    try {
      const peca = await buscarPorCodigoBarras(membership.companyId, codigo);
      if (!peca) return;
      setSugestoes(prev => ({ ...prev, [numero]: [peca, ...(prev[numero] ?? []).filter(p => p.id !== peca.id)] }));
      atualizarItem(numero, { produtoExistenteId: peca.id });
    } catch (e: any) {
      toast.error("Erro ao procurar o código de barras", { description: e.message });
    }
  }

  /** O leitor manda Enter no fim: pula para o próximo item ainda sem código. */
  function irParaProximoCodigo(atual: HTMLInputElement) {
    const campos = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-codigo-barras]"));
    const proximo = campos.slice(campos.indexOf(atual) + 1).find(c => !c.value);
    if (proximo) proximo.focus(); else atual.blur();
  }

  async function confirmarImportacao() {
    if (!nota || !membership?.branchId || !warehouseId) return;
    const unidadePadrao = unidades.find(u => u.code === "UN")?.id ?? unidades[0]?.id;
    if (!unidadePadrao) { toast.error("Nenhuma unidade de medida cadastrada."); return; }

    setImportando(true);
    try {
      await importarNota({
        companyId: membership.companyId, branchId: membership.branchId, warehouseId,
        nota, unitId: unidadePadrao,
      });
      setStep("sucesso");
    } catch (e: any) {
      toast.error("Não foi possível importar a nota", { description: e.message, duration: 10000 });
    } finally {
      setImportando(false);
    }
  }

  function recomecar() {
    setNota(null); setSugestoes({}); setStep("upload");
  }

  if (step === "sucesso" && nota) {
    return (
      <div className="max-w-2xl mx-auto mt-16 text-center">
        <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6" style={{ background: "rgba(34,197,94,0.1)" }}>
          <CheckCircle size={40} style={{ color: "#22C55E" }} />
        </div>
        <p style={{ fontSize: 22, fontWeight: 700, color: "#1A1F2E", marginBottom: 8 }}>NF-e Importada com Sucesso!</p>
        <p style={{ fontSize: 14, color: "#6B7280", marginBottom: 4 }}>
          <strong style={{ color: "#1A1F2E" }}>{nota.itens.length} produtos</strong> deram entrada no estoque
        </p>
        <p style={{ fontSize: 13, color: "#9CA3AF", marginBottom: 32 }}>NF nº {nota.numero} — {nota.emitenteNome}</p>
        <div className="rounded-xl p-5 mb-6" style={{ background: "#F0FDF4", border: "1px solid #BBF7D0" }}>
          {nota.itens.map(i => (
            <div key={i.numero} className="flex justify-between items-center py-1.5" style={{ borderBottom: "1px solid #DCFCE7" }}>
              <span style={{ fontSize: 13, color: "#1A1F2E" }}>{i.descricao}</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "#22C55E" }}>+{i.quantidade} un</span>
            </div>
          ))}
        </div>
        <button onClick={recomecar} className="px-6 py-2.5 rounded-lg text-white font-medium" style={{ background: "#F97316" }}>
          Importar outra NF-e
        </button>
      </div>
    );
  }

  if (step === "revisao" && nota) {
    return (
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-center gap-3 mb-4">
            <FileText size={20} style={{ color: "#F97316" }} />
            <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>Nota Fiscal nº {nota.numero || "—"}</p>
          </div>
          <div className="grid grid-cols-4 gap-4">
            {[
              { l: "Fornecedor", v: nota.emitenteNome || "—" },
              { l: "CNPJ", v: nota.emitenteCnpj || "—" },
              { l: "Data", v: nota.dataEmissao ? new Date(nota.dataEmissao).toLocaleDateString("pt-BR") : "—" },
              { l: "Valor Total", v: `R$ ${nota.valorTotal.toFixed(2)}` },
            ].map(x => (
              <div key={x.l} className="rounded-lg p-3" style={{ background: "#F9FAFB" }}>
                <p style={{ fontSize: 11, color: "#9CA3AF" }}>{x.l}</p>
                <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>{x.v}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl overflow-x-auto" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <table className="w-full">
            <thead>
              <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                {["Descrição", "NCM", "Código de barras", "Qtd", "Vlr. Entrada", "Vincular a produto existente?", "Categoria (se novo)", "SKU (se novo)", "Venda"].map(h => (
                  <th key={h} className="px-3 py-3 text-left" style={{ fontSize: 10, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.03em" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {nota.itens.map(it => (
                <tr key={it.numero} style={{ borderBottom: "1px solid #F9FAFB" }}>
                  <td className="px-3 py-3" style={{ fontSize: 12, fontWeight: 500, color: "#1A1F2E", maxWidth: 180 }}>{it.descricao}</td>
                  <td className="px-3 py-3" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#6B7280" }}>{it.ncm}</td>
                  <td className="px-3 py-3">
                    <input data-codigo-barras value={it.codigoBarras} placeholder="Passe o leitor"
                      onChange={e => atualizarItem(it.numero, { codigoBarras: e.target.value.trim() })}
                      onBlur={e => vincularPeloCodigo(it.numero, e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") irParaProximoCodigo(e.currentTarget); }}
                      style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", width: 120, color: "#374151" }} />
                  </td>
                  <td className="px-3 py-3" style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>{it.quantidade}</td>
                  <td className="px-3 py-3" style={{ fontSize: 12, color: "#6B7280" }}>R$ {it.valorUnitario.toFixed(2)}</td>
                  <td className="px-3 py-3">
                    <select value={it.produtoExistenteId ?? ""} onChange={e => atualizarItem(it.numero, { produtoExistenteId: e.target.value || null })}
                      style={{ fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", color: "#374151", maxWidth: 160 }}>
                      <option value="">— Cadastrar como novo —</option>
                      {(sugestoes[it.numero] ?? []).map(p => <option key={p.id} value={p.id}>{p.sku} · {p.nome}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    <select disabled={!!it.produtoExistenteId} value={it.categoryId} onChange={e => atualizarItem(it.numero, { categoryId: e.target.value })}
                      style={{ fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", color: "#374151", opacity: it.produtoExistenteId ? 0.4 : 1 }}>
                      {categorias.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    <input disabled={!!it.produtoExistenteId} value={it.skuNovo} onChange={e => atualizarItem(it.numero, { skuNovo: e.target.value })}
                      style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", width: 80, color: "#374151", opacity: it.produtoExistenteId ? 0.4 : 1 }} />
                  </td>
                  <td className="px-3 py-3">
                    <input disabled={!!it.produtoExistenteId} type="number" value={it.precoVenda} onChange={e => atualizarItem(it.numero, { precoVenda: +e.target.value })}
                      style={{ fontSize: 12, fontWeight: 700, color: "#22C55E", border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", width: 70, opacity: it.produtoExistenteId ? 0.4 : 1 }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-between">
          <button onClick={recomecar} className="px-4 py-2 rounded-lg text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
            ← Voltar
          </button>
          <button onClick={confirmarImportacao} disabled={importando}
            className="flex items-center gap-2 px-6 py-2 rounded-lg text-white font-medium" style={{ background: "#F97316", opacity: importando ? 0.6 : 1 }}>
            {importando ? "Importando..." : <>Importar {nota.itens.length} Produtos <ChevronRight size={16} /></>}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-white rounded-xl p-8" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="text-center mb-8">
          <p style={{ fontSize: 16, fontWeight: 600, color: "#1A1F2E", marginBottom: 4 }}>Importar Nota Fiscal Eletrônica</p>
          <p style={{ fontSize: 13, color: "#6B7280" }}>Faça upload do arquivo XML da NF-e para cadastrar produtos automaticamente</p>
        </div>

        <div
          onDragOver={e => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) processarArquivo(f); }}
          onClick={() => document.getElementById("xml-input")?.click()}
          className="rounded-xl border-2 border-dashed flex flex-col items-center justify-center p-12 cursor-pointer transition-all"
          style={{ borderColor: drag ? "#F97316" : "#E5E7EB", background: drag ? "rgba(249,115,22,0.05)" : "#FAFAFA" }}
        >
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: drag ? "rgba(249,115,22,0.15)" : "#F3F4F6" }}>
            <Upload size={28} style={{ color: drag ? "#F97316" : "#9CA3AF" }} />
          </div>
          <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 4 }}>
            {lendo ? "Lendo o arquivo..." : "Arraste o arquivo XML da NF-e aqui"}
          </p>
          <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 16 }}>ou clique para selecionar o arquivo</p>
          <span className="px-4 py-2 rounded-lg text-sm" style={{ border: "1px solid #E5E7EB", color: "#374151" }}>
            Selecionar arquivo XML
          </span>
          <input id="xml-input" type="file" accept=".xml" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) processarArquivo(f); }} />
          <p style={{ fontSize: 11, color: "#9CA3AF", marginTop: 16 }}>Suporta NF-e modelo 55 (padrão SEFAZ) — arquivo .xml</p>
        </div>

        <div className="mt-8 grid grid-cols-3 gap-4">
          {[
            { icon: "📥", title: "Leitura real do XML", desc: "Lê os dados da nota de verdade, sem digitação" },
            { icon: "🔗", title: "Vincula ou cadastra", desc: "Liga a produtos já existentes ou cria novos" },
            { icon: "📦", title: "Entrada automática", desc: "Já lança a entrada de estoque ao confirmar" },
          ].map(card => (
            <div key={card.title} className="text-center p-4 rounded-xl" style={{ background: "#F9FAFB" }}>
              <p style={{ fontSize: 24, marginBottom: 6 }}>{card.icon}</p>
              <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E", marginBottom: 2 }}>{card.title}</p>
              <p style={{ fontSize: 11, color: "#6B7280" }}>{card.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}