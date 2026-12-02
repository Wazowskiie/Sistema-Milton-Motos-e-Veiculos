import React, { useEffect, useState } from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { TrendingUp, TrendingDown, DollarSign, AlertTriangle, Plus, Check } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import {
  fetchContas, pagarConta, criarConta, fetchFluxoProjetado, type Conta,
} from "../../lib/financeiroData";

type AbaFin = "visao_geral" | "contas_pagar" | "contas_receber" | "fluxo";

const STATUS_CONTA = {
  aberta:  { label: "Em aberto",  color: "#3B82F6", bg: "#DBEAFE" },
  paga:    { label: "Paga",       color: "#22C55E", bg: "#D1FAE5" },
  vencida: { label: "Vencida",    color: "#EF4444", bg: "#FEE2E2" },
};

export function Financeiro() {
  const { membership } = useAuth();
  const [aba, setAba] = useState<AbaFin>("visao_geral");
  const [contasPagar, setContasPagar] = useState<Conta[]>([]);
  const [contasReceber, setContasReceber] = useState<Conta[]>([]);
  const [fluxo, setFluxo] = useState<{ mes: string; entradas: number; saidas: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [novaModal, setNovaModal] = useState<"pagar" | "receber" | null>(null);
  const [formNova, setFormNova] = useState({ descricao: "", valor: "", vencimento: "" });
  const [salvando, setSalvando] = useState(false);

  async function carregar() {
    if (!membership?.branchId) return;
    setLoading(true);
    try {
      const [pag, rec, fl] = await Promise.all([
        fetchContas(membership.companyId, membership.branchId, "payable"),
        fetchContas(membership.companyId, membership.branchId, "receivable"),
        fetchFluxoProjetado(membership.companyId, membership.branchId),
      ]);
      setContasPagar(pag); setContasReceber(rec); setFluxo(fl);
    } catch (e: any) {
      toast.error("Erro ao carregar financeiro", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, [membership]);

  const totalPagar = contasPagar.filter(c => c.status !== "paga").reduce((s, c) => s + c.valor, 0);
  const totalReceber = contasReceber.filter(c => c.status !== "paga").reduce((s, c) => s + c.valor, 0);
  const vencidas = contasPagar.filter(c => c.status === "vencida").length + contasReceber.filter(c => c.status === "vencida").length;
  const saldoProjetado = totalReceber - totalPagar;

  async function marcarPaga(conta: Conta) {
    try {
      await pagarConta(conta.id, conta.valor);
      toast.success("Conta baixada com sucesso!");
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível dar baixa", { description: e.message, duration: 8000 });
    }
  }

  async function adicionarConta(tipo: "pagar" | "receber") {
    if (!membership?.branchId || !formNova.descricao || !formNova.valor) { toast.error("Preencha descrição e valor."); return; }
    setSalvando(true);
    try {
      await criarConta({
        companyId: membership.companyId, branchId: membership.branchId,
        direction: tipo === "pagar" ? "payable" : "receivable",
        descricao: formNova.descricao, valor: +formNova.valor, vencimento: formNova.vencimento,
      });
      toast.success("Conta adicionada!");
      setNovaModal(null);
      setFormNova({ descricao: "", valor: "", vencimento: "" });
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível adicionar", { description: e.message, duration: 8000 });
    } finally {
      setSalvando(false);
    }
  }

  const abas: { id: AbaFin; label: string }[] = [
    { id: "visao_geral", label: "Visão Geral" },
    { id: "contas_pagar", label: `Contas a Pagar (${contasPagar.filter(c => c.status !== "paga").length})` },
    { id: "contas_receber", label: `Contas a Receber (${contasReceber.filter(c => c.status !== "paga").length})` },
    { id: "fluxo", label: "Fluxo Projetado" },
  ];

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando financeiro...</div>;

  return (
    <div className="space-y-4">
      {vencidas > 0 && (
        <div className="rounded-xl px-5 py-3 flex items-center gap-3" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.25)" }}>
          <AlertTriangle size={16} style={{ color: "#EF4444" }} />
          <p style={{ fontSize: 13, fontWeight: 600, color: "#991B1B" }}>
            {vencidas} conta{vencidas > 1 ? "s" : ""} vencida{vencidas > 1 ? "s" : ""} — regularize o quanto antes para evitar juros.
          </p>
        </div>
      )}

      <div className="bg-white rounded-xl p-4" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="flex gap-1 rounded-lg p-1" style={{ background: "#F3F4F6" }}>
          {abas.map(a => (
            <button key={a.id} onClick={() => setAba(a.id)}
              className="px-4 py-2 rounded-md text-sm transition-colors"
              style={{ background: aba === a.id ? "white" : "transparent", color: aba === a.id ? "#1A1F2E" : "#6B7280", fontWeight: aba === a.id ? 600 : 400, boxShadow: aba === a.id ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}>
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {aba === "visao_geral" && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: "A Pagar (em aberto)", value: `R$ ${totalPagar.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`, color: "#EF4444", icon: <TrendingDown size={20} /> },
              { label: "A Receber (em aberto)", value: `R$ ${totalReceber.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`, color: "#22C55E", icon: <TrendingUp size={20} /> },
              { label: "Saldo Projetado", value: `R$ ${Math.abs(saldoProjetado).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`, color: saldoProjetado >= 0 ? "#F97316" : "#EF4444", icon: <DollarSign size={20} /> },
              { label: "Contas Vencidas", value: `${vencidas}`, color: "#F59E0B", icon: <AlertTriangle size={20} /> },
            ].map(k => (
              <div key={k.label} className="bg-white rounded-xl p-4 flex gap-3 items-start" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
                <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: k.color + "15" }}>
                  <span style={{ color: k.color }}>{k.icon}</span>
                </div>
                <div>
                  <p style={{ fontSize: 11, color: "#6B7280" }}>{k.label}</p>
                  <p style={{ fontSize: 18, fontWeight: 700, color: k.color }}>{k.value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E", marginBottom: 12 }}>Próximos a pagar</p>
              {contasPagar.filter(c => c.status !== "paga").length === 0 ? (
                <p style={{ fontSize: 12, color: "#9CA3AF" }}>Nada em aberto.</p>
              ) : (
                <div className="space-y-2">
                  {contasPagar.filter(c => c.status !== "paga").slice(0, 4).map(c => (
                    <div key={c.id} className="flex items-center justify-between p-2.5 rounded-xl" style={{ background: c.status === "vencida" ? "#FEF2F2" : "#F9FAFB" }}>
                      <div className="flex-1 min-w-0">
                        <p style={{ fontSize: 12, fontWeight: 500, color: "#1A1F2E" }} className="truncate">{c.descricao}</p>
                        <p style={{ fontSize: 11, color: "#9CA3AF" }}>Venc: {new Date(c.vencimento).toLocaleDateString("pt-BR")}</p>
                      </div>
                      <div className="text-right ml-3 shrink-0">
                        <p style={{ fontSize: 13, fontWeight: 700, color: c.status === "vencida" ? "#EF4444" : "#1A1F2E" }}>R$ {c.valor.toFixed(2)}</p>
                        <span className="text-xs px-1.5 py-0.5 rounded-full" style={{ background: STATUS_CONTA[c.status].bg, color: STATUS_CONTA[c.status].color }}>{STATUS_CONTA[c.status].label}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E", marginBottom: 12 }}>Próximos a receber</p>
              {contasReceber.filter(c => c.status !== "paga").length === 0 ? (
                <p style={{ fontSize: 12, color: "#9CA3AF" }}>Nada em aberto.</p>
              ) : (
                <div className="space-y-2">
                  {contasReceber.filter(c => c.status !== "paga").slice(0, 4).map(c => (
                    <div key={c.id} className="flex items-center justify-between p-2.5 rounded-xl" style={{ background: "#F9FAFB" }}>
                      <div className="flex-1 min-w-0">
                        <p style={{ fontSize: 12, fontWeight: 500, color: "#1A1F2E" }} className="truncate">{c.descricao}</p>
                        <p style={{ fontSize: 11, color: "#9CA3AF" }}>Venc: {new Date(c.vencimento).toLocaleDateString("pt-BR")}</p>
                      </div>
                      <div className="text-right ml-3 shrink-0">
                        <p style={{ fontSize: 13, fontWeight: 700, color: "#22C55E" }}>R$ {c.valor.toFixed(2)}</p>
                        <span style={{ fontSize: 11, color: "#9CA3AF" }}>{c.categoria}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {aba === "contas_pagar" && (
        <ContasTabela titulo="Contas a Pagar" contas={contasPagar} onPagar={marcarPaga} onAdicionar={() => setNovaModal("pagar")} />
      )}

      {aba === "contas_receber" && (
        <ContasTabela titulo="Contas a Receber" contas={contasReceber} onPagar={marcarPaga} onAdicionar={() => setNovaModal("receber")} receber />
      )}

      {aba === "fluxo" && (
        <div className="space-y-4">
          <p style={{ fontSize: 12, color: "#9CA3AF" }}>
            Isso é uma projeção do que ainda está em aberto por mês de vencimento — não é histórico do que já
            entrou/saiu (esse seria outro relatório, olhando vendas e caixa já fechados).
          </p>
          {fluxo.length === 0 ? (
            <div className="bg-white rounded-xl" style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
              Nenhuma conta em aberto pra projetar ainda.
            </div>
          ) : (
            <>
              <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
                <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E", marginBottom: 16 }}>Fluxo Projetado por Mês</p>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={fluxo}>
                    <defs>
                      <linearGradient id="gradEntradas" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradSaidas" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#EF4444" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                    <XAxis dataKey="mes" tick={{ fontSize: 12, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} tickFormatter={v => `R$${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: number) => [`R$ ${v.toLocaleString("pt-BR")}`, ""]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                    <Area type="monotone" dataKey="entradas" stroke="#22C55E" strokeWidth={2} fill="url(#gradEntradas)" name="Entradas" />
                    <Area type="monotone" dataKey="saidas" stroke="#EF4444" strokeWidth={2} fill="url(#gradSaidas)" name="Saídas" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${fluxo.length}, 1fr)` }}>
                {fluxo.map(f => (
                  <div key={f.mes} className="bg-white rounded-xl p-4 text-center" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
                    <p style={{ fontSize: 12, fontWeight: 600, color: "#1A1F2E", marginBottom: 8 }}>{f.mes}</p>
                    <p style={{ fontSize: 11, color: "#22C55E" }}>↑ R$ {(f.entradas / 1000).toFixed(1)}k</p>
                    <p style={{ fontSize: 11, color: "#EF4444" }}>↓ R$ {(f.saidas / 1000).toFixed(1)}k</p>
                    <div className="mt-2 pt-2" style={{ borderTop: "1px solid #F3F4F6" }}>
                      <p style={{ fontSize: 12, fontWeight: 700, color: f.entradas - f.saidas > 0 ? "#22C55E" : "#EF4444" }}>
                        = R$ {((f.entradas - f.saidas) / 1000).toFixed(1)}k
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {novaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 16 }}>
              Nova conta a {novaModal === "pagar" ? "pagar" : "receber"}
            </p>
            <div className="space-y-3">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 3 }}>Descrição *</label>
                <input value={formNova.descricao} onChange={e => setFormNova(v => ({ ...v, descricao: e.target.value }))}
                  placeholder="Ex: Aluguel do ponto — Jun/26"
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 3 }}>Valor *</label>
                  <div className="flex items-center gap-1 rounded-lg px-2" style={{ border: "1px solid #E5E7EB" }}>
                    <span style={{ fontSize: 12, color: "#9CA3AF" }}>R$</span>
                    <input type="number" value={formNova.valor} onChange={e => setFormNova(v => ({ ...v, valor: e.target.value }))}
                      placeholder="0,00" style={{ width: "100%", border: "none", outline: "none", fontSize: 14, fontWeight: 700, padding: "8px 4px", color: "#1A1F2E" }} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 3 }}>Vencimento</label>
                  <input type="date" value={formNova.vencimento} onChange={e => setFormNova(v => ({ ...v, vencimento: e.target.value }))}
                    style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
                </div>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setNovaModal(null)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={() => adicionarConta(novaModal)} disabled={salvando}
                className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvando ? 0.6 : 1 }}>
                {salvando ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ContasTabela({ titulo, contas, onPagar, onAdicionar, receber = false }:
  { titulo: string; contas: Conta[]; onPagar: (c: Conta) => void; onAdicionar: () => void; receber?: boolean }) {
  return (
    <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: "1px solid #F3F4F6" }}>
        <div>
          <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>{titulo}</p>
          <p style={{ fontSize: 12, color: "#6B7280" }}>
            Total em aberto: <strong style={{ color: receber ? "#22C55E" : "#EF4444" }}>
              R$ {contas.filter(c => c.status !== "paga").reduce((s, c) => s + c.valor, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </strong>
          </p>
        </div>
        <button onClick={onAdicionar} className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#F97316" }}>
          <Plus size={14} /> Adicionar
        </button>
      </div>
      {contas.length === 0 ? (
        <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Nenhuma conta cadastrada ainda.</div>
      ) : (
        <table className="w-full">
          <thead>
            <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
              {["Descrição", "Categoria", "Vencimento", "Valor", "Status", ""].map((h, i) => (
                <th key={i} className="px-4 py-3 text-left" style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {contas.map(c => {
              const cfg = STATUS_CONTA[c.status];
              return (
                <tr key={c.id} style={{ borderBottom: "1px solid #F9FAFB", background: c.status === "vencida" ? "rgba(239,68,68,0.02)" : "transparent" }}>
                  <td className="px-4 py-3" style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{c.descricao}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-lg text-xs" style={{ background: "#F3F4F6", color: "#6B7280" }}>{c.categoria}</span>
                  </td>
                  <td className="px-4 py-3" style={{ fontSize: 12, color: c.status === "vencida" ? "#EF4444" : "#6B7280", fontWeight: c.status === "vencida" ? 700 : 400 }}>
                    {new Date(c.vencimento).toLocaleDateString("pt-BR")}
                  </td>
                  <td className="px-4 py-3" style={{ fontSize: 14, fontWeight: 700, color: receber ? "#22C55E" : "#1A1F2E" }}>R$ {c.valor.toFixed(2)}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: cfg.bg, color: cfg.color }}>{cfg.label}</span>
                  </td>
                  <td className="px-4 py-3">
                    {c.status !== "paga" && (
                      <button onClick={() => onPagar(c)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white"
                        style={{ background: receber ? "#22C55E" : "#3B82F6" }}>
                        <Check size={11} /> {receber ? "Recebido" : "Pagar"}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}