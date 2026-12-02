import React, { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchPecasPorCategoria, type PecaEstoque } from "../../lib/estoqueData";

export function Acessorios() {
  const { membership } = useAuth();
  const [itens, setItens] = useState<PecaEstoque[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!membership) return;
    setLoading(true);
    fetchPecasPorCategoria(membership.companyId, "Acessórios")
      .then(setItens)
      .catch((e) => toast.error("Erro ao carregar acessórios", { description: e.message }))
      .finally(() => setLoading(false));
  }, [membership]);

  const filtered = itens.filter(i => i.nome.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-4 flex gap-3 items-center" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="flex-1 flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
          <Search size={15} style={{ color: "#9CA3AF" }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar acessório..."
            style={{ background: "none", border: "none", outline: "none", fontSize: 13, color: "#374151", flex: 1 }} />
        </div>
        <span style={{ fontSize: 12, color: "#9CA3AF" }}>{filtered.length} itens</span>
      </div>

      <p style={{ fontSize: 12, color: "#9CA3AF" }}>
        Cadastro de acessório novo usa a tela "Cadastrar Peça" (categoria Acessórios). As abas por tipo
        (luvas, jaquetas...) da versão anterior eram só visuais — o banco não tem essa subdivisão ainda.
      </p>

      <div className="bg-white rounded-xl" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="p-5">
          {loading ? (
            <div style={{ padding: 20, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12" style={{ color: "#9CA3AF" }}>
              <p style={{ fontSize: 14 }}>Nenhum acessório cadastrado ainda</p>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-4">
              {filtered.map(item => (
                <div key={item.id} className="rounded-xl overflow-hidden" style={{ border: "1px solid #F3F4F6" }}>
                  <div className="flex items-center justify-center" style={{ background: "#F9FAFB", height: 100 }}>
                    <span style={{ fontSize: 44 }}>🛍️</span>
                  </div>
                  <div className="p-3">
                    <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E", marginBottom: 4, lineHeight: 1.3 }}>{item.nome}</p>
                    <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#9CA3AF", marginBottom: 8 }}>{item.sku} · {item.marca}</p>
                    <div className="flex justify-between items-end">
                      <div>
                        <p style={{ fontSize: 10, color: "#9CA3AF" }}>Entrada: R$ {item.entrada.toFixed(2)}</p>
                        <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>R$ {item.venda.toFixed(2)}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium"
                        style={{ background: item.qtd > item.min ? "#D1FAE5" : item.qtd > 0 ? "#FEF3C7" : "#FEE2E2", color: item.qtd > item.min ? "#065F46" : item.qtd > 0 ? "#92400E" : "#991B1B" }}>
                        {item.qtd > 0 ? `${item.qtd} un` : "Esgotado"}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}