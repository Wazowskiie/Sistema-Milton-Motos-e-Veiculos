import React, { useEffect, useState } from "react";
import { X, Phone, Star, AlertTriangle, Plus, Edit2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import {
  fetchClientes, fetchHistoricoCliente, fetchLoyaltyTiers, criarCliente,
  atualizarCliente, excluirCliente, alternarStatusCliente,
  type Cliente, type CompraCliente, type LoyaltyTier,
} from "../../lib/clientesData";
import { maskCPF, maskPhone } from "../../lib/masks";

const fidColors: Record<string, { color: string; bg: string; icon: string }> = {
  "Ouro": { color: "#D97706", bg: "#FEF3C7", icon: "🥇" },
  "Prata": { color: "#6B7280", bg: "#F3F4F6", icon: "🥈" },
  "Bronze": { color: "#92400E", bg: "#FEF3C7", icon: "🥉" },
};
function fidStyle(nome: string | null) {
  return (nome && fidColors[nome]) || { color: "#6B7280", bg: "#F3F4F6", icon: "•" };
}

export function Clientes() {
  const { membership } = useAuth();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [tiers, setTiers] = useState<LoyaltyTier[]>([]);
  const [loading, setLoading] = useState(true);
  const [perfil, setPerfil] = useState<Cliente | null>(null);
  const [historico, setHistorico] = useState<CompraCliente[]>([]);
  const [carregandoHist, setCarregandoHist] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState<Cliente | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState({ nome: "", cpfCnpj: "", telefone: "", email: "", loyaltyTierId: "" });

  async function carregar() {
    if (!membership) return;
    setLoading(true);
    try {
      const [cs, ts] = await Promise.all([fetchClientes(membership.companyId), fetchLoyaltyTiers(membership.companyId)]);
      setClientes(cs);
      setTiers(ts);
    } catch (e: any) {
      toast.error("Erro ao carregar clientes", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, [membership]);

  async function abrirPerfil(c: Cliente) {
    setPerfil(c);
    setCarregandoHist(true);
    try {
      setHistorico(await fetchHistoricoCliente(membership!.companyId, c.id));
    } catch (e: any) {
      toast.error("Erro ao carregar histórico", { description: e.message });
    } finally {
      setCarregandoHist(false);
    }
  }

  function abrirNovo() {
    setForm({ nome: "", cpfCnpj: "", telefone: "", email: "", loyaltyTierId: "" });
    setEditandoId(null);
    setShowForm(true);
  }

  function abrirEdicao(c: Cliente) {
    setForm({
      nome: c.nome, cpfCnpj: c.cpfCnpj ? maskCPF(c.cpfCnpj) : "",
      telefone: c.telefone ? maskPhone(c.telefone) : "", email: "", loyaltyTierId: "",
    });
    setEditandoId(c.id);
    setShowForm(true);
  }

  async function handleSalvarCliente() {
    if (!membership || !form.nome.trim()) { toast.error("Informe o nome do cliente."); return; }
    const cpfDigits = form.cpfCnpj.replace(/\D/g, "");
    if (cpfDigits && cpfDigits.length !== 11) {
      toast.error("CPF inválido", { description: `Precisa ter 11 dígitos (você digitou ${cpfDigits.length}). Deixe em branco se não tiver o CPF ainda.` });
      return;
    }
    setSalvando(true);
    try {
      if (editandoId) {
        await atualizarCliente(editandoId, {
          nome: form.nome.trim(), cpfCnpj: cpfDigits, telefone: form.telefone, email: form.email,
          loyaltyTierId: form.loyaltyTierId || null,
        });
        toast.success("Cliente atualizado!");
      } else {
        await criarCliente({
          companyId: membership.companyId, nome: form.nome.trim(), cpfCnpj: cpfDigits,
          telefone: form.telefone, email: form.email, loyaltyTierId: form.loyaltyTierId || tiers[0]?.id || null,
        });
        toast.success("Cliente cadastrado!");
      }
      setShowForm(false); setEditandoId(null);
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
      await excluirCliente(excluindo.id);
      toast.success("Cliente excluído.");
      setExcluindo(null);
      if (perfil?.id === excluindo.id) setPerfil(null);
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível excluir", { description: e.message, duration: 8000 });
    }
  }

  async function toggleAtivo(c: Cliente, ativo: boolean) {
    try {
      await alternarStatusCliente(c.id, ativo);
      toast.success(ativo ? "Cliente reativado." : "Cliente desativado.");
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível alterar", { description: e.message });
    }
  }

  return (
    <div className="flex gap-5">
      <div className="flex-1 min-w-0">
        <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: "1px solid #F3F4F6" }}>
            <div>
              <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>Clientes</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>{clientes.length} cadastrados</p>
            </div>
            <button onClick={abrirNovo}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-white text-sm font-medium" style={{ background: "#F97316" }}>
              <Plus size={14} /> Novo Cliente
            </button>
          </div>

          {loading ? (
            <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando clientes...</div>
          ) : clientes.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Nenhum cliente cadastrado ainda.</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                  {["Nome / CPF", "Telefone", "Última Compra", "Total Gasto", "Fidelidade", "Fiado", "Status", ""].map(h => (
                    <th key={h} className="px-4 py-3 text-left" style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {clientes.map(c => {
                  const fid = fidStyle(c.fidelidade);
                  return (
                    <tr key={c.id} style={{ borderBottom: "1px solid #F9FAFB", cursor: "pointer" }}
                      onClick={() => abrirPerfil(c)}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "#FAFAFA"}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "white"}
                    >
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-semibold shrink-0" style={{ background: "#1A1F2E" }}>
                            {c.nome.split(" ").map(n => n[0]).slice(0, 2).join("")}
                          </div>
                          <div>
                            <p style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{c.nome}</p>
                            <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#9CA3AF" }}>{c.cpfCnpj || "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4" style={{ fontSize: 12, color: "#6B7280" }}>{c.telefone || "—"}</td>
                      <td className="px-4 py-4" style={{ fontSize: 12, color: "#6B7280" }}>{c.ultimaCompra ? new Date(c.ultimaCompra).toLocaleDateString("pt-BR") : "—"}</td>
                      <td className="px-4 py-4" style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>
                        R$ {c.totalGasto.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-4">
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: fid.bg, color: fid.color }}>
                          {fid.icon} {c.fidelidade ?? "—"}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        {c.saldoFiado > 0 ? (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: "#FEF2F2", color: "#EF4444" }}>
                            <AlertTriangle size={10} /> R$ {c.saldoFiado.toFixed(2)}
                          </span>
                        ) : (
                          <span style={{ fontSize: 12, color: "#22C55E" }}>✓ Quitado</span>
                        )}
                      </td>
                      <td className="px-4 py-4" onClick={e => e.stopPropagation()}>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <div className="relative">
                            <input type="checkbox" checked={c.ativo} onChange={e => toggleAtivo(c, e.target.checked)} className="sr-only" />
                            <div className="w-9 h-5 rounded-full transition-colors" style={{ background: c.ativo ? "#22C55E" : "#D1D5DB" }}>
                              <div className="w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform" style={{ left: c.ativo ? "calc(100% - 18px)" : 2 }} />
                            </div>
                          </div>
                        </label>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <button onClick={e => { e.stopPropagation(); abrirPerfil(c); }}
                            className="px-3 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
                            Ver perfil
                          </button>
                          <button onClick={e => { e.stopPropagation(); abrirEdicao(c); }} title="Editar" className="p-1.5 rounded-lg hover:bg-gray-100">
                            <Edit2 size={13} style={{ color: "#6B7280" }} />
                          </button>
                          <button onClick={e => { e.stopPropagation(); setExcluindo(c); }} title="Excluir" className="p-1.5 rounded-lg hover:bg-red-50">
                            <Trash2 size={13} style={{ color: "#EF4444" }} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Gaveta de perfil */}
      {perfil && (
        <div className="bg-white rounded-xl p-5 shrink-0" style={{ width: 340, boxShadow: "0 1px 3px rgba(0,0,0,0.08)", alignSelf: "start" }}>
          <div className="flex items-start justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold" style={{ background: "#1A1F2E" }}>
                {perfil.nome.split(" ").map(n => n[0]).slice(0, 2).join("")}
              </div>
              <div>
                <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>{perfil.nome}</p>
                <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#6B7280" }}>{perfil.cpfCnpj || "—"}</p>
              </div>
            </div>
            <button onClick={() => setPerfil(null)} className="p-1 hover:bg-gray-100 rounded-lg">
              <X size={16} style={{ color: "#6B7280" }} />
            </button>
          </div>

          <div className="flex gap-2 mb-4">
            <button onClick={() => abrirEdicao(perfil)}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
              <Edit2 size={12} /> Editar
            </button>
            <button onClick={() => setExcluindo(perfil)}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #FEE2E2", color: "#EF4444" }}>
              <Trash2 size={12} /> Excluir
            </button>
          </div>

          <div className="space-y-1.5 p-3 rounded-xl mb-4" style={{ background: "#F9FAFB" }}>
            <div className="flex items-center gap-2">
              <Phone size={13} style={{ color: "#9CA3AF" }} />
              <span style={{ fontSize: 12, color: "#374151" }}>{perfil.telefone || "Sem telefone"}</span>
            </div>
            <div className="flex items-center gap-2">
              <Star size={13} style={{ color: "#9CA3AF" }} />
              <span style={{ fontSize: 12, color: "#374151" }}>Fidelidade: {fidStyle(perfil.fidelidade).icon} {perfil.fidelidade ?? "—"}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-4">
            <div className="rounded-xl p-3 text-center" style={{ background: "rgba(249,115,22,0.08)" }}>
              <p style={{ fontSize: 16, fontWeight: 700, color: "#F97316" }}>
                R$ {(perfil.totalGasto / 1000).toFixed(1)}k
              </p>
              <p style={{ fontSize: 11, color: "#6B7280" }}>Total gasto</p>
            </div>
            <div className="rounded-xl p-3 text-center" style={{ background: perfil.saldoFiado > 0 ? "#FEF2F2" : "#F0FDF4" }}>
              <p style={{ fontSize: 16, fontWeight: 700, color: perfil.saldoFiado > 0 ? "#EF4444" : "#22C55E" }}>
                {perfil.saldoFiado > 0 ? `R$ ${perfil.saldoFiado.toFixed(2)}` : "R$ 0,00"}
              </p>
              <p style={{ fontSize: 11, color: "#6B7280" }}>Saldo fiado</p>
            </div>
          </div>

          <p style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Histórico de Compras</p>
          {carregandoHist ? (
            <p style={{ fontSize: 12, color: "#9CA3AF" }}>Carregando...</p>
          ) : historico.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF" }}>Nenhuma compra registrada ainda.</p>
          ) : (
            <div className="space-y-2">
              {historico.map((h, i) => (
                <div key={i} className="p-3 rounded-xl" style={{ border: "1px solid #F3F4F6" }}>
                  <div className="flex justify-between mb-1">
                    <span style={{ fontSize: 12, color: "#6B7280" }}>{h.data}</span>
                    <span className="px-2 py-0.5 rounded-full text-xs" style={{ background: "#F3F4F6", color: "#6B7280" }}>{h.pg}</span>
                  </div>
                  <p style={{ fontSize: 12, color: "#374151", marginBottom: 4 }} className="truncate">{h.itens}</p>
                  <p style={{ fontSize: 13, fontWeight: 700, color: "#1A1F2E" }}>R$ {h.valor.toFixed(2)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal novo/editar cliente */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 16 }}>{editandoId ? "Editar Cliente" : "Novo Cliente"}</p>
            <div className="space-y-3">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Nome *</label>
                <input value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} autoFocus />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>CPF</label>
                <input value={form.cpfCnpj} onChange={e => setForm(f => ({ ...f, cpfCnpj: maskCPF(e.target.value) }))} placeholder="000.000.000-00"
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Telefone</label>
                <input value={form.telefone} onChange={e => setForm(f => ({ ...f, telefone: maskPhone(e.target.value) }))} placeholder="(00) 00000-0000"
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>E-mail</label>
                <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Fidelidade</label>
                <select value={form.loyaltyTierId} onChange={e => setForm(f => ({ ...f, loyaltyTierId: e.target.value }))}
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }}>
                  {tiers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => { setShowForm(false); setEditandoId(null); }} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={handleSalvarCliente} disabled={salvando}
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
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 8 }}>Excluir cliente?</p>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 20 }}>
              "{excluindo.nome}" será apagado do banco. Se ele já tiver venda, OS ou agendamento vinculado, o banco vai recusar — nesse caso, use o interruptor de status pra desativar em vez de excluir.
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