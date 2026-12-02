import React, { useEffect, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell
} from "recharts";
import { Download, Calendar, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import {
  fetchVendasPorPeriodo, fetchMargemEMix, fetchMaisVendidos, fetchProdutosParados, fetchValorInventarioPorCategoria,
  baixarCSV, type PontoVenda, type MargemCategoria, type ProdutoVendido, type FatiaCategoria, type ProdutoParado, type ValorCategoria,
} from "../../lib/relatoriosData";
import { fetchPecasDesativadas, reativarPeca, type PecaDesativada } from "../../lib/estoqueData";

const COLORS = ["#F97316", "#3B82F6", "#22C55E", "#8B5CF6", "#EC4899", "#14B8A6"];

const PERIODOS = [
  { id: "hoje", label: "Hoje" },
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mês" },
  { id: "trimestre", label: "Trimestre" },
  { id: "ano", label: "Ano" },
];

function BotaoExportar({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
      <Download size={11} /> Exportar CSV
    </button>
  );
}

export function Relatorios() {
  const { membership } = useAuth();
  const [periodo, setPeriodo] = useState("mes");
  const [loading, setLoading] = useState(true);

  const [vendasPeriodo, setVendasPeriodo] = useState<PontoVenda[]>([]);
  const [totalPeriodo, setTotalPeriodo] = useState(0);
  const [margemCat, setMargemCat] = useState<MargemCategoria[]>([]);
  const [mixData, setMixData] = useState<FatiaCategoria[]>([]);
  const [maisVendidos, setMaisVendidos] = useState<ProdutoVendido[]>([]);
  const [parados, setParados] = useState<ProdutoParado[]>([]);
  const [inventario, setInventario] = useState<{ itens: ValorCategoria[]; total: number }>({ itens: [], total: 0 });
  const [desativadas, setDesativadas] = useState<PecaDesativada[]>([]);

  async function carregarDesativadas() {
    if (!membership) return;
    try { setDesativadas(await fetchPecasDesativadas(membership.companyId)); }
    catch (e: any) { toast.error("Erro ao carregar peças desativadas", { description: e.message }); }
  }

  async function reativar(id: string, nome: string) {
    try {
      await reativarPeca(id);
      toast.success(`"${nome}" reativada — já volta a aparecer no estoque.`);
      carregarDesativadas();
    } catch (e: any) {
      toast.error("Não foi possível reativar", { description: e.message });
    }
  }

  useEffect(() => {
    if (!membership?.branchId) return;
    setLoading(true);
    Promise.all([
      fetchVendasPorPeriodo(membership.companyId, membership.branchId, periodo),
      fetchMargemEMix(membership.companyId, membership.branchId, periodo),
      fetchMaisVendidos(membership.companyId, membership.branchId, periodo),
      fetchProdutosParados(membership.companyId, membership.branchId),
      fetchValorInventarioPorCategoria(membership.companyId),
    ])
      .then(([vp, me, mv, pp, inv]) => {
        setVendasPeriodo(vp.pontos); setTotalPeriodo(vp.total);
        setMargemCat(me.margem); setMixData(me.mix);
        setMaisVendidos(mv); setParados(pp); setInventario(inv);
      })
      .catch((e) => toast.error("Erro ao carregar relatórios", { description: e.message }))
      .finally(() => setLoading(false));
    carregarDesativadas();
  }, [membership, periodo]);

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando relatórios...</div>;

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-4 flex items-center gap-4 flex-wrap" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <Calendar size={16} style={{ color: "#9CA3AF" }} />
        <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>Período:</p>
        <div className="flex gap-1 rounded-lg p-1" style={{ background: "#F3F4F6" }}>
          {PERIODOS.map(p => (
            <button key={p.id} onClick={() => setPeriodo(p.id)}
              className="px-3 py-1.5 rounded-md text-sm transition-colors"
              style={{ background: periodo === p.id ? "white" : "transparent", color: periodo === p.id ? "#1A1F2E" : "#6B7280", fontWeight: periodo === p.id ? 600 : 400, boxShadow: periodo === p.id ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl px-5 py-3 flex items-center gap-6" style={{ background: "rgba(249,115,22,0.08)", border: "1px solid rgba(249,115,22,0.2)" }}>
        <div>
          <p style={{ fontSize: 11, color: "#EA580C" }}>Total de vendas no período</p>
          <p style={{ fontSize: 24, fontWeight: 700, color: "#C2410C" }}>R$ {totalPeriodo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</p>
        </div>
        <div style={{ width: 1, height: 36, background: "rgba(249,115,22,0.3)" }} />
        <div>
          <p style={{ fontSize: 11, color: "#EA580C" }}>Período selecionado</p>
          <p style={{ fontSize: 14, fontWeight: 600, color: "#C2410C" }}>{PERIODOS.find(p => p.id === periodo)?.label}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-start justify-between mb-3">
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>Vendas por Período</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>Faturamento ao longo do tempo</p>
            </div>
            <BotaoExportar onClick={() => baixarCSV("vendas_periodo", vendasPeriodo.map(v => ({ Data: v.mes, Valor: v.valor })))} />
          </div>
          {vendasPeriodo.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center", padding: "40px 0" }}>Sem vendas nesse período.</p>
          ) : (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={vendasPeriodo} barSize={vendasPeriodo.length === 1 ? 60 : 20}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#9CA3AF" }} axisLine={false} tickLine={false} tickFormatter={v => `R$${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => [`R$ ${v.toLocaleString("pt-BR")}`, "Vendas"]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="valor" fill="#F97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-start justify-between mb-3">
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>Margem por Categoria</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>Rentabilidade de cada categoria, no período</p>
            </div>
            <BotaoExportar onClick={() => baixarCSV("margem_categoria", margemCat.map(m => ({ Categoria: m.cat, "Margem %": m.margem })))} />
          </div>
          {margemCat.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center", padding: "40px 0" }}>Sem vendas nesse período.</p>
          ) : (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={margemCat} layout="vertical" barSize={16}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: "#9CA3AF" }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                <YAxis dataKey="cat" type="category" tick={{ fontSize: 10, fill: "#9CA3AF" }} axisLine={false} tickLine={false} width={100} />
                <Tooltip formatter={(v: number) => [`${v}%`, "Margem"]} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="margem" fill="#22C55E" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-start justify-between mb-3">
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>Produtos Mais Vendidos</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>Top 5 do período selecionado</p>
            </div>
            <BotaoExportar onClick={() => baixarCSV("mais_vendidos", maisVendidos.map(m => ({ Produto: m.nome, Quantidade: m.qtd })))} />
          </div>
          {maisVendidos.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center", padding: "40px 0" }}>Sem vendas nesse período.</p>
          ) : (
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={maisVendidos} layout="vertical" barSize={14}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 10, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                <YAxis dataKey="nome" type="category" tick={{ fontSize: 10, fill: "#9CA3AF" }} axisLine={false} tickLine={false} width={120} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="qtd" fill="#3B82F6" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-start justify-between mb-3">
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>Mix de Vendas</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>Distribuição por categoria, no período</p>
            </div>
            <BotaoExportar onClick={() => baixarCSV("mix_vendas", mixData.map(m => ({ Categoria: m.name, "%": m.value })))} />
          </div>
          {mixData.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center", padding: "40px 0" }}>Sem vendas nesse período.</p>
          ) : (
            <div className="flex items-center gap-4">
              <PieChart width={140} height={140}>
                <Pie data={mixData} cx={65} cy={65} innerRadius={45} outerRadius={65} paddingAngle={2} dataKey="value">
                  {mixData.map((_, i) => <Cell key={`pie-cell-${i}`} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
              </PieChart>
              <div className="space-y-2 flex-1">
                {mixData.map((d, i) => (
                  <div key={`pie-legend-${d.name}`} className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-sm shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                    <span style={{ fontSize: 11, color: "#374151" }}>{d.name}: <strong>{d.value}%</strong></span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-start justify-between mb-3">
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>Produtos Parados</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>Sem venda há mais de 90 dias</p>
            </div>
            <BotaoExportar onClick={() => baixarCSV("produtos_parados", parados.map(p => ({ Produto: p.nome, "Dias sem venda": p.diasSemVenda, Estoque: p.estoque })))} />
          </div>
          {parados.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center", padding: "40px 0" }}>Nenhum produto parado. 🎉</p>
          ) : (
            <div className="space-y-2">
              {parados.map(p => (
                <div key={p.nome} className="p-3 rounded-xl" style={{ background: "#FEF3C7", border: "1px solid #FDE68A" }}>
                  <p style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E", marginBottom: 2 }}>{p.nome}</p>
                  <p style={{ fontSize: 11, color: "#92400E" }}>{p.diasSemVenda === 999 ? "Nunca vendido" : `${p.diasSemVenda} dias sem vender`} · {p.estoque} un em estoque</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-start justify-between mb-3">
            <div>
              <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E" }}>Valor do Inventário</p>
              <p style={{ fontSize: 12, color: "#6B7280" }}>Valor de custo do estoque atual, por categoria</p>
            </div>
            <BotaoExportar onClick={() => baixarCSV("valor_inventario", inventario.itens.map(i => ({ Categoria: i.cat, Valor: i.valor.toFixed(2) })))} />
          </div>
          {inventario.itens.length === 0 ? (
            <p style={{ fontSize: 12, color: "#9CA3AF", textAlign: "center", padding: "40px 0" }}>Sem estoque cadastrado ainda.</p>
          ) : (
            <div className="space-y-3">
              {inventario.itens.map((item, i) => (
                <div key={item.cat}>
                  <div className="flex justify-between mb-1">
                    <span style={{ fontSize: 12, color: "#374151" }}>{item.cat}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "#1A1F2E" }}>R$ {item.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="h-2 rounded-full" style={{ background: "#F3F4F6" }}>
                    <div className="h-2 rounded-full" style={{ width: `${(item.valor / (inventario.itens[0]?.valor || 1)) * 100}%`, background: COLORS[i % COLORS.length] }} />
                  </div>
                </div>
              ))}
              <div className="flex justify-between pt-2" style={{ borderTop: "1px solid #E5E7EB" }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>Total geral</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "#F97316" }}>R$ {inventario.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <p style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E", marginBottom: 4 }}>Peças Desativadas</p>
        <p style={{ fontSize: 12, color: "#6B7280", marginBottom: 16 }}>Fora de circulação, mas com histórico preservado — cada desativação exige um motivo.</p>
        {desativadas.length === 0 ? (
          <p style={{ fontSize: 13, color: "#9CA3AF" }}>Nenhuma peça desativada no momento.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr style={{ borderBottom: "1px solid #F3F4F6" }}>
                {["SKU", "Produto", "Motivo", "Desativada em", ""].map(h => (
                  <th key={h} className="text-left pb-2" style={{ fontSize: 11, color: "#9CA3AF", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {desativadas.map(p => (
                <tr key={p.id} style={{ borderBottom: "1px solid #F9FAFB" }}>
                  <td className="py-3" style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 12, color: "#6B7280" }}>{p.sku}</td>
                  <td className="py-3" style={{ fontSize: 13, color: "#374151" }}>{p.nome}</td>
                  <td className="py-3" style={{ fontSize: 12, color: "#6B7280", maxWidth: 260 }}>{p.motivo ?? "—"}</td>
                  <td className="py-3" style={{ fontSize: 12, color: "#9CA3AF" }}>{p.desativadoEm ? new Date(p.desativadoEm).toLocaleDateString("pt-BR") : "—"}</td>
                  <td className="py-3">
                    <button onClick={() => reativar(p.id, p.nome)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ border: "1px solid #E5E7EB", color: "#22C55E" }}>
                      <RotateCcw size={11} /> Reativar
                    </button>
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