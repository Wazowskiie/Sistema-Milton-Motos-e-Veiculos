import React, { useEffect, useState } from "react";
import { X, Phone, Mail, Building2, Plus, Edit2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchFornecedores, fetchHistoricoFornecedor, alternarStatusFornecedor, criarFornecedor, atualizarFornecedor, excluirFornecedor, type Fornecedor, type CompraFornecedor } from "../../lib/fornecedoresData";
import { maskCNPJ, maskPhone } from "../../lib/masks";

export function Fornecedores() {
  const { membership } = useAuth();
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [loading, setLoading] = useState(true);
  const [detalhes, setDetalhes] = useState<Fornecedor | null>(null);
  const [historico, setHistorico] = useState<CompraFornecedor[]>([]);
  const [carregandoHist, setCarregandoHist] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState<Fornecedor | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [novo, setNovo] = useState({ razao: "", cnpj: "", contato: "", telefone: "", email: "" });

  async function carregar() {
    if (!membership) return;
    setLoading(true);
    try {
      setFornecedores(await fetchFornecedores(membership.companyId));
    } catch (e: any) {
      toast.error("Erro ao carregar fornecedores", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, [membership]);

  async function abrirDetalhes(f: Fornecedor) {
    setDetalhes(f);
    setCarregandoHist(true);
    try {
      setHistorico(await fetchHistoricoFornecedor(membership!.companyId, f.id));
    } catch (e: any) {
      toast.error("Erro ao carregar histórico", { description: e.message });
    } finally {
      setCarregandoHist(false);
    }
  }

  async function toggleAtivo(f: Fornecedor, novoValor: boolean) {
    setFornecedores(prev => prev.map(x => x.id === f.id ? { ...x, ativo: novoValor } : x));
    try {
      await alternarStatusFornecedor(f.id, novoValor);
    } catch (e: any) {
      toast.error("Não foi possível alterar o status", { description: e.message });
      setFornecedores(prev => prev.map(x => x.id === f.id ? { ...x, ativo: !novoValor } : x));
    }
  }

  function abrirNovo() {
    setNovo({ razao: "", cnpj: "", contato: "", telefone: "", email: "" });
    setEditandoId(null);
    setShowForm(true);
  }

  function abrirEdicao(f: Fornecedor) {
    setNovo({ razao: f.razao, cnpj: f.cnpj ? maskCNPJ(f.cnpj) : "", contato: f.contato ?? "", telefone: f.telefone ? maskPhone(f.telefone) : "", email: f.email ?? "" });
    setEditandoId(f.id);
    setShowForm(true);
  }

  async function handleSalvarFornecedor() {
    if (!membership || !novo.razao.trim()) { toast.error("Informe a razão social."); return; }
    const cnpjDigits = novo.cnpj.replace(/\D/g, "");
    if (cnpjDigits && cnpjDigits.length !== 14) {
      toast.error("CNPJ inválido", { description: `Precisa ter 14 dígitos (você digitou ${cnpjDigits.length}). Deixe em branco se não tiver o CNPJ ainda.` });
      return;
    }
    setSalvando(true);
    try {
      const dados = { razao: novo.razao.trim(), cnpj: cnpjDigits, contato: novo.contato, telefone: novo.telefone, email: novo.email };
      if (editandoId) {
        await atualizarFornecedor(editandoId, dados);
        toast.success("Fornecedor atualizado!");
      } else {
        await criarFornecedor({ companyId: membership.companyId, ...dados });
        toast.success("Fornecedor cadastrado!");
      }
      setShowForm(false);
      setEditandoId(null);
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível salvar", { description: e.message, duration: 8000 });
    } finally {
      setSalvando(false);
    }
  }

  async function handleExcluir() {
    if (!excluindo) return;
    try {
      await excluirFornecedor(excluindo.id);
      toast.success("Fornecedor excluído.");
      setExcluindo(null);
      if (detalhes?.id === excluindo.id) setDetalhes(null);
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível excluir", { description: e.message, duration: 8000 });
    }
  }

  return (
    <div className="flex gap-5 relative">
      <div className="flex-1 min-w-0">
        <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: "1px solid #F3F4F6" }}>
            <div>
              <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>Fornecedores</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>{fornecedores.length} cadastrados · {fornecedores.filter(f => f.ativo).length} ativos</p>
            </div>
            <button onClick={abrirNovo}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-white text-sm font-medium" style={{ background: "#F97316" }}>
              <Plus size={14} /> Novo Fornecedor
            </button>
          </div>

          {loading ? (
            <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando fornecedores...</div>
          ) : fornecedores.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Nenhum fornecedor cadastrado ainda.</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                  {["Razão Social", "CNPJ", "Contato", "Última Compra", "Total Comprado", "Status", ""].map(h => (
                    <th key={h} className="px-4 py-3 text-left" style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fornecedores.map(f => (
                  <tr key={f.id}
                    style={{ borderBottom: "1px solid #F9FAFB", cursor: "pointer" }}
                    onClick={() => abrirDetalhes(f)}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "#FAFAFA"}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "white"}
                  >
                    <td className="px-4 py-4">
                      <p style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{f.razao}</p>
                      <p style={{ fontSize: 11, color: "#6B7280" }}>{f.email || "—"}</p>
                    </td>
                    <td className="px-4 py-4" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: "#6B7280" }}>{f.cnpj || "—"}</td>
                    <td className="px-4 py-4">
                      <p style={{ fontSize: 13, color: "#374151" }}>{f.contato || "—"}</p>
                      <p style={{ fontSize: 11, color: "#6B7280" }}>{f.telefone || "—"}</p>
                    </td>
                    <td className="px-4 py-4" style={{ fontSize: 12, color: "#6B7280" }}>{f.ultimaCompra ? new Date(f.ultimaCompra).toLocaleDateString("pt-BR") : "—"}</td>
                    <td className="px-4 py-4" style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>
                      R$ {f.totalComprado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <div className="relative">
                          <input type="checkbox" checked={f.ativo} onChange={e => toggleAtivo(f, e.target.checked)} className="sr-only" />
                          <div className="w-9 h-5 rounded-full transition-colors" style={{ background: f.ativo ? "#22C55E" : "#D1D5DB" }}>
                            <div className="w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform" style={{ left: f.ativo ? "calc(100% - 18px)" : 2 }} />
                          </div>
                        </div>
                        <span style={{ fontSize: 12, color: f.ativo ? "#22C55E" : "#9CA3AF" }}>{f.ativo ? "Ativo" : "Inativo"}</span>
                      </label>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <button onClick={e => { e.stopPropagation(); abrirDetalhes(f); }}
                          className="px-3 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
                          Ver detalhes
                        </button>
                        <button onClick={e => { e.stopPropagation(); abrirEdicao(f); }} title="Editar"
                          className="p-1.5 rounded-lg hover:bg-gray-100">
                          <Edit2 size={13} style={{ color: "#6B7280" }} />
                        </button>
                        <button onClick={e => { e.stopPropagation(); setExcluindo(f); }} title="Excluir"
                          className="p-1.5 rounded-lg hover:bg-red-50">
                          <Trash2 size={13} style={{ color: "#EF4444" }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Gaveta de detalhes */}
      {detalhes && (
        <div className="bg-white rounded-xl p-5 shrink-0" style={{ width: 340, boxShadow: "0 1px 3px rgba(0,0,0,0.08)", alignSelf: "start" }}>
          <div className="flex items-start justify-between mb-4">
            <div>
              <p style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E", lineHeight: 1.3 }}>{detalhes.razao}</p>
              <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#6B7280" }}>{detalhes.cnpj || "—"}</p>
            </div>
            <button onClick={() => setDetalhes(null)} className="p-1 hover:bg-gray-100 rounded-lg">
              <X size={16} style={{ color: "#6B7280" }} />
            </button>
          </div>

          <div className="flex gap-2 mb-4">
            <button onClick={() => abrirEdicao(detalhes)}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
              <Edit2 size={12} /> Editar
            </button>
            <button onClick={() => setExcluindo(detalhes)}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #FEE2E2", color: "#EF4444" }}>
              <Trash2 size={12} /> Excluir
            </button>
          </div>

          <div className="space-y-2 mb-4 p-3 rounded-xl" style={{ background: "#F9FAFB" }}>
            <div className="flex items-center gap-2">
              <Building2 size={13} style={{ color: "#9CA3AF" }} />
              <span style={{ fontSize: 12, color: "#374151" }}>{detalhes.contato || "Sem contato cadastrado"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Phone size={13} style={{ color: "#9CA3AF" }} />
              <span style={{ fontSize: 12, color: "#374151" }}>{detalhes.telefone || "—"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail size={13} style={{ color: "#9CA3AF" }} />
              <span style={{ fontSize: 12, color: "#374151" }}>{detalhes.email || "—"}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-4">
            <div className="rounded-xl p-3 text-center" style={{ background: "rgba(249,115,22,0.08)" }}>
              <p style={{ fontSize: 18, fontWeight: 700, color: "#F97316" }}>
                R$ {(detalhes.totalComprado / 1000).toFixed(1)}k
              </p>
              <p style={{ fontSize: 11, color: "#6B7280" }}>Total comprado</p>
            </div>
            <div className="rounded-xl p-3 text-center" style={{ background: "#F9FAFB" }}>
              <p style={{ fontSize: 18, fontWeight: 700, color: "#1A1F2E" }}>{detalhes.pedidos}</p>
              <p style={{ fontSize: 11, color: "#6B7280" }}>Pedidos</p>
            </div>
          </div>

          <p style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Histórico de Compras</p>
          {carregandoHist ? (
            <p style={{ fontSize: 12, color: "#9CA3AF" }}>Carregando...</p>
          ) : historico.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF" }}>Nenhuma compra registrada ainda. (A tela de Importar NF-e ainda não está ligada — é o que alimentaria isso.)</p>
          ) : (
            <div className="space-y-2">
              {historico.map((h, i) => (
                <div key={i} className="p-3 rounded-xl" style={{ border: "1px solid #F3F4F6" }}>
                  <div className="flex justify-between mb-1">
                    <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#9CA3AF" }}>NF {h.nf}</span>
                    <span style={{ fontSize: 12, color: "#6B7280" }}>{h.data}</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ fontSize: 12, color: "#6B7280" }}>{h.itens} itens</span>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>R$ {h.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal novo/editar fornecedor */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 16 }}>{editandoId ? "Editar Fornecedor" : "Novo Fornecedor"}</p>
            <div className="space-y-3">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Razão Social *</label>
                <input value={novo.razao} onChange={e => setNovo(f => ({ ...f, razao: e.target.value }))}
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} autoFocus />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>CNPJ</label>
                <input value={novo.cnpj} onChange={e => setNovo(f => ({ ...f, cnpj: maskCNPJ(e.target.value) }))} placeholder="00.000.000/0000-00"
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Nome do Contato</label>
                <input value={novo.contato} onChange={e => setNovo(f => ({ ...f, contato: e.target.value }))} placeholder="Ex: Carlos Mendes"
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Telefone</label>
                <input value={novo.telefone} onChange={e => setNovo(f => ({ ...f, telefone: maskPhone(e.target.value) }))} placeholder="(00) 00000-0000"
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>E-mail</label>
                <input value={novo.email} onChange={e => setNovo(f => ({ ...f, email: e.target.value }))}
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => { setShowForm(false); setEditandoId(null); }} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={handleSalvarFornecedor} disabled={salvando}
                className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvando ? 0.6 : 1 }}>
                {salvando ? "Salvando..." : editandoId ? "Salvar alterações" : "Cadastrar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmar exclusão */}
      {excluindo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 8 }}>Excluir fornecedor?</p>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 20 }}>
              "{excluindo.razao}" será apagado do banco. Se ele já tiver compra ou nota vinculada, o banco vai recusar — nesse caso, use o interruptor de Ativo/Inativo em vez de excluir.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setExcluindo(null)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={handleExcluir} className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#EF4444" }}>Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}