import React, { useMemo, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { maskMoney, parseMoney, moneyText } from "../../lib/masks";
import type { ItemOS, PecaDisponivel, ServicoCatalogo, OrdemServico } from "../../lib/workshopData";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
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

/** Confere as linhas antes de salvar: toda linha precisa de nome, quantidade e valor digitado */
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

const cell: React.CSSProperties = { border: "1px solid #E5E7EB", borderRadius: 8, padding: "7px 10px", fontSize: 13, background: "white", width: "100%" };

/**
 * Peças e serviços da OS com valor digitado por quem opera (nada vem preenchido).
 * Peças são sempre do estoque: busca pelo nome ou código e escolhe da lista.
 */
export function OSItensEditor({ itens, onChange, pecas, catalogo, bloqueado }: {
  itens: ItemOS[];
  onChange: (itens: ItemOS[]) => void;
  pecas: PecaDisponivel[];
  catalogo: ServicoCatalogo[];
  bloqueado?: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [novoServico, setNovoServico] = useState("");
  const resultados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (q.length < 2) return [];
    return pecas.filter((p) => p.nome.toLowerCase().includes(q) || (p.sku ?? "").toLowerCase().includes(q)).slice(0, 8);
  }, [busca, pecas]);

  const set = (key: string, patch: Partial<ItemOS>) => onChange(itens.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const remover = (key: string) => onChange(itens.filter((i) => i.key !== key));
  const addPeca = (p: PecaDisponivel) => {
    onChange([...itens, { key: novaChave(), tipo: "peca", id: null, produtoId: p.id, nome: p.nome, qtd: "1", valor: "" }]);
    setBusca("");
  };
  const addServico = (nome: string) => {
    if (!nome.trim()) return;
    onChange([...itens, { key: novaChave(), tipo: "servico", id: null, produtoId: null, nome: nome.trim(), qtd: "1", valor: "" }]);
    setNovoServico("");
  };

  const pecasLinhas = itens.filter((i) => i.tipo === "peca");
  const servLinhas = itens.filter((i) => i.tipo === "servico");
  const totalPecas = pecasLinhas.reduce((t, i) => t + totalItem(i), 0);
  const totalServ = servLinhas.reduce((t, i) => t + totalItem(i), 0);

  const head = (
    <div className="grid gap-2 px-1 pb-1" style={{ gridTemplateColumns: "minmax(0,1fr) 70px 120px 100px 32px", fontSize: 11, color: "#9CA3AF", fontWeight: 600, textTransform: "uppercase" }}>
      <span>Descrição</span><span>Qtd</span><span style={{ textAlign: "right" }}>Valor un. (R$)</span><span style={{ textAlign: "right" }}>Total</span><span />
    </div>
  );
  const linha = (i: ItemOS) => (
    <div key={i.key} className="grid gap-2 items-center py-1" style={{ gridTemplateColumns: "minmax(0,1fr) 70px 120px 100px 32px" }}>
      {i.tipo === "peca"
        ? <div style={{ ...cell, background: "#F9FAFB" }} title="Peça do estoque">{i.nome}</div>
        : <input value={i.nome} disabled={bloqueado} onChange={(e) => set(i.key, { nome: e.target.value })} style={cell} />}
      <input value={i.qtd} disabled={bloqueado} inputMode="decimal" onChange={(e) => set(i.key, { qtd: e.target.value.replace(/[^\d,]/g, "") })} style={{ ...cell, textAlign: "center" }} />
      <input value={i.valor} disabled={bloqueado} inputMode="numeric" placeholder="0,00" onChange={(e) => set(i.key, { valor: maskMoney(e.target.value) })}
        style={{ ...cell, textAlign: "right", borderColor: i.valor === "" ? "#FDBA74" : "#E5E7EB" }} />
      <span style={{ textAlign: "right", fontSize: 13, fontWeight: 600, color: i.valor === "" ? "#D1D5DB" : "#1A1F2E" }}>{i.valor === "" ? "—" : brl(totalItem(i))}</span>
      {!bloqueado ? <button onClick={() => remover(i.key)} title="Tirar da OS" className="p-1.5 rounded-lg hover:bg-red-50"><Trash2 size={14} style={{ color: "#EF4444" }} /></button> : <span />}
    </div>
  );
  const titulo: React.CSSProperties = { fontSize: 13, fontWeight: 700, color: "#374151", marginBottom: 6 };

  return (
    <div className="space-y-5">
      <div>
        <p style={titulo}>Peças</p>
        {pecasLinhas.length > 0 && <>{head}{pecasLinhas.map(linha)}</>}
        {!bloqueado && (
          <div className="relative mt-2">
            <div className="flex items-center gap-2" style={{ ...cell, padding: "8px 12px" }}>
              <Search size={15} style={{ color: "#9CA3AF" }} />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar peça no estoque pelo nome ou código..."
                style={{ border: "none", outline: "none", flex: 1, fontSize: 13 }} />
            </div>
            {resultados.length > 0 && (
              <div className="absolute z-10 w-full mt-1 bg-white rounded-xl overflow-hidden" style={{ border: "1px solid #E5E7EB", boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
                {resultados.map((p) => (
                  <button key={p.id} onClick={() => addPeca(p)} disabled={p.disponivel <= 0}
                    className="w-full flex justify-between items-center px-3 py-2 text-left hover:bg-orange-50" style={{ fontSize: 13, opacity: p.disponivel <= 0 ? 0.5 : 1, borderBottom: "1px solid #F3F4F6" }}>
                    <span>{p.nome}{p.sku ? <span style={{ color: "#9CA3AF" }}> · {p.sku}</span> : null}</span>
                    <span style={{ fontSize: 12, color: p.disponivel > 0 ? "#16A34A" : "#EF4444" }}>{p.disponivel > 0 ? `${p.disponivel} em estoque` : "sem estoque"}</span>
                  </button>
                ))}
              </div>
            )}
            {busca.trim().length >= 2 && resultados.length === 0 && (
              <p style={{ fontSize: 12, color: "#9CA3AF", marginTop: 4 }}>Nenhuma peça com esse nome no estoque. Cadastre a peça no Estoque para usar na OS.</p>
            )}
          </div>
        )}
      </div>

      <div>
        <p style={titulo}>Serviços (mão de obra)</p>
        {servLinhas.length > 0 && <>{head}{servLinhas.map(linha)}</>}
        {!bloqueado && (
          <>
            {catalogo.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {catalogo.map((c) => (
                  <button key={c.id} onClick={() => addServico(c.nome)} className="px-3 py-1.5 rounded-xl text-xs" style={{ border: "1px solid #E5E7EB", color: "#4B5563" }}>+ {c.nome}</button>
                ))}
              </div>
            )}
            <div className="flex gap-2 mt-2">
              <input value={novoServico} onChange={(e) => setNovoServico(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addServico(novoServico); }}
                placeholder="Outro serviço (digite o nome)" style={{ ...cell, flex: 1 }} />
              <button onClick={() => addServico(novoServico)} className="flex items-center gap-1 px-4 rounded-xl text-sm text-white font-medium" style={{ background: "#1A1F2E" }}>
                <Plus size={14} /> Serviço
              </button>
            </div>
          </>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl p-3" style={{ background: "#F9FAFB" }}><p style={{ fontSize: 11, color: "#6B7280" }}>Peças</p><p style={{ fontSize: 16, fontWeight: 700 }}>{brl(totalPecas)}</p></div>
        <div className="rounded-xl p-3" style={{ background: "#F9FAFB" }}><p style={{ fontSize: 11, color: "#6B7280" }}>Mão de obra</p><p style={{ fontSize: 16, fontWeight: 700 }}>{brl(totalServ)}</p></div>
        <div className="rounded-xl p-3" style={{ background: "#FFF7ED" }}><p style={{ fontSize: 11, color: "#C2410C" }}>Total da OS</p><p style={{ fontSize: 16, fontWeight: 700, color: "#F97316" }}>{brl(totalPecas + totalServ)}</p></div>
      </div>
    </div>
  );
}
