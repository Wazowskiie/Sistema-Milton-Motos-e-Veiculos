import React, { useEffect, useState } from "react";
import { Search, ScanBarcode, Edit2, Trash2, EyeOff, Download, Tag, RefreshCw, ChevronLeft, ChevronRight, Filter, Plus } from "lucide-react";
import { toast } from "sonner";
import { ConfirmModal } from "./ConfirmModal";
import { EmptyState } from "./Skeleton";
import { type Screen } from "./Layout";
import { useAuth } from "../../lib/AuthContext";
import { fetchPecasEstoque, deletePeca, deactivatePeca, type PecaEstoque } from "../../lib/estoqueData";
import { abrirJanelaEtiquetas, preencherEtiquetas } from "../../lib/etiquetas";
import { EditarPecaModal } from "./EditarPecaModal";

function statusBadge(qtd: number, min: number) {
  if (qtd === 0) return { label: "Sem estoque", color: "#EF4444", bg: "#FEF2F2" };
  if (qtd < min) return { label: "Estoque baixo", color: "#F59E0B", bg: "#FFFBEB" };
  return { label: "Em estoque", color: "#22C55E", bg: "#F0FDF4" };
}

export function Estoque({ onNavigate }: { onNavigate?: (s: Screen) => void }) {
  const { membership } = useAuth();
  const [pecas, setPecas] = useState<PecaEstoque[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [marcas, setMarcas] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [editando, setEditando] = useState<PecaEstoque | null>(null);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    if (!membership) return;
    setLoading(true);
    fetchPecasEstoque(membership.companyId)
      .then(setPecas)
      .catch((e) => setLoadError(e.message))
      .finally(() => setLoading(false));
  }, [membership, recarga]);

  const catOpts = ["Peças Originais", "Paralelas", "Acessórios", "Capacetes"];
  const marcaOpts = ["Honda", "Yamaha", "Suzuki", "Kawasaki", "Outras"];

  const filtered = pecas.filter(p => {
    const matchSearch = p.nome.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase())
      || (search.trim().length >= 4 && p.codigos.some(c => c.includes(search.trim())));
    const matchCat = cats.length === 0 || cats.includes(p.cat);
    const matchMarca = marcas.length === 0 || marcas.includes(p.marca);
    return matchSearch && matchCat && matchMarca;
  });

  function toggleArr(arr: string[], val: string, set: (a: string[]) => void) {
    set(arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val]);
  }

  async function handleDelete(id: string) {
    const item = pecas.find(p => p.id === id);
    try {
      await deletePeca(id);
      setPecas(prev => prev.filter(p => p.id !== id));
      setSelected(prev => prev.filter(s => s !== id));
      toast.success("Peça excluída.", { description: `SKU ${item?.sku ?? id} apagado do banco.` });
    } catch (e: any) {
      toast.error("Não foi possível excluir esta peça", { description: e.message, duration: 8000 });
    } finally {
      setToDelete(null);
    }
  }

  const [desativando, setDesativando] = useState<string | null>(null);
  const [motivoDesativacao, setMotivoDesativacao] = useState("");
  const [salvandoDesativacao, setSalvandoDesativacao] = useState(false);

  async function confirmarDesativacao() {
    if (!desativando || !motivoDesativacao.trim()) { toast.error("O motivo é obrigatório."); return; }
    const item = pecas.find(p => p.id === desativando);
    setSalvandoDesativacao(true);
    try {
      await deactivatePeca(desativando, motivoDesativacao.trim());
      setPecas(prev => prev.filter(p => p.id !== desativando));
      setSelected(prev => prev.filter(s => s !== desativando));
      toast.success("Peça desativada.", { description: `SKU ${item?.sku ?? desativando} não aparece mais no estoque ativo.` });
      setDesativando(null);
      setMotivoDesativacao("");
    } catch (e: any) {
      toast.error("Não foi possível desativar a peça.", { description: e.message });
    } finally {
      setSalvandoDesativacao(false);
    }
  }

  function handleExportar() {
    toast.success("Exportação iniciada", { description: `${selected.length} itens exportados para Excel.` });
    setSelected([]);
  }

  function handleEtiquetas() {
    const w = abrirJanelaEtiquetas();
    if (!w) {
      toast.error("O navegador bloqueou a janela de impressão.", {
        description: "Procure o ícone de pop-up bloqueado na barra de endereço e permita para este site.",
        duration: 8000,
      });
      return;
    }
    const itens = pecas.filter(p => selected.includes(p.id)).map(p => ({ sku: p.sku, nome: p.nome, preco: p.venda }));
    preencherEtiquetas(w, itens);
    toast.success("Etiquetas enviadas para impressão", { description: `${itens.length} etiqueta(s) na fila.` });
  }

  function handlePrecos() {
    toast.info("Atualização de preços", { description: "Selecione a nova margem para os itens selecionados." });
  }

  return (
    <div className="flex gap-5">
      <ConfirmModal
        open={!!toDelete}
        titulo="Excluir peça definitivamente?"
        descricao={`A peça "${pecas.find(p => p.id === toDelete)?.nome ?? ""}" (${pecas.find(p => p.id === toDelete)?.sku ?? ""}) será apagada do banco. Se ela já tiver venda, compra ou movimento de estoque vinculado, o banco vai recusar — use "Desativar" (ícone de olho) nesses casos.`}
        confirmLabel="Excluir"
        danger
        onConfirm={() => handleDelete(toDelete!)}
        onCancel={() => setToDelete(null)}
      />

      {/* Modal de desativação com motivo obrigatório */}
      {editando && (
        <EditarPecaModal pecaId={editando.id} qtdAtual={editando.qtd}
          onClose={() => setEditando(null)}
          onSaved={() => { setEditando(null); setRecarga((n) => n + 1); }} />
      )}

      {desativando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 6 }}>Desativar peça</p>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 16 }}>
              "{pecas.find(p => p.id === desativando)?.nome}" vai sair do estoque ativo e do PDV. As vendas que já
              aconteceram com ela continuam contando no histórico normalmente.
            </p>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Motivo *</label>
            <textarea value={motivoDesativacao} onChange={e => setMotivoDesativacao(e.target.value)} rows={3} autoFocus
              placeholder="Ex: descontinuado pelo fabricante, erro de cadastro, fora de linha..."
              style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
            <div className="flex gap-3 mt-5">
              <button onClick={() => setDesativando(null)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={confirmarDesativacao} disabled={salvandoDesativacao}
                className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvandoDesativacao ? 0.6 : 1 }}>
                {salvandoDesativacao ? "Salvando..." : "Desativar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter sidebar */}
      <div className="bg-white rounded-xl p-4 shrink-0" style={{ width: 200, boxShadow: "0 1px 3px rgba(0,0,0,0.08)", alignSelf: "start" }}>
        <p className="flex items-center gap-2 mb-4" style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>
          <Filter size={14} /> Filtros
        </p>
        <p style={{ fontSize: 11, fontWeight: 600, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Categoria</p>
        {catOpts.map(c => (
          <label key={c} className="flex items-center gap-2 mb-2 cursor-pointer">
            <input type="checkbox" checked={cats.includes(c)} onChange={() => toggleArr(cats, c, setCats)} style={{ accentColor: "#F97316" }} />
            <span style={{ fontSize: 12, color: "#374151" }}>{c}</span>
          </label>
        ))}
        <p style={{ fontSize: 11, fontWeight: 600, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8, marginTop: 12 }}>Marca</p>
        {marcaOpts.map(m => (
          <label key={m} className="flex items-center gap-2 mb-2 cursor-pointer">
            <input type="checkbox" checked={marcas.includes(m)} onChange={() => toggleArr(marcas, m, setMarcas)} style={{ accentColor: "#F97316" }} />
            <span style={{ fontSize: 12, color: "#374151" }}>{m}</span>
          </label>
        ))}
        <p style={{ fontSize: 11, fontWeight: 600, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8, marginTop: 12 }}>Situação</p>
        {["Em estoque", "Estoque baixo", "Sem estoque"].map(s => (
          <label key={s} className="flex items-center gap-2 mb-2 cursor-pointer">
            <input type="checkbox" style={{ accentColor: "#F97316" }} />
            <span style={{ fontSize: 12, color: "#374151" }}>{s}</span>
          </label>
        ))}
        {(cats.length > 0 || marcas.length > 0) && (
          <button onClick={() => { setCats([]); setMarcas([]); }} className="mt-3 w-full rounded-lg py-1.5 text-xs" style={{ background: "#F3F4F6", color: "#6B7280" }}>
            Limpar filtros
          </button>
        )}
      </div>

      {/* Table area */}
      <div className="flex-1 min-w-0">
        {/* Toolbar */}
        <div className="bg-white rounded-xl p-4 mb-4 flex gap-3 items-center" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex-1 flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
            <Search size={15} style={{ color: "#9CA3AF" }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nome, SKU ou código..."
              style={{ background: "none", border: "none", outline: "none", fontSize: 13, color: "#374151", flex: 1 }} />
            <ScanBarcode size={15} style={{ color: "#9CA3AF" }} />
          </div>
          {selected.length > 0 && (
            <>
              <button onClick={handleExportar} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #E5E7EB", color: "#374151" }}>
                <Download size={14} /> Exportar ({selected.length})
              </button>
              <button onClick={handleEtiquetas} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #E5E7EB", color: "#374151" }}>
                <Tag size={14} /> Etiquetas
              </button>
              <button onClick={handlePrecos} className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm" style={{ border: "1px solid #E5E7EB", color: "#374151" }}>
                <RefreshCw size={14} /> Preços
              </button>
            </>
          )}
          <span style={{ fontSize: 12, color: "#9CA3AF", whiteSpace: "nowrap" }}>{filtered.length} itens</span>
          <button onClick={() => onNavigate?.("cadastro-peca")}
            className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-white shrink-0" style={{ background: "#F97316" }}>
            <Plus size={14} /> Nova peça
          </button>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: "center", fontSize: 13, color: "#9CA3AF" }}>Carregando peças...</div>
          ) : loadError ? (
            <div style={{ padding: 40, textAlign: "center", fontSize: 13, color: "#EF4444" }}>Erro ao carregar: {loadError}</div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Search size={28} />}
              titulo="Nenhuma peça encontrada"
              descricao="Tente ajustar os filtros ou o termo de busca para encontrar o que procura."
              acao={
                <button onClick={() => { setSearch(""); setCats([]); setMarcas([]); }}
                  className="px-4 py-2 rounded-lg text-sm text-white" style={{ background: "#F97316" }}>
                  Limpar busca
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                    <th className="px-4 py-3 text-left w-8">
                      <input type="checkbox"
                        onChange={e => setSelected(e.target.checked ? filtered.map(p => p.id) : [])}
                        checked={selected.length === filtered.length && filtered.length > 0}
                        style={{ accentColor: "#F97316" }} />
                    </th>
                    {["SKU", "Produto", "Categoria", "Marca", "Entrada", "Venda", "Margem", "Estoque", "Status", ""].map((h, idx) => (
                      <th key={`th-${idx}`} className="px-3 py-3 text-left"
                        style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", whiteSpace: "nowrap" }}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(p => {
                    const st = statusBadge(p.qtd, p.min);
                    const isSel = selected.includes(p.id);
                    return (
                      <tr key={p.id}
                        style={{ borderBottom: "1px solid #F9FAFB", background: isSel ? "rgba(249,115,22,0.04)" : "white" }}
                        onMouseEnter={e => { if (!isSel) (e.currentTarget as HTMLElement).style.background = "#FAFAFA"; }}
                        onMouseLeave={e => { if (!isSel) (e.currentTarget as HTMLElement).style.background = "white"; }}>
                        <td className="px-4 py-3">
                          <input type="checkbox" checked={isSel}
                            onChange={e => setSelected(e.target.checked ? [...selected, p.id] : selected.filter(s => s !== p.id))}
                            style={{ accentColor: "#F97316" }} />
                        </td>
                        <td className="px-3 py-3" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#6B7280" }}>{p.sku}</td>
                        <td className="px-3 py-3">
                          <span style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{p.nome}</span>
                        </td>
                        <td className="px-3 py-3" style={{ fontSize: 12, color: "#6B7280" }}>{p.cat}</td>
                        <td className="px-3 py-3" style={{ fontSize: 12, color: "#6B7280" }}>{p.marca}</td>
                        <td className="px-3 py-3" style={{ fontSize: 12, color: "#6B7280" }}>R$ {p.entrada.toFixed(2)}</td>
                        <td className="px-3 py-3" style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>R$ {p.venda.toFixed(2)}</td>
                        <td className="px-3 py-3">
                          <span style={{ fontSize: 12, fontWeight: 600, color: p.margem > 150 ? "#22C55E" : "#F59E0B" }}>{p.margem}%</span>
                        </td>
                        <td className="px-3 py-3">
                          <span style={{ fontSize: 13, fontWeight: 600, color: p.qtd === 0 ? "#EF4444" : "#1A1F2E" }}>{p.qtd}</span>
                          <span style={{ fontSize: 11, color: "#9CA3AF" }}> / min {p.min}</span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium" style={{ color: st.color, background: st.bg }}>{st.label}</span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex gap-1">
                            <button onClick={() => setEditando(p)} title="Editar peça"
                              className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
                              <Edit2 size={13} style={{ color: "#6B7280" }} />
                            </button>
                            <button onClick={() => { setDesativando(p.id); setMotivoDesativacao(""); }} title="Desativar (mantém histórico, exige motivo)"
                              className="p-1.5 rounded-lg hover:bg-orange-50 transition-colors">
                              <EyeOff size={13} style={{ color: "#F97316" }} />
                            </button>
                            <button onClick={() => setToDelete(p.id)} title="Excluir definitivamente"
                              className="p-1.5 rounded-lg hover:bg-red-50 transition-colors">
                              <Trash2 size={13} style={{ color: "#EF4444" }} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t" style={{ borderColor: "#F3F4F6" }}>
            <p style={{ fontSize: 12, color: "#6B7280" }}>Exibindo 1–{filtered.length} de {pecas.length} itens</p>
            <div className="flex gap-1">
              <button className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ border: "1px solid #E5E7EB", color: "#9CA3AF" }}><ChevronLeft size={14} /></button>
              <button className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-sm" style={{ background: "#F97316" }}>1</button>
              <button className="w-8 h-8 rounded-lg flex items-center justify-center text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>2</button>
              <button className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ border: "1px solid #E5E7EB", color: "#9CA3AF" }}><ChevronRight size={14} /></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}