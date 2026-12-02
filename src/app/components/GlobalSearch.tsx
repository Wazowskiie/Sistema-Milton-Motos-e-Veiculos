import React, { useState, useEffect, useRef } from "react";
import { Search, Package, Users, Truck, X } from "lucide-react";
import { type Screen } from "./Layout";
import { useAuth } from "../../lib/AuthContext";
import { buscarGlobal, type ResultadoBusca } from "../../lib/globalSearchData";

const TELAS: { tipo: "tela"; label: string; sub: string; screen: Screen }[] = [
  { tipo: "tela", label: "Dashboard", sub: "Página inicial", screen: "dashboard" },
  { tipo: "tela", label: "PDV — Caixa", sub: "Ponto de venda", screen: "pdv" },
  { tipo: "tela", label: "Vendas", sub: "Histórico de vendas", screen: "vendas" },
  { tipo: "tela", label: "Alertas de Estoque", sub: "Peças abaixo do mínimo", screen: "alertas" },
  { tipo: "tela", label: "Relatórios", sub: "Análises e exportações", screen: "relatorios" },
  { tipo: "tela", label: "Configurações", sub: "Sistema", screen: "configuracoes" },
];

type ItemBusca = ResultadoBusca | (typeof TELAS)[number];

const TIPO_ICONS: Record<string, React.ReactNode> = {
  peca: <Package size={15} />,
  cliente: <Users size={15} />,
  fornecedor: <Truck size={15} />,
  tela: <Search size={15} />,
};
const TIPO_COLORS: Record<string, string> = {
  peca: "#3B82F6", cliente: "#22C55E", fornecedor: "#8B5CF6", tela: "#F97316",
};

interface Props {
  onNavigate: (s: Screen) => void;
}

export function GlobalSearch({ onNavigate }: Props) {
  const { membership } = useAuth();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [resultadosDb, setResultadosDb] = useState<ResultadoBusca[]>([]);
  const [buscando, setBuscando] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const resultadosTelas = TELAS.filter(t => t.label.toLowerCase().includes(q.toLowerCase()));
  const resultados: ItemBusca[] = q.length > 1 ? [...resultadosDb, ...resultadosTelas].slice(0, 8) : [];

  useEffect(() => {
    if (q.length <= 1 || !membership) { setResultadosDb([]); return; }
    setBuscando(true);
    const t = setTimeout(() => {
      buscarGlobal(membership.companyId, q)
        .then(setResultadosDb)
        .catch(() => setResultadosDb([]))
        .finally(() => setBuscando(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q, membership]);

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setOpen(true); }
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 50); }, [open]);

  function pick(item: ItemBusca) {
    onNavigate(item.screen);
    setOpen(false);
    setQ("");
  }

  return (
    <>
      <button onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-xl px-3 py-2 transition-colors"
        style={{ background: "#F9FAFB", border: "1px solid #E5E7EB", minWidth: 220 }}>
        <Search size={14} style={{ color: "#9CA3AF" }} />
        <span style={{ fontSize: 13, color: "#9CA3AF", flex: 1, textAlign: "left" }}>Busca global…</span>
        <span className="px-1.5 py-0.5 rounded text-xs" style={{ background: "#E5E7EB", color: "#9CA3AF", fontFamily: "monospace" }}>⌘K</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20" style={{ background: "rgba(0,0,0,0.4)" }}
          onClick={() => setOpen(false)}>
          <div ref={ref} className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 px-4 py-3.5" style={{ borderBottom: "1px solid #F3F4F6" }}>
              <Search size={16} style={{ color: "#9CA3AF" }} />
              <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)}
                placeholder="Buscar peças, clientes, fornecedores ou telas..."
                style={{ flex: 1, border: "none", outline: "none", fontSize: 14, color: "#1A1F2E", background: "transparent" }} />
              {q && <button onClick={() => setQ("")}><X size={14} style={{ color: "#9CA3AF" }} /></button>}
              <span className="px-1.5 py-0.5 rounded text-xs" style={{ background: "#F3F4F6", color: "#9CA3AF" }}>ESC</span>
            </div>

            {q.length > 1 && buscando && resultados.length === 0 ? (
              <div className="py-10 text-center" style={{ color: "#9CA3AF", fontSize: 13 }}>Buscando...</div>
            ) : resultados.length > 0 ? (
              <ul className="py-2 max-h-80 overflow-y-auto">
                {resultados.map((item, i) => (
                  <li key={i}>
                    <button onClick={() => pick(item)}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "#F9FAFB"}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "transparent"}>
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: TIPO_COLORS[item.tipo] + "18", color: TIPO_COLORS[item.tipo] }}>
                        {TIPO_ICONS[item.tipo]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{item.label}</p>
                        <p style={{ fontSize: 11, color: "#9CA3AF" }}>{item.sub}</p>
                      </div>
                      <span className="text-xs px-2 py-0.5 rounded-full shrink-0" style={{ background: TIPO_COLORS[item.tipo] + "18", color: TIPO_COLORS[item.tipo] }}>
                        {item.tipo}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : q.length > 1 ? (
              <div className="py-10 text-center" style={{ color: "#9CA3AF", fontSize: 13 }}>
                Nenhum resultado para "<strong>{q}</strong>"
              </div>
            ) : (
              <div className="py-3 px-4">
                <p style={{ fontSize: 11, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Navegação rápida</p>
                <div className="grid grid-cols-2 gap-1">
                  {TELAS.map(item => (
                    <button key={item.label} onClick={() => pick(item)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-colors"
                      style={{ background: "#F9FAFB" }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = "#F3F4F6"}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = "#F9FAFB"}>
                      <span style={{ color: "#F97316" }}>{TIPO_ICONS["tela"]}</span>
                      <span style={{ fontSize: 12, color: "#374151" }}>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}