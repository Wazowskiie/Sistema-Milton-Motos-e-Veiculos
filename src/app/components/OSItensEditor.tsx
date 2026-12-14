import React, { useMemo, useRef, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { maskMoney, parseMoney, moneyText } from "../../lib/masks";
import type { ItemOS, PecaDisponivel, OrdemServico } from "../../lib/workshopData";

const num = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const brl = (n: number) => `R$ ${num(n)}`;
const qtdNum = (t: string) => Number(String(t).replace(",", "."));
let seq = 0;
export const novaChave = () => `n${Date.now()}-${seq++}`;

/** Itens já salvos de uma OS → linhas editáveis */
export function itensDaOS(os: OrdemServico): ItemOS[] {
  return [
    ...os.pecas.map((p) => ({ key: p.id, tipo: "peca" as const, id: p.id, produtoId: p.produtoId, nome: p.nome, qtd: String(p.qtd).replace(".", ","), valor: moneyText(p.unitario) })),
    ...os.servicos.map((s) => ({ key: s.id, tipo: "servico" as const, id: s.id, produtoId: null, nome: s.nome, qtd: String(s.qtd).replace(".", ","), valor: moneyText(s.unitario) })),
  ];
}

export function totalItem(i: ItemOS) {
  const q = qtdNum(i.qtd), v = parseMoney(i.valor);
  return Number.isFinite(q) && Number.isFinite(v) && i.valor !== "" ? Math.round(q * v * 100) / 100 : 0;
}

/** Confere as linhas antes de salvar: toda linha precisa de quantidade e valor digitado */
export function validarItens(itens: ItemOS[]): string | null {
  for (const i of itens) {
    const rotulo = i.nome.trim() || (i.tipo === "peca" ? "peça" : "serviço");
    if (i.tipo === "peca" && !i.produtoId) return `Escolha a peça no estoque (${rotulo}).`;
    if (!i.nome.trim()) return "Informe o nome do serviço.";
    const q = qtdNum(i.qtd);
    if (!Number.isFinite(q) || q <= 0) return `Quantidade inválida em "${rotulo}".`;
    if (i.valor === "" || !Number.isFinite(parseMoney(i.valor))) return `Informe o valor de "${rotulo}".`;
  }
  return null;
}

// Visual da OS (o mesmo da prévia aprovada)
export const OS_COR = { texto: "#1A1F2E", suave: "#6B7280", linha: "#E5E7EB", borda: "#D1D5DB", fundo: "#F3F4F6", azul: "#1D4ED8", azulFundo: "#E3EDFB" };
const GRID = "minmax(0,1fr) 88px 140px 110px 32px";
const caixa: React.CSSProperties = { border: `1px solid ${OS_COR.borda}`, borderRadius: 8, padding: "8px 12px", fontSize: 14, background: "white", width: "100%", color: OS_COR.texto, outline: "none" };
const chip = (texto: string) => (
  <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: "#DBEAFE", color: OS_COR.azul, whiteSpace: "nowrap" }}>{texto}</span>
);

/**
 * Peças da OS (sempre do estoque, valor digitado por quem opera) e, no final, a mão de obra:
 * o valor do mecânico, que entra no total da OS.
 */
