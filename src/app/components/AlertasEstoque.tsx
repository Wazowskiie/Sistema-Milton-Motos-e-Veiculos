import React, { useEffect, useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchAlertas, reporEstoque, type AlertaItem } from "../../lib/alertasData";
import { fetchDefaultWarehouse } from "../../lib/salesData";

type Filtro = "todos" | "criticos" | "baixo";

export function AlertasEstoque() {
  const { membership } = useAuth();
  const [alertas, setAlertas] = useState<AlertaItem[]>([]);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [repondo, setRepondo] = useState<string | null>(null);
  const [qtdRepor, setQtdRepor] = useState("");

  async function carregar() {
    if (!membership?.branchId) return;
    setLoading(true);
    try {
      const [al, wh] = await Promise.all([
        fetchAlertas(membership.companyId, membership.branchId),
        fetchDefaultWarehouse(membership.branchId),
      ]);
      setAlertas(al); setWarehouseId(wh);
    } catch (e: any) {
      toast.error("Erro ao carregar alertas", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, [membership]);

  const lista = alertas.filter(a => filtro === "todos" || (filtro === "criticos" ? a.nivel === "critico" : a.nivel === "baixo"));
  const criticos = alertas.filter(a => a.nivel === "critico").length;
  const baixo = alertas.filter(a => a.nivel === "baixo").length;

  async function confirmarReposicao(a: AlertaItem) {
    if (!membership?.branchId || !warehouseId) return;
    const qtd = +qtdRepor;
    if (!qtd || qtd <= 0) { toast.error("Informe uma quantidade válida."); return; }
    try {
      await reporEstoque(membership.companyId, membership.branchId, warehouseId, a.productId, qtd);
      toast.success(`+${qtd} un. adicionadas ao estoque de "${a.nome}".`);
      setRepondo(null); setQtdRepor("");
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível repor", { description: e.message });
    }
  }

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando alertas...</div>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Críticos (sem estoque)", value: criticos, color: "#EF4444", bg: "#FEF2F2" },
          { label: "Estoque baixo", value: baixo, color: "#F59E0B", bg: "#FFFBEB" },
          { label: "Total de alertas", value: alertas.length, color: "#6B7280", bg: "#F9FAFB" },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl p-4 flex items-center gap-4" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
            <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ background: s.bg }}>
              <AlertTriangle size={20} style={{ color: s.color }} />
            </div>
            <div>
              <p style={{ fontSize: 22, fontWeight: 700, color: s.color }}>{s.value}</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl p-4 flex items-center gap-3" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="flex gap-1 rounded-lg p-1" style={{ background: "#F3F4F6" }}>
          {(["todos", "criticos", "baixo"] as Filtro[]).map(f => (
            <button key={f} onClick={() => setFiltro(f)}
              className="px-4 py-1.5 rounded-md text-sm transition-colors"
              style={{ background: filtro === f ? "white" : "transparent", color: filtro === f ? "#1A1F2E" : "#6B7280", fontWeight: filtro === f ? 600 : 400, boxShadow: filtro === f ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}>
              {f === "todos" ? "Todos" : f === "criticos" ? "Críticos" : "Estoque Baixo"}
            </button>
          ))}
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="bg-white rounded-xl" style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          {alertas.length === 0 ? "Nenhum item abaixo do estoque mínimo. 🎉" : "Nenhum item nesse filtro."}
        </div>
      ) : (
        <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <table className="w-full">
            <thead>
              <tr style={{ background: "#F9FAFB", borderBottom: "1px solid #E5E7EB" }}>
                {["Produto", "SKU", "Atual", "Mínimo", "Falta", "Última Venda", "Status", "Ação"].map(h => (
                  <th key={h} className="px-4 py-3 text-left" style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.map(a => (
                <tr key={a.productId} style={{ borderBottom: "1px solid #F9FAFB", background: a.nivel === "critico" ? "rgba(239,68,68,0.02)" : "white" }}>
                  <td className="px-4 py-4" style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{a.nome}</td>
                  <td className="px-4 py-4" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#6B7280" }}>{a.sku}</td>
                  <td className="px-4 py-4">
                    <span style={{ fontSize: 16, fontWeight: 700, color: a.atual === 0 ? "#EF4444" : "#F59E0B" }}>{a.atual}</span>
                    <span style={{ fontSize: 11, color: "#9CA3AF" }}> un</span>
                  </td>
                  <td className="px-4 py-4" style={{ fontSize: 13, color: "#6B7280" }}>{a.min} un</td>
                  <td className="px-4 py-4">
                    <span className="px-2 py-1 rounded-lg text-sm font-bold" style={{ background: "#FEF2F2", color: "#EF4444" }}>-{a.falta} un</span>
                  </td>
                  <td className="px-4 py-4" style={{ fontSize: 12, color: "#9CA3AF" }}>{a.ultimaVenda ? new Date(a.ultimaVenda).toLocaleDateString("pt-BR") : "—"}</td>
                  <td className="px-4 py-4">
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium"
                      style={{ background: a.nivel === "critico" ? "#FEF2F2" : "#FFFBEB", color: a.nivel === "critico" ? "#EF4444" : "#F59E0B" }}>
                      {a.nivel === "critico" ? "Sem estoque" : "Estoque baixo"}
                    </span>
                  </td>
                  <td className="px-4 py-4">
                    {repondo === a.productId ? (
                      <div className="flex items-center gap-1">
                        <input type="number" value={qtdRepor} onChange={e => setQtdRepor(e.target.value)} autoFocus placeholder="Qtd"
                          style={{ width: 60, border: "1px solid #E5E7EB", borderRadius: 6, padding: "4px 6px", fontSize: 12 }} />
                        <button onClick={() => confirmarReposicao(a)} className="px-2 py-1 rounded-lg text-xs text-white" style={{ background: "#22C55E" }}>OK</button>
                        <button onClick={() => { setRepondo(null); setQtdRepor(""); }} className="px-2 py-1 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>✕</button>
                      </div>
                    ) : (
                      <button onClick={() => { setRepondo(a.productId); setQtdRepor(String(a.falta)); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white" style={{ background: "#F97316" }}>
                        <Plus size={12} /> Repor
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}