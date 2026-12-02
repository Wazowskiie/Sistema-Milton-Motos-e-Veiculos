import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchPecasPorCategoria, type PecaEstoque } from "../../lib/estoqueData";

export function Capacetes() {
  const { membership } = useAuth();
  const [capacetes, setCapacetes] = useState<PecaEstoque[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!membership) return;
    setLoading(true);
    fetchPecasPorCategoria(membership.companyId, "Capacetes")
      .then(setCapacetes)
      .catch((e) => toast.error("Erro ao carregar capacetes", { description: e.message }))
      .finally(() => setLoading(false));
  }, [membership]);

  const filtered = capacetes.filter(c =>
    c.nome.toLowerCase().includes(search.toLowerCase()) || c.marca.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-4 flex gap-3 items-center" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="flex-1 flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
          <Search size={15} style={{ color: "#9CA3AF" }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar modelo ou marca..."
            style={{ background: "none", border: "none", outline: "none", fontSize: 13, color: "#374151", flex: 1 }} />
        </div>
        <span style={{ fontSize: 12, color: "#9CA3AF" }}>{filtered.length} capacetes</span>
      </div>

      <p style={{ fontSize: 12, color: "#9CA3AF" }}>
        Cadastro de capacete novo usa a mesma tela de "Cadastrar Peça" (categoria Capacetes) — ainda não fizemos
        controle por tamanho separado (P/M/G), cada capacete é uma peça única por enquanto.
      </p>

      {loading ? (
        <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-xl" style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          Nenhum capacete cadastrado ainda.
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-4">
          {filtered.map(cap => (
            <div key={cap.id} className="bg-white rounded-xl overflow-hidden transition-shadow"
              style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.boxShadow = "0 4px 12px rgba(0,0,0,0.12)"}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.boxShadow = "0 1px 3px rgba(0,0,0,0.08)"}
            >
              <div className="flex items-center justify-center" style={{ background: "#F9FAFB", height: 100 }}>
                <span style={{ fontSize: 52 }}>⛑️</span>
              </div>
              <div className="p-3">
                <p style={{ fontSize: 11, color: "#9CA3AF" }}>{cap.marca}</p>
                <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E", marginBottom: 6 }}>{cap.nome}</p>
                <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#9CA3AF", marginBottom: 8 }}>{cap.sku}</p>
                <div className="flex justify-between items-end pt-2" style={{ borderTop: "1px solid #F3F4F6" }}>
                  <div>
                    <p style={{ fontSize: 10, color: "#9CA3AF" }}>Entrada</p>
                    <p style={{ fontSize: 11, color: "#6B7280" }}>R$ {cap.entrada.toFixed(2)}</p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <p style={{ fontSize: 10, color: "#9CA3AF" }}>Venda</p>
                    <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>R$ {cap.venda.toFixed(2)}</p>
                  </div>
                </div>
                <div className="mt-2 text-center rounded-lg py-1"
                  style={{ background: cap.qtd > cap.min ? "#F9FAFB" : cap.qtd > 0 ? "#FEF3C7" : "#FEE2E2" }}>
                  <p style={{ fontSize: 11, color: cap.qtd > cap.min ? "#6B7280" : cap.qtd > 0 ? "#92400E" : "#991B1B" }}>
                    {cap.qtd > 0 ? <>Total: <strong>{cap.qtd} unidades</strong></> : "Esgotado"}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}