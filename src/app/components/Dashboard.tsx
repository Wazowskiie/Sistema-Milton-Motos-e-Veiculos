import React, { useState, useEffect } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from "recharts";
import { Package, DollarSign, AlertTriangle, Clock, TrendingUp } from "lucide-react";
import { SkeletonKPI, SkeletonRow } from "./Skeleton";
import { useAuth } from "../../lib/AuthContext";
import { fetchDashboard, type DashboardData } from "../../lib/dashboardData";

const pgColor: Record<string, string> = {
  "PIX": "#22C55E", "Cartão de Débito": "#3B82F6", "Cartão de Crédito": "#8B5CF6", "Dinheiro": "#F59E0B", "Fiado": "#6B7280",
};

function KPICard({ icon, title, value, sub, color }: { icon: React.ReactNode; title: string; value: string; sub: string; color: string }) {
  return (
    <div className="bg-white rounded-xl p-5 flex gap-4 items-start" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <div className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0" style={{ background: color + "18" }}>
        <span style={{ color }}>{icon}</span>
      </div>
      <div>
        <p style={{ fontSize: 12, color: "#6B7280" }}>{title}</p>
        <p style={{ fontSize: 22, fontWeight: 700, color: "#1A1F2E", lineHeight: 1.2 }}>{value}</p>
        <p style={{ fontSize: 11, color: "#6B7280", marginTop: 2 }}>{sub}</p>
      </div>
    </div>
  );
}

export function Dashboard() {
  const { membership } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!membership?.branchId) return;
    setLoading(true);
    fetchDashboard(membership.companyId, membership.branchId)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [membership]);

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="rounded-xl px-5 py-4" style={{ background: "#F3F4F6", height: 56 }} />
        <div className="grid grid-cols-4 gap-4">
          {[0,1,2,3].map(i => <SkeletonKPI key={i} />)}
        </div>
        <div className="grid grid-cols-3 gap-5">
          <div className="col-span-2 bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)", height: 280 }}>
            <div className="space-y-3">
              <div className="skeleton-pulse h-4 w-40 rounded" style={{ background: "#E5E7EB" }} />
              <div className="skeleton-pulse h-3 w-24 rounded" style={{ background: "#E5E7EB" }} />
              <div className="skeleton-pulse rounded" style={{ background: "#E5E7EB", height: 200, marginTop: 16 }} />
            </div>
          </div>
          <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)", height: 280 }}>
            <div className="space-y-4">
              {[0,1,2,3,4].map(i => (
                <div key={i} className="space-y-1">
                  <div className="skeleton-pulse h-3 w-full rounded" style={{ background: "#E5E7EB" }} />
                  <div className="skeleton-pulse h-1.5 w-full rounded-full" style={{ background: "#E5E7EB" }} />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="skeleton-pulse h-4 w-32 rounded mb-4" style={{ background: "#E5E7EB" }} />
          <table className="w-full">
            <tbody>{[0,1,2,3,4].map(i => <SkeletonRow key={i} />)}</tbody>
          </table>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <div style={{ padding: 40, textAlign: "center", color: "#EF4444", fontSize: 13 }}>Erro ao carregar dashboard: {error}</div>;
  }

  const variacao = data.vendasOntem > 0 ? Math.round(((data.vendasHoje - data.vendasOntem) / data.vendasOntem) * 100) : null;
  const maxTop = Math.max(1, ...data.topProdutos.map(p => p.vendas));

  return (
    <div className="space-y-5">
      {data.alertas.length > 0 && (
        <div className="rounded-xl px-5 py-4 flex items-center gap-3"
          style={{ background: "rgba(249,115,22,0.1)", border: "1px solid rgba(249,115,22,0.3)" }}>
          <AlertTriangle size={18} style={{ color: "#F97316" }} />
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#C2410C" }}>
              {data.alertas.length} {data.alertas.length === 1 ? "item abaixo" : "itens abaixo"} do estoque mínimo
            </p>
            <p style={{ fontSize: 12, color: "#EA580C" }}>{data.alertas.slice(0, 3).map(a => a.nome).join(" · ")}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-4 gap-4">
        <KPICard icon={<Package size={20} />} title="Total em Estoque" value={data.totalEstoque.toLocaleString("pt-BR")} sub="itens ativos" color="#3B82F6" />
        <KPICard icon={<DollarSign size={20} />} title="Vendas do Dia" value={`R$ ${data.vendasHoje.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`}
          sub={variacao === null ? "sem venda ontem para comparar" : `${variacao >= 0 ? "+" : ""}${variacao}% em relação a ontem`} color="#22C55E" />
        <KPICard icon={<AlertTriangle size={20} />} title="Alertas de Estoque" value={String(data.alertasCount)} sub={`${data.alertasCriticos} críticos (sem estoque)`} color="#F97316" />
        <KPICard icon={<Clock size={20} />} title="Pedidos Pendentes" value="—" sub="tela de compras ainda não ligada" color="#8B5CF6" />
      </div>

      <div className="grid grid-cols-3 gap-5">
        <div className="col-span-2 bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>Vendas — últimos 7 dias</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>Total: R$ {data.totalVendas7dias.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
            </div>
            <TrendingUp size={16} style={{ color: "#22C55E" }} />
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={data.vendas7dias} barSize={32}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
              <XAxis dataKey="dia" tick={{ fontSize: 12, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} tickFormatter={v => `R$${v}`} />
              <Tooltip
                formatter={(v: number) => [`R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`, "Vendas"]}
                contentStyle={{ borderRadius: 8, border: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.1)", fontSize: 12 }}
              />
              <Bar dataKey="valor" fill="#F97316" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 16 }}>Top 5 do Mês</p>
          {data.topProdutos.length === 0 ? (
            <p style={{ fontSize: 13, color: "#9CA3AF" }}>Nenhuma venda registrada ainda.</p>
          ) : (
            <div className="space-y-3">
              {data.topProdutos.map((p, i) => (
                <div key={`top-${i}`}>
                  <div className="flex justify-between mb-1">
                    <p style={{ fontSize: 12, color: "#374151", fontWeight: 500 }} className="truncate pr-2">{p.nome}</p>
                    <p style={{ fontSize: 12, color: "#6B7280" }}>{p.vendas}</p>
                  </div>
                  <div className="h-1.5 rounded-full" style={{ background: "#F3F4F6" }}>
                    <div className="h-1.5 rounded-full" style={{ width: `${(p.vendas / maxTop) * 100}%`, background: "#F97316" }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 16 }}>Últimas Vendas</p>
        {data.ultimasVendas.length === 0 ? (
          <p style={{ fontSize: 13, color: "#9CA3AF" }}>Nenhuma venda registrada ainda.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr style={{ borderBottom: "1px solid #F3F4F6" }}>
                {["Nº Venda", "Produto", "Qtd", "Valor", "Pagamento"].map(h => (
                  <th key={`th-${h}`} className="text-left pb-2"
                    style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.ultimasVendas.map((v) => (
                <tr key={v.id} style={{ borderBottom: "1px solid #F9FAFB" }}>
                  <td className="py-3" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: "#6B7280" }}>{v.id}</td>
                  <td className="py-3" style={{ fontSize: 13, color: "#374151" }}>{v.produto}</td>
                  <td className="py-3" style={{ fontSize: 13, color: "#374151" }}>{v.qtd}</td>
                  <td className="py-3" style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>
                    R$ {v.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3">
                    <span className="px-2 py-0.5 rounded-full text-white"
                      style={{ fontSize: 11, background: pgColor[v.pg] ?? "#6B7280" }}>
                      {v.pg}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}