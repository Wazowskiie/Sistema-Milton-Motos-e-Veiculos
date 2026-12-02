import React, { useEffect, useState } from "react";
import { Search, X, Calendar, ShoppingBag, Ban, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import {
  fetchVendas, fetchVendaDetalhe, cancelarVenda, registrarDevolucao, STATUS_LABEL,
  type VendaResumo, type VendaDetalhe, type FiltroVendas,
} from "../../lib/vendasData";

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  finalized: { bg: "#D1FAE5", color: "#065F46" },
  cancelled: { bg: "#FEE2E2", color: "#991B1B" },
  partially_returned: { bg: "#FEF3C7", color: "#92400E" },
  returned: { bg: "#FEE2E2", color: "#991B1B" },
};

export function Vendas() {
  const { membership } = useAuth();
  const [vendas, setVendas] = useState<VendaResumo[]>([]);
  const [loading, setLoading] = useState(true);
  const [detalhe, setDetalhe] = useState<VendaDetalhe | null>(null);
  const [carregandoDetalhe, setCarregandoDetalhe] = useState(false);

  const [filtro, setFiltro] = useState<FiltroVendas>({});
  const [termoInput, setTermoInput] = useState("");

  async function carregar(f: FiltroVendas) {
    if (!membership?.branchId) return;
    setLoading(true);
    try {
      setVendas(await fetchVendas(membership.companyId, membership.branchId, f));
    } catch (e: any) {
      toast.error("Erro ao carregar vendas", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(filtro); }, [membership, filtro.dataInicio, filtro.dataFim, filtro.status]);

  useEffect(() => {
    const t = setTimeout(() => setFiltro(f => ({ ...f, termo: termoInput || undefined })), 350);
    return () => clearTimeout(t);
  }, [termoInput]);

  async function abrirDetalhe(id: string) {
    setCarregandoDetalhe(true);
    setDetalhe(null);
    try {
      setDetalhe(await fetchVendaDetalhe(id));
    } catch (e: any) {
      toast.error("Erro ao carregar venda", { description: e.message });
    } finally {
      setCarregandoDetalhe(false);
    }
  }

  const [cancelando, setCancelando] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const [reporEstoqueCancelamento, setReporEstoqueCancelamento] = useState(true);
  const [salvandoCancelamento, setSalvandoCancelamento] = useState(false);

  const [devolvendo, setDevolvendo] = useState(false);
  const [itensDevolucao, setItensDevolucao] = useState<Record<string, number>>({});
  const [motivoDevolucao, setMotivoDevolucao] = useState("");
  const [salvandoDevolucao, setSalvandoDevolucao] = useState(false);

  async function confirmarCancelamento() {
    if (!detalhe || !motivoCancelamento.trim()) { toast.error("O motivo é obrigatório."); return; }
    setSalvandoCancelamento(true);
    try {
      const { cashReversed } = await cancelarVenda(detalhe.id, motivoCancelamento.trim(), reporEstoqueCancelamento);
      toast.success(`Venda ${detalhe.code} cancelada.`, {
        description: cashReversed ? undefined : "O caixa daquele dia já estava fechado, então o dinheiro não foi mexido sozinho. Se precisar devolver algo em espécie, registre manualmente (sangria) no Controle de Caixa.",
        duration: cashReversed ? 4000 : 10000,
      });
      setCancelando(false); setMotivoCancelamento("");
      abrirDetalhe(detalhe.id);
      carregar(filtro);
    } catch (e: any) {
      toast.error("Não foi possível cancelar", { description: e.message, duration: 8000 });
    } finally {
      setSalvandoCancelamento(false);
    }
  }

  function abrirDevolucao() {
    setItensDevolucao({});
    setMotivoDevolucao("");
    setDevolvendo(true);
  }

  async function confirmarDevolucao() {
    if (!detalhe) return;
    const itens = Object.entries(itensDevolucao).filter(([, qtd]) => qtd > 0).map(([saleItemId, quantidade]) => ({ saleItemId, quantidade }));
    if (itens.length === 0) { toast.error("Selecione ao menos um item pra devolver."); return; }
    if (!motivoDevolucao.trim()) { toast.error("O motivo é obrigatório."); return; }
    setSalvandoDevolucao(true);
    try {
      await registrarDevolucao(detalhe.id, itens, motivoDevolucao.trim(), detalhe.cashSessionId);
      toast.success("Devolução registrada!");
      setDevolvendo(false);
      abrirDetalhe(detalhe.id);
      carregar(filtro);
    } catch (e: any) {
      toast.error("Não foi possível registrar a devolução", { description: e.message, duration: 8000 });
    } finally {
      setSalvandoDevolucao(false);
    }
  }

  const totalPeriodo = vendas.filter(v => v.status === "finalized").reduce((s, v) => s + v.total, 0);

  return (
    <div className="flex gap-5">
      <div className="flex-1 min-w-0 space-y-4">
        <div className="bg-white rounded-xl p-4 flex items-center gap-3 flex-wrap" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-center gap-2 rounded-lg px-3 py-2 flex-1 min-w-[200px]" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
            <Search size={15} style={{ color: "#9CA3AF" }} />
            <input value={termoInput} onChange={e => setTermoInput(e.target.value)} placeholder="Buscar por nº da venda..."
              style={{ background: "none", border: "none", outline: "none", fontSize: 13, color: "#374151", flex: 1 }} />
          </div>
          <div className="flex items-center gap-2">
            <Calendar size={14} style={{ color: "#9CA3AF" }} />
            <input type="date" value={filtro.dataInicio ?? ""} onChange={e => setFiltro(f => ({ ...f, dataInicio: e.target.value || undefined }))}
              style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: "6px 8px", fontSize: 12 }} />
            <span style={{ fontSize: 12, color: "#9CA3AF" }}>até</span>
            <input type="date" value={filtro.dataFim ?? ""} onChange={e => setFiltro(f => ({ ...f, dataFim: e.target.value || undefined }))}
              style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: "6px 8px", fontSize: 12 }} />
          </div>
          <select value={filtro.status ?? ""} onChange={e => setFiltro(f => ({ ...f, status: e.target.value || undefined }))}
            style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: "6px 10px", fontSize: 12 }}>
            <option value="">Todos os status</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        <div className="rounded-xl px-5 py-3 flex items-center gap-6" style={{ background: "rgba(249,115,22,0.08)", border: "1px solid rgba(249,115,22,0.2)" }}>
          <div>
            <p style={{ fontSize: 11, color: "#EA580C" }}>Total (finalizadas, no filtro atual)</p>
            <p style={{ fontSize: 20, fontWeight: 700, color: "#C2410C" }}>R$ {totalPeriodo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
          </div>
          <div style={{ width: 1, height: 32, background: "rgba(249,115,22,0.3)" }} />
          <div>
            <p style={{ fontSize: 11, color: "#EA580C" }}>Quantidade</p>
            <p style={{ fontSize: 16, fontWeight: 600, color: "#C2410C" }}>{vendas.length} vendas</p>
          </div>
        </div>

        <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando vendas...</div>
          ) : vendas.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Nenhuma venda encontrada com esse filtro.</div>
          ) : (
            <table className="w-full">
              <thead>
                <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                  {["Nº Venda", "Data", "Cliente", "Pagamento", "Status", "Total"].map(h => (
                    <th key={h} className="px-4 py-3 text-left" style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vendas.map(v => {
                  const st = STATUS_STYLE[v.status] ?? { bg: "#F3F4F6", color: "#6B7280" };
                  return (
                    <tr key={v.id} onClick={() => abrirDetalhe(v.id)}
                      style={{ borderBottom: "1px solid #F9FAFB", cursor: "pointer" }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "#FAFAFA"}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "white"}>
                      <td className="px-4 py-3" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: "#1A1F2E", fontWeight: 600 }}>{v.code}</td>
                      <td className="px-4 py-3" style={{ fontSize: 12, color: "#6B7280" }}>{new Date(v.soldAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                      <td className="px-4 py-3" style={{ fontSize: 13, color: "#374151" }}>{v.cliente ?? "—"}</td>
                      <td className="px-4 py-3" style={{ fontSize: 12, color: "#6B7280" }}>{v.formasPagamento.join(", ") || "—"}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: st.bg, color: st.color }}>{STATUS_LABEL[v.status] ?? v.status}</span>
                      </td>
                      <td className="px-4 py-3" style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E" }}>R$ {v.total.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {(carregandoDetalhe || detalhe) && (
        <div className="bg-white rounded-xl p-5 shrink-0" style={{ width: 340, boxShadow: "0 1px 3px rgba(0,0,0,0.08)", alignSelf: "start" }}>
          {carregandoDetalhe ? (
            <p style={{ fontSize: 13, color: "#9CA3AF" }}>Carregando...</p>
          ) : detalhe && (
            <>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>{detalhe.code}</p>
                  <p style={{ fontSize: 12, color: "#6B7280" }}>{new Date(detalhe.soldAt).toLocaleString("pt-BR")}</p>
                </div>
                <button onClick={() => setDetalhe(null)} className="p-1 hover:bg-gray-100 rounded-lg"><X size={16} style={{ color: "#6B7280" }} /></button>
              </div>

              <div className="space-y-1 p-3 rounded-xl mb-4" style={{ background: "#F9FAFB" }}>
                <p style={{ fontSize: 12, color: "#374151" }}>Cliente: {detalhe.cliente ?? "Não identificado"}</p>
                <p style={{ fontSize: 12, color: "#374151" }}>Vendedor: {detalhe.vendedor ?? "—"}</p>
                <p style={{ fontSize: 12, color: "#374151" }}>Pagamento: {detalhe.formasPagamento.join(", ") || "—"}</p>
              </div>

              <div className="flex items-center gap-2 mb-3">
                <ShoppingBag size={13} style={{ color: "#9CA3AF" }} />
                <p style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Itens</p>
              </div>
              <div className="space-y-1.5 mb-4">
                {detalhe.itens.map((i, idx) => (
                  <div key={idx} className="flex justify-between p-2 rounded-lg" style={{ background: "#F9FAFB" }}>
                    <div>
                      <p style={{ fontSize: 12, color: "#374151" }}>{i.descricao}</p>
                      <p style={{ fontSize: 11, color: "#9CA3AF" }}>
                        {i.quantidade} × R$ {i.precoUnitario.toFixed(2)}
                        {i.quantidadeDevolvida > 0 && <span style={{ color: "#F59E0B" }}> · {i.quantidadeDevolvida} devolvida(s)</span>}
                      </p>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>R$ {i.total.toFixed(2)}</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between pt-3 mb-4" style={{ borderTop: "2px solid #F3F4F6" }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E" }}>Total</span>
                <span style={{ fontSize: 18, fontWeight: 700, color: "#F97316" }}>R$ {detalhe.total.toFixed(2)}</span>
              </div>

              {detalhe.status === "finalized" || detalhe.status === "partially_returned" ? (
                <div className="flex gap-2">
                  <button onClick={abrirDevolucao}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium"
                    style={{ border: "1px solid #FDE68A", color: "#92400E", background: "#FFFBEB" }}>
                    <Undo2 size={13} /> Devolução parcial
                  </button>
                  {detalhe.status === "finalized" && (
                    <button onClick={() => setCancelando(true)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium"
                      style={{ border: "1px solid #FCA5A5", color: "#991B1B", background: "#FEF2F2" }}>
                      <Ban size={13} /> Cancelar venda
                    </button>
                  )}
                </div>
              ) : (
                <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center" }}>Venda {STATUS_LABEL[detalhe.status]?.toLowerCase()} — sem mais ações disponíveis.</p>
              )}
            </>
          )}
        </div>
      )}

      {/* Modal cancelar venda */}
      {cancelando && detalhe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 6 }}>Cancelar venda {detalhe.code}?</p>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 16 }}>
              A venda inteira é cancelada, o caixa é estornado (lançamento reverso, o registro original não é apagado) e você escolhe se o estoque volta.
            </p>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Motivo *</label>
            <textarea value={motivoCancelamento} onChange={e => setMotivoCancelamento(e.target.value)} rows={2} autoFocus
              placeholder="Ex: venda de teste, erro de lançamento, cliente desistiu..."
              style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none", marginBottom: 12 }} />
            <label className="flex items-center gap-2" style={{ fontSize: 13, color: "#374151" }}>
              <input type="checkbox" checked={reporEstoqueCancelamento} onChange={e => setReporEstoqueCancelamento(e.target.checked)} />
              Repor os itens no estoque
            </label>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setCancelando(false)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Voltar</button>
              <button onClick={confirmarCancelamento} disabled={salvandoCancelamento}
                className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#EF4444", opacity: salvandoCancelamento ? 0.6 : 1 }}>
                {salvandoCancelamento ? "Cancelando..." : "Cancelar venda"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal devolução parcial */}
      {devolvendo && detalhe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-[420px] shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 6 }}>Devolução parcial — {detalhe.code}</p>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 16 }}>Escolha a quantidade de cada item que está sendo devolvida.</p>
            <div className="space-y-2 mb-4">
              {detalhe.itens.map(i => {
                const saldo = i.quantidade - i.quantidadeDevolvida;
                if (saldo <= 0) return null;
                return (
                  <div key={i.id} className="flex items-center justify-between p-2 rounded-lg" style={{ background: "#F9FAFB" }}>
                    <div>
                      <p style={{ fontSize: 12, color: "#374151" }}>{i.descricao}</p>
                      <p style={{ fontSize: 11, color: "#9CA3AF" }}>Disponível pra devolver: {saldo}</p>
                    </div>
                    <input type="number" min={0} max={saldo} value={itensDevolucao[i.id] ?? ""} placeholder="0"
                      onChange={e => setItensDevolucao(prev => ({ ...prev, [i.id]: Math.min(saldo, Math.max(0, +e.target.value || 0)) }))}
                      style={{ width: 56, border: "1px solid #E5E7EB", borderRadius: 6, padding: "4px 6px", fontSize: 13, textAlign: "center" }} />
                  </div>
                );
              })}
            </div>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Motivo *</label>
            <textarea value={motivoDevolucao} onChange={e => setMotivoDevolucao(e.target.value)} rows={2}
              placeholder="Ex: produto com defeito, item errado..."
              style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
            <div className="flex gap-3 mt-5">
              <button onClick={() => setDevolvendo(false)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Voltar</button>
              <button onClick={confirmarDevolucao} disabled={salvandoDevolucao}
                className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvandoDevolucao ? 0.6 : 1 }}>
                {salvandoDevolucao ? "Registrando..." : "Confirmar devolução"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}