export function OSItensEditor({ itens, onChange, pecas, maoDeObra, onMaoDeObra, bloqueado, maoDeObraBloqueada, mecanico }: {
  itens: ItemOS[];
  onChange: (itens: ItemOS[]) => void;
  pecas: PecaDisponivel[];
  maoDeObra: string;
  onMaoDeObra: (v: string) => void;
  bloqueado?: boolean;
  maoDeObraBloqueada?: boolean;
  mecanico?: string | null;
}) {
  const [busca, setBusca] = useState("");
  const [lista, setLista] = useState(false);
  const buscaRef = useRef<HTMLInputElement>(null);
  const resultados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const base = q ? pecas.filter((p) => p.nome.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q)) : pecas;
    return base.slice(0, 10);
  }, [busca, pecas]);

  const set = (key: string, patch: Partial<ItemOS>) => onChange(itens.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const remover = (key: string) => onChange(itens.filter((i) => i.key !== key));
  const addPeca = (p: PecaDisponivel) => {
    onChange([...itens, { key: novaChave(), tipo: "peca", id: null, produtoId: p.id, nome: p.nome, qtd: "1", valor: "" }]);
    setBusca(""); setLista(false);
  };

  const pecasLinhas = itens.filter((i) => i.tipo === "peca");
  // Serviços lançados antes da mudança continuam aparecendo (e somando) na mão de obra
  const servLinhas = itens.filter((i) => i.tipo === "servico");
  const totalPecas = pecasLinhas.reduce((t, i) => t + totalItem(i), 0);
  const valorMec = maoDeObra === "" ? 0 : parseMoney(maoDeObra) || 0;
  const totalMao = servLinhas.reduce((t, i) => t + totalItem(i), 0) + valorMec;

  const titulo: React.CSSProperties = { fontSize: 15, fontWeight: 600, color: OS_COR.texto, marginBottom: 8 };
  const cabecalho = (
    <div className="grid gap-3 items-center" style={{ gridTemplateColumns: GRID, fontSize: 13, color: OS_COR.suave, padding: "6px 0", borderBottom: `1px solid ${OS_COR.linha}` }}>
      <span>Descrição</span><span>Qtd</span><span style={{ textAlign: "right" }}>Valor un.</span><span style={{ textAlign: "right" }}>Total</span><span />
    </div>
  );
  const linha = (i: ItemOS) => (
    <div key={i.key} className="grid gap-3 items-center" style={{ gridTemplateColumns: GRID, padding: "8px 0", borderBottom: `1px solid ${OS_COR.linha}` }}>
      <div className="flex items-center gap-2" style={{ ...caixa, background: "white", overflow: "hidden" }} title={i.nome}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.nome}</span>
        {chip(i.tipo === "peca" ? "estoque" : "serviço")}
      </div>
      <input value={i.qtd} disabled={bloqueado} inputMode="decimal" onChange={(e) => set(i.key, { qtd: e.target.value.replace(/[^\d,]/g, "") })}
        style={{ ...caixa, textAlign: "right" }} />
      <input value={i.valor} disabled={bloqueado} inputMode="numeric" placeholder="0,00" onChange={(e) => set(i.key, { valor: maskMoney(e.target.value) })}
        style={{ ...caixa, textAlign: "right" }} />
      <span style={{ textAlign: "right", fontSize: 14, color: i.valor === "" ? "#9CA3AF" : OS_COR.texto }}>{i.valor === "" ? "—" : num(totalItem(i))}</span>
      {!bloqueado
        ? <button onClick={() => remover(i.key)} title="Tirar da OS" className="p-1 rounded-lg hover:bg-red-50 flex justify-center"><Trash2 size={16} style={{ color: "#DC2626" }} /></button>
        : <span />}
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <p style={titulo}>Peças</p>
        {cabecalho}
        {pecasLinhas.map(linha)}
        {pecasLinhas.length === 0 && (
          <p style={{ fontSize: 13, color: "#9CA3AF", padding: "10px 0", borderBottom: `1px solid ${OS_COR.linha}` }}>Nenhuma peça na OS ainda.</p>
        )}
        {!bloqueado && (
          <div className="relative flex gap-3 mt-3">
            <div className="flex items-center gap-2 flex-1" style={{ ...caixa, padding: "9px 12px" }}>
              <Search size={16} style={{ color: "#9CA3AF" }} />
              <input ref={buscaRef} value={busca} onChange={(e) => { setBusca(e.target.value); setLista(true); }}
                onFocus={() => setLista(true)} onBlur={() => setTimeout(() => setLista(false), 150)}
                placeholder="Buscar peça no estoque pelo nome ou código"
                style={{ border: "none", outline: "none", flex: 1, fontSize: 14, background: "transparent" }} />
            </div>
            <button onClick={() => { setLista(true); buscaRef.current?.focus(); }}
              className="flex items-center gap-1.5 px-5 rounded-lg" style={{ border: `1px solid ${OS_COR.borda}`, fontSize: 14, color: OS_COR.texto, background: "white" }}>
              <Plus size={16} /> Peça
            </button>
            {lista && (
              <div className="absolute z-20 left-0 right-0 bg-white rounded-xl overflow-y-auto" style={{ top: "100%", marginTop: 4, maxHeight: 280, border: `1px solid ${OS_COR.linha}`, boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
                {resultados.map((p) => (
                  <button key={p.id} onMouseDown={(e) => e.preventDefault()} onClick={() => addPeca(p)} disabled={p.disponivel <= 0}
                    className="w-full flex justify-between items-center px-3 py-2 text-left hover:bg-blue-50"
                    style={{ fontSize: 14, opacity: p.disponivel <= 0 ? 0.5 : 1, borderBottom: "1px solid #F3F4F6" }}>
                    <span>{p.nome}{p.sku ? <span style={{ color: "#9CA3AF" }}> · {p.sku}</span> : null}</span>
                    <span style={{ fontSize: 12, color: p.disponivel > 0 ? "#16A34A" : "#DC2626" }}>{p.disponivel > 0 ? `${p.disponivel} em estoque` : "sem estoque"}</span>
                  </button>
                ))}
                {resultados.length === 0 && (
                  <p style={{ fontSize: 13, color: "#9CA3AF", padding: "10px 12px" }}>
                    {pecas.length === 0 ? "Carregando peças do estoque..." : "Nenhuma peça com esse nome no estoque. Cadastre a peça no Estoque para usar na OS."}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        <p style={titulo}>Mão de obra</p>
        {cabecalho}
        {servLinhas.map(linha)}
        <div className="grid gap-3 items-center" style={{ gridTemplateColumns: GRID, padding: "8px 0", borderBottom: `1px solid ${OS_COR.linha}` }}>
          <div style={{ ...caixa, background: OS_COR.fundo, color: OS_COR.texto }}>
            Serviço do mecânico{mecanico ? ` · ${mecanico}` : ""}
          </div>
          <span style={{ textAlign: "right", fontSize: 14, color: OS_COR.suave, paddingRight: 12 }}>1</span>
          <input value={maoDeObra} disabled={maoDeObraBloqueada} inputMode="numeric" placeholder="0,00" onChange={(e) => onMaoDeObra(maskMoney(e.target.value))}
            style={{ ...caixa, textAlign: "right" }} />
          <span style={{ textAlign: "right", fontSize: 14, color: maoDeObra === "" ? "#9CA3AF" : OS_COR.texto }}>{maoDeObra === "" ? "—" : num(valorMec)}</span>
          <span />
        </div>
        <p style={{ fontSize: 12, color: "#9CA3AF", marginTop: 6 }}>O valor do mecânico é a mão de obra da OS: entra no total. Pode ficar vazio e ser preenchido no final, quando o serviço terminar.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl px-4 py-3" style={{ background: OS_COR.fundo }}>
          <p style={{ fontSize: 13, color: OS_COR.suave }}>Peças</p>
          <p style={{ fontSize: 20, fontWeight: 500, color: OS_COR.texto }}>{brl(totalPecas)}</p>
        </div>
        <div className="rounded-xl px-4 py-3" style={{ background: OS_COR.fundo }}>
          <p style={{ fontSize: 13, color: OS_COR.suave }}>Mão de obra</p>
          <p style={{ fontSize: 20, fontWeight: 500, color: OS_COR.texto }}>{brl(totalMao)}</p>
        </div>
        <div className="rounded-xl px-4 py-3" style={{ background: OS_COR.azulFundo }}>
          <p style={{ fontSize: 13, color: OS_COR.azul }}>Total da OS</p>
          <p style={{ fontSize: 20, fontWeight: 500, color: OS_COR.azul }}>{brl(totalPecas + totalMao)}</p>
        </div>
      </div>
    </div>
  );
}
