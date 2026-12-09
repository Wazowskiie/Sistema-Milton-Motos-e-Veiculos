import React, { useEffect, useMemo, useState } from "react";
import { X, Plus, Save, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import {
  fetchCategorias, fetchMarcas, fetchUnidades, fetchVersoesVeiculo,
  fetchPecaDetalhe, atualizarPeca, ajustarEstoquePeca,
  type Categoria, type Marca, type Unidade, type VersaoVeiculo, type PecaDetalhe,
} from "../../lib/cadastroPecaData";
import { fetchDefaultWarehouse } from "../../lib/salesData";

const label: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 };
const input: React.CSSProperties = { width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#374151", background: "white", outline: "none" };
const money = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// Aceita "28,50" ou "28.50"
const toNum = (s: string) => Number(String(s).replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")) || 0;

/**
 * Editar peça: dados gerais, preço (com margem), estoque mínimo, localização,
 * modelos compatíveis e, se precisar, corrigir a quantidade em estoque
 * (vira um ajuste registrado no histórico, com motivo).
 */
export function EditarPecaModal({ pecaId, qtdAtual, onClose, onSaved }: {
  pecaId: string; qtdAtual: number; onClose: () => void; onSaved: () => void;
}) {
  const { membership } = useAuth();
  const [antes, setAntes] = useState<PecaDetalhe | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [versoes, setVersoes] = useState<VersaoVeiculo[]>([]);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const [nome, setNome] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [entradaStr, setEntradaStr] = useState("");
  const [vendaStr, setVendaStr] = useState("");
  const [minStr, setMinStr] = useState("");
  const [localizacao, setLocalizacao] = useState("");
  const [modelos, setModelos] = useState<string[]>([]);
  const [buscaModelo, setBuscaModelo] = useState("");
  const [qtdStr, setQtdStr] = useState(String(qtdAtual));
  const [motivoAjuste, setMotivoAjuste] = useState("");

  useEffect(() => {
    if (!membership) return;
    Promise.all([
      fetchPecaDetalhe(pecaId),
      fetchCategorias(membership.companyId), fetchMarcas(membership.companyId), fetchUnidades(membership.companyId),
      fetchVersoesVeiculo(),
      membership.branchId ? fetchDefaultWarehouse(membership.branchId) : Promise.resolve(null),
    ])
      .then(([p, cats, brs, uns, vers, wh]) => {
        setAntes(p); setCategorias(cats); setMarcas(brs); setUnidades(uns); setVersoes(vers); setWarehouseId(wh);
        setNome(p.nome); setCategoryId(p.categoryId ?? ""); setBrandId(p.brandId ?? ""); setUnitId(p.unitId ?? "");
        setEntradaStr(p.precoEntrada.toFixed(2).replace(".", ","));
        setVendaStr(p.precoVenda.toFixed(2).replace(".", ","));
        setMinStr(String(p.estoqueMinimo)); setLocalizacao(p.localizacao); setModelos(p.modelos);
      })
      .catch((e) => setErroCarga(e.message));
  }, [membership, pecaId]);

  const entrada = toNum(entradaStr);
  const venda = toNum(vendaStr);
  const margem = entrada > 0 ? Math.round(((venda - entrada) / entrada) * 100) : 0;
  const qtdNova = Number(qtdStr.replace(/\D/g, "")) || 0;
  const diferenca = qtdNova - qtdAtual;
  const versoesFiltradas = useMemo(() => {
    const q = buscaModelo.trim().toLowerCase();
    return versoes.filter((v) => !modelos.includes(v.id) && (!q || v.label.toLowerCase().includes(q))).slice(0, 40);
  }, [versoes, modelos, buscaModelo]);

  function aplicarMargem(m: number) {
    if (entrada > 0) setVendaStr((entrada * (1 + m / 100)).toFixed(2).replace(".", ","));
  }

  async function salvar() {
    if (!antes || !membership) return;
    if (!nome.trim()) { toast.error("O nome da peça é obrigatório."); return; }
    if (entrada <= 0) { toast.error("Informe o valor de entrada."); return; }
    if (venda <= 0) { toast.error("Informe o preço de venda."); return; }
    if (diferenca !== 0 && !motivoAjuste.trim()) { toast.error("Informe o motivo do ajuste de estoque."); return; }
    if (diferenca !== 0 && (!membership.branchId || !warehouseId)) { toast.error("Não encontrei o depósito da filial para ajustar o estoque."); return; }
    setSalvando(true);
    try {
      await atualizarPeca({
        companyId: membership.companyId, id: antes.id, nome: nome.trim(),
        categoryId: categoryId || null, brandId: brandId || null, unitId: unitId || null,
        precoEntrada: entrada, precoVenda: venda, estoqueMinimo: Number(minStr) || 0,
        localizacao, modelos,
      }, antes);
      if (diferenca !== 0) {
        await ajustarEstoquePeca({
          companyId: membership.companyId, branchId: membership.branchId!, warehouseId: warehouseId!, productId: antes.id,
          diferenca, custoUnitario: entrada, motivo: motivoAjuste.trim(),
        });
      }
      toast.success("Peça atualizada.", { description: diferenca !== 0 ? `Estoque ajustado de ${qtdAtual} para ${qtdNova}.` : `SKU ${antes.sku}` });
      onSaved();
    } catch (e: any) {
      toast.error("Não foi possível salvar a peça", { description: e.message, duration: 8000 });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.4)" }}
      onClick={(e) => { if (e.target === e.currentTarget && !salvando) onClose(); }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full flex flex-col" style={{ maxWidth: 820, maxHeight: "92vh" }}>
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: "1px solid #F3F4F6" }}>
          <div>
            <p style={{ fontSize: 16, fontWeight: 700, color: "#1A1F2E" }}>Editar peça</p>
            <p style={{ fontSize: 12, color: "#6B7280" }}>
              SKU <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontWeight: 600, color: "#1A1F2E" }}>{antes?.sku ?? "…"}</span> · o SKU não muda
            </p>
          </div>
          <button onClick={onClose} disabled={salvando} className="p-1.5 rounded-lg hover:bg-gray-100"><X size={18} style={{ color: "#6B7280" }} /></button>
        </div>

        {erroCarga ? (
          <div className="p-6 flex items-center gap-2" style={{ color: "#B91C1C", fontSize: 13 }}><AlertCircle size={16} /> {erroCarga}</div>
        ) : !antes ? (
          <div className="p-10 text-center" style={{ fontSize: 13, color: "#6B7280" }}>Carregando…</div>
        ) : (
          <div className="overflow-y-auto px-6 py-5 grid grid-cols-2 gap-6">
            {/* Esquerda: dados gerais */}
            <div className="space-y-4">
              <div>
                <label style={label}>Nome do produto *</label>
                <input value={nome} onChange={(e) => setNome(e.target.value)} style={input} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={label}>Categoria</label>
                  <select className="field-input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                    <option value="">—</option>
                    {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={label}>Marca</label>
                  <select className="field-input" value={brandId} onChange={(e) => setBrandId(e.target.value)}>
                    <option value="">—</option>
                    {marcas.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={label}>Unidade</label>
                  <select className="field-input" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                    {unidades.map((u) => <option key={u.id} value={u.id}>{u.description} ({u.code})</option>)}
                  </select>
                </div>
                <div>
                  <label style={label}>Localização</label>
                  <input value={localizacao} onChange={(e) => setLocalizacao(e.target.value)} placeholder="Ex: Prateleira B3" style={input} />
                </div>
              </div>
              <div>
                <label style={label}>Modelos compatíveis</label>
                <div className="rounded-lg p-3" style={{ border: "1px solid #E5E7EB" }}>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {modelos.length === 0 && <span style={{ fontSize: 12, color: "#9CA3AF" }}>Nenhum modelo marcado.</span>}
                    {modelos.map((id) => (
                      <span key={id} className="flex items-center gap-1 px-2 py-0.5 rounded-full text-white text-xs" style={{ background: "#F97316" }}>
                        {versoes.find((x) => x.id === id)?.label ?? "…"}
                        <button onClick={() => setModelos(modelos.filter((m) => m !== id))}><X size={10} /></button>
                      </span>
                    ))}
                  </div>
                  <input value={buscaModelo} onChange={(e) => setBuscaModelo(e.target.value)} placeholder="Buscar modelo para adicionar…"
                    style={{ ...input, padding: "6px 10px", fontSize: 12, marginBottom: 6 }} />
                  <div className="flex flex-wrap gap-1" style={{ maxHeight: 96, overflowY: "auto" }}>
                    {versoesFiltradas.map((v) => (
                      <button key={v.id} onClick={() => setModelos([...modelos, v.id])}
                        className="flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
                        <Plus size={9} /> {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Direita: preço e estoque */}
            <div className="space-y-4">
              <div className="rounded-xl p-4 space-y-3" style={{ background: "#FFF7ED", border: "1px solid #FED7AA" }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>Preço</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label style={label}>Entrada (custo) R$</label>
                    <input inputMode="decimal" value={entradaStr} onChange={(e) => setEntradaStr(e.target.value)} style={input} />
                  </div>
                  <div>
                    <label style={label}>Venda R$</label>
                    <input inputMode="decimal" value={vendaStr} onChange={(e) => setVendaStr(e.target.value)} style={{ ...input, fontWeight: 600 }} />
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span style={{ fontSize: 12, color: "#6B7280" }}>Margem</span>
                  <b style={{ fontSize: 13, color: margem < 0 ? "#DC2626" : "#EA580C" }}>{margem}%</b>
                  <span style={{ fontSize: 12, color: "#6B7280" }}>· lucro {money(venda - entrada)} por unidade</span>
                  <span className="ml-auto flex gap-1">
                    {[30, 50, 80, 100].map((m) => (
                      <button key={m} onClick={() => aplicarMargem(m)} className="px-2 py-0.5 rounded-full text-xs"
                        style={{ border: "1px solid #FDBA74", color: "#C2410C", background: "white" }}>{m}%</button>
                    ))}
                  </span>
                </div>
                <p style={{ fontSize: 11, color: "#9A3412" }}>Mudar preço ou custo exige permissão no seu usuário.</p>
              </div>

              <div className="rounded-xl p-4 space-y-3" style={{ border: "1px solid #E5E7EB" }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>Estoque</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label style={label}>Quantidade em estoque</label>
                    <input inputMode="numeric" value={qtdStr} onChange={(e) => setQtdStr(e.target.value.replace(/\D/g, ""))} style={input} />
                  </div>
                  <div>
                    <label style={label}>Estoque mínimo</label>
                    <input inputMode="numeric" value={minStr} onChange={(e) => setMinStr(e.target.value.replace(/\D/g, ""))} style={input} />
                  </div>
                </div>
                {diferenca !== 0 && (
                  <div className="rounded-lg p-3" style={{ background: diferenca > 0 ? "#F0FDF4" : "#FEF2F2" }}>
                    <p style={{ fontSize: 12, color: "#374151", marginBottom: 6 }}>
                      Vai registrar um <b>ajuste de {diferenca > 0 ? "entrada" : "saída"} de {Math.abs(diferenca)} unidade(s)</b> ({qtdAtual} → {qtdNova}).
                      Fica no histórico de movimentos com o motivo.
                    </p>
                    <label style={label}>Motivo do ajuste *</label>
                    <input value={motivoAjuste} onChange={(e) => setMotivoAjuste(e.target.value)} placeholder="Ex: contagem do estoque, peça avariada, erro no cadastro"
                      style={input} />
                  </div>
                )}
                <p style={{ fontSize: 11, color: "#9CA3AF" }}>Entrada de compra com nota continua sendo pela Importação de NF-e.</p>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 px-6 py-4" style={{ borderTop: "1px solid #F3F4F6" }}>
          <button onClick={onClose} disabled={salvando} className="px-4 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
          <button onClick={salvar} disabled={salvando || !antes}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvando || !antes ? 0.6 : 1 }}>
            <Save size={14} /> {salvando ? "Salvando..." : "Salvar alterações"}
          </button>
        </div>
      </div>
    </div>
  );
}
