import React, { useEffect, useState } from "react";
import { Search, Plus, PackageCheck, X, AlertCircle, Wrench } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchOrdens, adicionarPecaOS, STATUS_LABEL, type OrdemServico, type StatusOS } from "../../lib/workshopData";
import { searchProdutos, type ProdutoBusca } from "../../lib/salesData";
import type { Screen } from "./Layout";

const STATUS_COLOR: Record<StatusOS, { color: string; bg: string }> = {
  open:               { color: "#6B7280", bg: "#F3F4F6" },
  diagnosing:         { color: "#8B5CF6", bg: "#EDE9FE" },
  awaiting_approval:  { color: "#F59E0B", bg: "#FEF3C7" },
  in_progress:        { color: "#3B82F6", bg: "#DBEAFE" },
  awaiting_parts:     { color: "#F59E0B", bg: "#FEF3C7" },
  completed:          { color: "#22C55E", bg: "#D1FAE5" },
  delivered:          { color: "#16A34A", bg: "#DCFCE7" },
  cancelled:          { color: "#EF4444", bg: "#FEE2E2" },
};

// Só faz sentido lançar peça em OS que ainda estão rolando.
const STATUS_ATIVOS: StatusOS[] = ["open", "diagnosing", "awaiting_approval", "in_progress", "awaiting_parts"];

function totalPecas(os: OrdemServico) {
  return os.pecas.reduce((s, p) => s + p.valor, 0);
}

interface PecasProps { onNavigate: (s: Screen) => void; }

