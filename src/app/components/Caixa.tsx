import React, { useEffect, useState } from "react";
import { DollarSign, TrendingUp, TrendingDown, Lock, Unlock, Plus, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchCashRegisters, fetchOpenSession, openCashSession, fetchPaymentMethods, type CashRegister, type OpenSession, type PaymentMethod } from "../../lib/salesData";
import { fetchCashMovements, registerWithdrawal, registerSupply, registerExpense, closeCashSession, type CashMovement } from "../../lib/caixaData";

const MOV_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  sale:        { label: "Venda",       color: "#22C55E", bg: "#D1FAE5" },
  supply:      { label: "Suprimento",  color: "#3B82F6", bg: "#DBEAFE" },
  withdrawal:  { label: "Sangria",     color: "#F59E0B", bg: "#FEF3C7" },
  expense:     { label: "Despesa",     color: "#EF4444", bg: "#FEE2E2" },
  opening:     { label: "Abertura",    color: "#3B82F6", bg: "#DBEAFE" },
  refund:      { label: "Estorno",     color: "#EF4444", bg: "#FEE2E2" },
};
function cfgFor(type: string) { return MOV_CONFIG[type] ?? { label: type, color: "#6B7280", bg: "#F3F4F6" }; }

export function Caixa() {
  const { membership } = useAuth();
  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [selectedRegister, setSelectedRegister] = useState("");
  const [session, setSession] = useState<OpenSession | null>(null);
  const [movs, setMovs] = useState<CashMovement[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [modal, setModal] = useState<"abertura" | "sangria" | "suprimento" | "saida" | null>(null);
  const [formMov, setFormMov] = useState({ descricao: "", valor: "" });
  const [valorAbertura, setValorAbertura] = useState("");
  const [confirmFechamento, setConfirmFechamento] = useState(false);
  const [contagemDinheiro, setContagemDinheiro] = useState("");
  const [motivoDiferenca, setMotivoDiferenca] = useState("");

  async function carregarSessaoEMovs(registerId: string) {
    const s = await fetchOpenSession(registerId);
    setSession(s);
    if (s) setMovs(await fetchCashMovements(s.id));
    else setMovs([]);
  }

  useEffect(() => {
    if (!membership?.branchId) return;
    setLoading(true);
    Promise.all([fetchCashRegisters(membership.branchId), fetchPaymentMethods(membership.companyId)])
      .then(async ([regs, methods]) => {
        setRegisters(regs);
        setPaymentMethods(methods);
        if (regs.length > 0) {
          setSelectedRegister(regs[0].id);
          await carregarSessaoEMovs(regs[0].id);
        }
      })
      .catch((e) => toast.error("Erro ao carregar caixa", { description: e.message }))
      .finally(() => setLoading(false));
  }, [membership]);

  const cashMethod = paymentMethods.find((m) => m.code === "cash");
  const entradas = movs.filter(m => m.direction === "in").reduce((s, m) => s + m.amount, 0);
  const saidas = movs.filter(m => m.direction === "out").reduce((s, m) => s + m.amount, 0);
  const saldoAtual = entradas - saidas;
  const saldoDinheiro = movs
    .filter(m => m.type === "opening" || m.type === "supply" || m.type === "withdrawal" || m.type === "expense" || m.paymentMethodName === cashMethod?.name)
    .reduce((s, m) => s + (m.direction === "in" ? m.amount : -m.amount), 0);

  async function abrirCaixa() {
    if (!valorAbertura || +valorAbertura < 0) { toast.error("Informe o valor de abertura."); return; }
    setBusy(true);
    try {
      await openCashSession(selectedRegister, +valorAbertura);
      await carregarSessaoEMovs(selectedRegister);
      setModal(null);
      setValorAbertura("");
      toast.success(`Caixa aberto com R$ ${(+valorAbertura).toFixed(2)} de troco.`);
    } catch (e: any) {
      toast.error("Não foi possível abrir o caixa", { description: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function registrarMov(tipo: "sangria" | "suprimento" | "saida") {
    if (!session || !formMov.descricao || !formMov.valor || +formMov.valor <= 0) {
      toast.error("Preencha descrição e valor."); return;
    }
    setBusy(true);
    try {
      const fn = tipo === "sangria" ? registerWithdrawal : tipo === "suprimento" ? registerSupply : registerExpense;
      await fn(session.id, +formMov.valor, formMov.descricao);
      await carregarSessaoEMovs(selectedRegister);
      toast.success(`Registrado: R$ ${(+formMov.valor).toFixed(2)}`);
      setFormMov({ descricao: "", valor: "" });
      setModal(null);
    } catch (e: any) {
      toast.error("Não foi possível registrar", { description: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function fecharCaixa() {
    if (!session || !cashMethod) return;
    setBusy(true);
    try {
      const result = await closeCashSession(session.id, cashMethod.id, +contagemDinheiro || 0, motivoDiferenca || undefined);
      toast.success(
        result.differenceAmount === 0
          ? "Caixa fechado. Sem diferença!"
          : `Caixa fechado com diferença de R$ ${result.differenceAmount.toFixed(2)}.`
      );
      setConfirmFechamento(false);
      setContagemDinheiro(""); setMotivoDiferenca("");
      await carregarSessaoEMovs(selectedRegister);
    } catch (e: any) {
      toast.error("Não foi possível fechar o caixa", { description: e.message, duration: 8000 });
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando caixa...</div>;

  return (
    <div className="space-y-4">
      {/* Status bar */}
      <div className="rounded-xl px-5 py-4 flex items-center gap-4"
        style={{ background: session ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.08)", border: `1px solid ${session ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}` }}>
        <div className="w-3 h-3 rounded-full" style={{ background: session ? "#22C55E" : "#EF4444" }} />
        <div className="flex-1">
          <p style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E" }}>Caixa {session ? "Aberto" : "Fechado"}</p>
          <p style={{ fontSize: 12, color: "#6B7280" }}>
            {session
              ? `Aberto às ${new Date(session.openedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · ${new Date(session.openedAt).toLocaleDateString("pt-BR")}`
              : registers.length === 0 ? "Nenhum caixa cadastrado para esta filial." : "Abra o caixa para iniciar as vendas"}
          </p>
        </div>
        {session ? (
          <button onClick={() => setConfirmFechamento(true)} disabled={busy}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#EF4444", opacity: busy ? 0.6 : 1 }}>
            <Lock size={14} /> Fechar Caixa
          </button>
        ) : registers.length > 0 && (
          <button onClick={() => setModal("abertura")} disabled={busy}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#22C55E", opacity: busy ? 0.6 : 1 }}>
            <Unlock size={14} /> Abrir Caixa
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: "Saldo em caixa", value: `R$ ${saldoAtual.toFixed(2)}`, sub: "total geral", color: "#F97316", icon: <DollarSign size={20} /> },
          { label: "Em dinheiro", value: `R$ ${saldoDinheiro.toFixed(2)}`, sub: "física no caixa", color: "#22C55E", icon: <TrendingUp size={20} /> },
          { label: "Total de entradas", value: `R$ ${entradas.toFixed(2)}`, sub: `${movs.filter(m => m.type === "sale").length} vendas`, color: "#3B82F6", icon: <TrendingUp size={20} /> },
          { label: "Total de saídas", value: `R$ ${saidas.toFixed(2)}`, sub: "sangrias + despesas", color: "#EF4444", icon: <TrendingDown size={20} /> },
        ].map(k => (
          <div key={k.label} className="bg-white rounded-xl p-4 flex gap-3 items-start" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
            <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: k.color + "18" }}>
              <span style={{ color: k.color }}>{k.icon}</span>
            </div>
            <div>
              <p style={{ fontSize: 11, color: "#6B7280" }}>{k.label}</p>
              <p style={{ fontSize: 18, fontWeight: 700, color: "#1A1F2E" }}>{k.value}</p>
              <p style={{ fontSize: 11, color: "#9CA3AF" }}>{k.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {session && (
        <div className="flex gap-3">
          {[
            { label: "Registrar Sangria", icon: <TrendingDown size={14} />, color: "#F59E0B", action: () => setModal("sangria") },
            { label: "Suprimento de Caixa", icon: <TrendingUp size={14} />, color: "#3B82F6", action: () => setModal("suprimento") },
            { label: "Registrar Despesa", icon: <Plus size={14} />, color: "#EF4444", action: () => setModal("saida") },
          ].map(a => (
            <button key={a.label} onClick={a.action}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
              style={{ border: `1px solid ${a.color}40`, color: a.color, background: a.color + "0D" }}>
              {a.icon} {a.label}
            </button>
          ))}
        </div>
      )}

      {/* Movimentações do dia */}
      <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="px-5 py-4 flex items-center justify-between" style={{ borderBottom: "1px solid #F3F4F6" }}>
          <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>Movimentações do Dia</p>
          <span style={{ fontSize: 12, color: "#9CA3AF" }}>{movs.length} registros</span>
        </div>
        {movs.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", fontSize: 13, color: "#9CA3AF" }}>Nenhuma movimentação ainda.</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                {["Hora", "Tipo", "Descrição", "Forma", "Valor"].map((h, i) => (
                  <th key={i} className="px-4 py-3 text-left" style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {movs.map(m => {
                const cfg = cfgFor(m.type);
                return (
                  <tr key={m.id} style={{ borderBottom: "1px solid #F9FAFB" }}>
                    <td className="px-4 py-3" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: "#9CA3AF" }}>
                      {new Date(m.occurredAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: cfg.bg, color: cfg.color }}>{cfg.label}</span>
                    </td>
                    <td className="px-4 py-3" style={{ fontSize: 13, color: "#374151" }}>{m.description || "—"}</td>
                    <td className="px-4 py-3" style={{ fontSize: 12, color: "#6B7280" }}>{m.paymentMethodName || "—"}</td>
                    <td className="px-4 py-3" style={{ fontSize: 14, fontWeight: 700, color: m.direction === "in" ? "#22C55E" : "#EF4444" }}>
                      {m.direction === "in" ? "+" : "-"} R$ {m.amount.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: "#F9FAFB", borderTop: "2px solid #E5E7EB" }}>
                <td colSpan={4} className="px-4 py-3" style={{ fontSize: 13, fontWeight: 700, color: "#1A1F2E" }}>Saldo do dia</td>
                <td className="px-4 py-3" style={{ fontSize: 16, fontWeight: 800, color: saldoAtual >= 0 ? "#22C55E" : "#EF4444" }}>
                  R$ {saldoAtual.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {/* Modal abertura */}
      {modal === "abertura" && (
        <ModalCaixa titulo="Abrir Caixa" onClose={() => setModal(null)} onConfirm={abrirCaixa} confirmLabel={busy ? "Abrindo..." : "Abrir Caixa"} confirmColor="#22C55E">
          <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 16 }}>Informe o valor em dinheiro para troco disponível no caixa.</p>
          <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Valor de abertura (troco)</label>
          <div className="flex items-center gap-2 rounded-lg px-3 py-2.5" style={{ border: "1px solid #E5E7EB" }}>
            <span style={{ fontSize: 14, color: "#9CA3AF" }}>R$</span>
            <input type="number" value={valorAbertura} onChange={e => setValorAbertura(e.target.value)}
              placeholder="200,00" min={0} step={10} autoFocus
              style={{ flex: 1, border: "none", outline: "none", fontSize: 20, fontWeight: 700, color: "#1A1F2E" }} />
          </div>
        </ModalCaixa>
      )}

      {/* Modal sangria / suprimento / saida */}
      {(modal === "sangria" || modal === "suprimento" || modal === "saida") && (
        <ModalCaixa
          titulo={modal === "sangria" ? "Registrar Sangria" : modal === "suprimento" ? "Suprimento de Caixa" : "Registrar Despesa"}
          onClose={() => setModal(null)}
          onConfirm={() => registrarMov(modal)}
          confirmLabel={busy ? "Salvando..." : "Confirmar"}
          confirmColor={modal === "sangria" ? "#F59E0B" : modal === "suprimento" ? "#3B82F6" : "#EF4444"}>
          <div className="space-y-3">
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Descrição *</label>
              <input value={formMov.descricao} onChange={e => setFormMov(f => ({ ...f, descricao: e.target.value }))}
                placeholder={modal === "sangria" ? "Ex: Depósito bancário" : modal === "suprimento" ? "Ex: Troco adicional" : "Ex: Compra material limpeza"}
                style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }}
                onFocus={e => (e.target as HTMLInputElement).style.borderColor = "#F97316"}
                onBlur={e => (e.target as HTMLInputElement).style.borderColor = "#E5E7EB"} />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Valor *</label>
              <div className="flex items-center gap-2 rounded-lg px-3 py-2.5" style={{ border: "1px solid #E5E7EB" }}>
                <span style={{ fontSize: 13, color: "#9CA3AF" }}>R$</span>
                <input type="number" value={formMov.valor} onChange={e => setFormMov(f => ({ ...f, valor: e.target.value }))}
                  placeholder="0,00" min={0} step={0.01} autoFocus
                  style={{ flex: 1, border: "none", outline: "none", fontSize: 18, fontWeight: 700, color: "#1A1F2E" }} />
              </div>
            </div>
          </div>
        </ModalCaixa>
      )}

      {/* Confirm fechamento */}
      {confirmFechamento && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <div className="text-center mb-4">
              <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3" style={{ background: "#FEF2F2" }}>
                <AlertTriangle size={28} style={{ color: "#EF4444" }} />
              </div>
              <p style={{ fontSize: 16, fontWeight: 700, color: "#1A1F2E" }}>Fechar o caixa?</p>
              <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>Conte o dinheiro físico na gaveta antes de confirmar.</p>
            </div>
            <div className="space-y-3 mb-4">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Dinheiro contado na gaveta *</label>
                <div className="flex items-center gap-2 rounded-lg px-3 py-2.5" style={{ border: "1px solid #E5E7EB" }}>
                  <span style={{ fontSize: 13, color: "#9CA3AF" }}>R$</span>
                  <input type="number" value={contagemDinheiro} onChange={e => setContagemDinheiro(e.target.value)}
                    placeholder="0,00" min={0} step={0.01} autoFocus
                    style={{ flex: 1, border: "none", outline: "none", fontSize: 18, fontWeight: 700, color: "#1A1F2E" }} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Motivo da diferença (se houver)</label>
                <input value={motivoDiferenca} onChange={e => setMotivoDiferenca(e.target.value)} placeholder="Só é obrigatório se houver diferença"
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
            </div>
            <div className="rounded-xl p-4 mb-4" style={{ background: "#F9FAFB" }}>
              <div className="flex justify-between mb-1"><span style={{ fontSize: 12, color: "#6B7280" }}>Entradas</span><span style={{ fontSize: 13, fontWeight: 600, color: "#22C55E" }}>R$ {entradas.toFixed(2)}</span></div>
              <div className="flex justify-between"><span style={{ fontSize: 12, color: "#6B7280" }}>Saídas</span><span style={{ fontSize: 13, fontWeight: 600, color: "#EF4444" }}>R$ {saidas.toFixed(2)}</span></div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setConfirmFechamento(false)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={fecharCaixa} disabled={busy} className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#EF4444", opacity: busy ? 0.6 : 1 }}>
                {busy ? "Fechando..." : "Fechar Caixa"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModalCaixa({ titulo, children, onClose, onConfirm, confirmLabel, confirmColor }:
  { titulo: string; children: React.ReactNode; onClose: () => void; onConfirm: () => void; confirmLabel: string; confirmColor: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
      <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
        <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 16 }}>{titulo}</p>
        {children}
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
          <button onClick={onConfirm} className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: confirmColor }}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}