export function Pecas({ onNavigate }: PecasProps) {
  const { membership } = useAuth();
  const [ordens, setOrdens] = useState<OrdemServico[]>([]);
  const [loading, setLoading] = useState(true);
  const [selecionada, setSelecionada] = useState<OrdemServico | null>(null);
  const [apenasAguardando, setApenasAguardando] = useState(false);

  const [termoBusca, setTermoBusca] = useState("");
  const [resultados, setResultados] = useState<ProdutoBusca[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [quantidades, setQuantidades] = useState<Record<string, string>>({});
  const [adicionando, setAdicionando] = useState<string | null>(null);

  async function carregar() {
    if (!membership?.branchId) return;
    setLoading(true);
    try {
      const os = await fetchOrdens(membership.companyId, membership.branchId);
      setOrdens(os);
      if (selecionada) setSelecionada(os.find(o => o.id === selecionada.id) ?? null);
    } catch (e: any) {
      toast.error("Erro ao carregar ordens de serviço", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, [membership]);

  const ordensAtivas = ordens.filter(o => STATUS_ATIVOS.includes(o.status));
  const listaExibida = apenasAguardando ? ordensAtivas.filter(o => o.status === "awaiting_parts") : ordensAtivas;

  // Busca de peças no estoque com debounce, assim que uma OS é selecionada.
  useEffect(() => {
    if (!selecionada || !membership?.branchId) { setResultados([]); return; }
    const termo = termoBusca.trim();
    if (termo.length < 2) { setResultados([]); return; }
    setBuscando(true);
    const timer = setTimeout(async () => {
      try {
        const r = await searchProdutos(membership.companyId, membership.branchId!, termo);
        setResultados(r);
      } catch (e: any) {
        toast.error("Erro ao buscar peças", { description: e.message });
      } finally {
        setBuscando(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [termoBusca, selecionada, membership]);

  function abrirOS(os: OrdemServico) {
    setSelecionada(os);
    setTermoBusca("");
    setResultados([]);
    setQuantidades({});
  }

  async function darBaixa(produto: ProdutoBusca) {
    if (!selecionada) return;
    const qtd = parseInt(quantidades[produto.id] ?? "1", 10);
    if (!qtd || qtd <= 0) { toast.error("Quantidade inválida."); return; }
    if (qtd > produto.estoque) { toast.error(`Só há ${produto.estoque} unidade(s) em estoque.`); return; }

    setAdicionando(produto.id);
    try {
      await adicionarPecaOS(selecionada.id, produto.id, qtd);
      toast.success(`${produto.nome} lançado na ${selecionada.code}`);
      setTermoBusca("");
      setResultados([]);
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível dar baixa na peça", { description: e.message, duration: 8000 });
    } finally {
      setAdicionando(null);
    }
  }

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando peças...</div>;

  return (
    <div className="grid grid-cols-2 gap-4" style={{ alignItems: "start" }}>
      {/* Lista de OS */}
      <div className="space-y-3">
        <div className="bg-white rounded-xl p-4 flex items-center gap-3" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div>
            <p style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E" }}>Ordens de serviço ativas</p>
            <p style={{ fontSize: 12, color: "#9CA3AF" }}>Selecione uma OS para dar baixa nas peças usadas</p>
          </div>
          <label className="ml-auto flex items-center gap-2" style={{ fontSize: 12, color: "#6B7280" }}>
            <input type="checkbox" checked={apenasAguardando} onChange={e => setApenasAguardando(e.target.checked)} />
            Só "Aguardando peça"
          </label>
        </div>

        {listaExibida.length === 0 ? (
          <div className="bg-white rounded-xl" style={{ padding: 40, textAlign: "center", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
            <p style={{ color: "#9CA3AF", fontSize: 13, marginBottom: ordens.length === 0 ? 16 : 0 }}>
              Nenhuma ordem de serviço {apenasAguardando ? 'aguardando peça' : 'ativa'} no momento.
            </p>
            {ordens.length === 0 && (
              <button onClick={() => onNavigate("mecanicos")}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm mx-auto" style={{ background: "#F97316" }}>
                <Wrench size={14} /> Criar primeira OS
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {listaExibida.map(os => {
              const st = STATUS_COLOR[os.status];
              const ativa = selecionada?.id === os.id;
              return (
                <div key={os.id} onClick={() => abrirOS(os)}
                  className="bg-white rounded-xl p-3 cursor-pointer transition-shadow"
                  style={{ boxShadow: ativa ? "0 0 0 2px #F97316" : "0 1px 3px rgba(0,0,0,0.08)" }}>
                  <div className="flex justify-between items-start">
                    <div>
                      <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, fontWeight: 700, color: "#1A1F2E" }}>{os.code}</p>
                      <p style={{ fontSize: 12, color: "#374151" }}>{os.cliente} · {os.moto}</p>
                      <p style={{ fontSize: 11, color: "#9CA3AF" }}>Mecânico: {os.mecanico ?? "—"}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: st.bg, color: st.color }}>
                      {STATUS_LABEL[os.status]}
                    </span>
                  </div>
                  {os.pecas.length > 0 && (
                    <p style={{ fontSize: 11, color: "#6B7280", marginTop: 6 }}>
                      {os.pecas.length} peça(s) já lançada(s) · R$ {totalPecas(os).toFixed(2)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detalhe / dar baixa */}
      <div className="bg-white rounded-xl p-4" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)", position: "sticky", top: 0 }}>
        {!selecionada ? (
          <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>
            <PackageCheck size={28} style={{ margin: "0 auto 8px", color: "#D1D5DB" }} />
            Selecione uma OS ao lado para buscar e dar baixa nas peças usadas no serviço.
          </div>
        ) : (
          <>
            <div className="flex justify-between items-start mb-4">
              <div>
                <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>{selecionada.code}</p>
                <p style={{ fontSize: 12, color: "#6B7280" }}>{selecionada.cliente} · {selecionada.moto}</p>
              </div>
              <button onClick={() => setSelecionada(null)} className="p-1 hover:bg-gray-100 rounded-lg"><X size={16} /></button>
            </div>

            <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Buscar peça no estoque</label>
            <div className="relative mb-3">
              <Search size={14} style={{ position: "absolute", left: 10, top: 10, color: "#9CA3AF" }} />
              <input value={termoBusca} onChange={e => setTermoBusca(e.target.value)} placeholder="Nome ou SKU da peça..."
                style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px 8px 32px", fontSize: 13 }} />
            </div>

            {buscando && <p style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 8 }}>Buscando...</p>}

            {resultados.length > 0 && (
              <div className="space-y-1.5 mb-4">
                {resultados.map(p => (
                  <div key={p.id} className="flex items-center gap-2 p-2 rounded-lg" style={{ background: "#F9FAFB" }}>
                    <div className="flex-1 min-w-0">
                      <p style={{ fontSize: 12, color: "#374151" }} className="truncate">{p.nome}</p>
                      <p style={{ fontSize: 11, color: p.estoque > 0 ? "#9CA3AF" : "#EF4444" }}>
                        SKU {p.sku} · {p.estoque > 0 ? `${p.estoque} em estoque` : "sem estoque"} · R$ {p.preco.toFixed(2)}
                      </p>
                    </div>
                    <input type="number" min={1} max={p.estoque || undefined} placeholder="Qtd"
                      value={quantidades[p.id] ?? ""}
                      onChange={e => setQuantidades(q => ({ ...q, [p.id]: e.target.value }))}
                      style={{ width: 56, border: "1px solid #E5E7EB", borderRadius: 6, padding: "4px 6px", fontSize: 12 }} />
                    <button onClick={() => darBaixa(p)} disabled={p.estoque === 0 || adicionando === p.id}
                      className="px-2 py-1.5 rounded-lg text-white text-xs flex items-center gap-1"
                      style={{ background: "#F97316", opacity: (p.estoque === 0 || adicionando === p.id) ? 0.5 : 1 }}>
                      <Plus size={12} /> {adicionando === p.id ? "..." : "Usar"}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {termoBusca.trim().length >= 2 && !buscando && resultados.length === 0 && (
              <p style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 12 }}>Nenhuma peça encontrada com esse nome/SKU.</p>
            )}

            <p style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginTop: 4, marginBottom: 6 }}>Peças já usadas nesta OS</p>
            {selecionada.pecas.length === 0 ? (
              <p style={{ fontSize: 12, color: "#9CA3AF" }}>Nenhuma peça lançada ainda.</p>
            ) : (
              <div className="space-y-1.5">
                {selecionada.pecas.map(p => (
                  <div key={p.id} className="flex justify-between p-2 rounded-lg" style={{ background: "#F9FAFB" }}>
                    <span style={{ fontSize: 12, color: "#374151" }}>{p.nome}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "#1A1F2E" }}>R$ {p.valor.toFixed(2)}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 mt-2" style={{ borderTop: "1px solid #F3F4F6" }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>Total em peças</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "#F97316" }}>R$ {totalPecas(selecionada).toFixed(2)}</span>
                </div>
              </div>
            )}

            {selecionada.status === "awaiting_parts" && (
              <div className="flex items-start gap-2 mt-4 p-2 rounded-lg" style={{ background: "#FEF3C7" }}>
                <AlertCircle size={13} style={{ color: "#92400E", marginTop: 2, flexShrink: 0 }} />
                <p style={{ fontSize: 11, color: "#92400E" }}>
                  Essa OS está marcada como "Aguardando peça". Depois de lançar o que faltava, mude o status dela de volta em Mecânicos / OS.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}