import React, { useEffect, useState } from "react";
import { OSItensEditor, OS_COR, itensDaOS, validarItens } from "./OSItensEditor";
import { ClienteBusca, acharCliente, cadastroRapido } from "./ClienteBusca";
import { maskMoney, parseMoney, moneyText } from "../../lib/masks";
import { Plus, Wrench, Clock, CheckCircle, AlertCircle, X, Printer, ThumbsUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchClientes, type Cliente } from "../../lib/clientesData";
import { fetchDefaultWarehouse } from "../../lib/salesData";
import {
  fetchOrdens, fetchMecanicos, criarOrdem, alterarStatusOS, aprovarOS,
  criarMecanico, alternarDisponibilidadeMecanico, excluirMecanico,
  salvarItensOS, salvarValorMecanico, fetchPecasParaOS, fetchEstoqueAutogestao, nomeVeiculoEstoque,
  STATUS_LABEL, TRANSICOES_VALIDAS,
  type OrdemServico, type Mecanico, type StatusOS, type ItemOS, type PecaDisponivel, type VeiculoEstoque,
} from "../../lib/workshopData";

type Aba = "ordens" | "mecanicos";

const STATUS_STYLE: Record<StatusOS, { color: string; bg: string; icon: React.ReactNode }> = {
  open:               { color: "#6B7280", bg: "#F3F4F6", icon: <Clock size={12} /> },
  diagnosing:         { color: "#8B5CF6", bg: "#EDE9FE", icon: <Wrench size={12} /> },
  awaiting_approval:  { color: "#F59E0B", bg: "#FEF3C7", icon: <AlertCircle size={12} /> },
  in_progress:        { color: "#3B82F6", bg: "#DBEAFE", icon: <Wrench size={12} /> },
  awaiting_parts:     { color: "#F59E0B", bg: "#FEF3C7", icon: <AlertCircle size={12} /> },
  completed:          { color: "#22C55E", bg: "#D1FAE5", icon: <CheckCircle size={12} /> },
  delivered:          { color: "#16A34A", bg: "#DCFCE7", icon: <CheckCircle size={12} /> },
  cancelled:          { color: "#EF4444", bg: "#FEE2E2", icon: <X size={12} /> },
};

function totalOS(os: OrdemServico) {
  // O valor do mecânico é a mão de obra da OS e entra no total
  return os.servicos.reduce((s, sv) => s + sv.valor, 0) + os.pecas.reduce((s, p) => s + p.valor, 0) + (os.valorMecanico || 0);
}

function imprimirOS(os: OrdemServico) {
  const total = totalOS(os);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>OS ${os.code}</title>
<style>
  body{font-family:Arial,sans-serif;font-size:13px;margin:24px;color:#000;}
  .header{text-align:center;margin-bottom:16px;border-bottom:2px solid #000;padding-bottom:10px;}
  .header h1{font-size:24px;font-weight:bold;margin:0 0 2px;}
  .pedido-bar{display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #aaa;margin-bottom:12px;}
  .pedido-num{font-size:22px;font-weight:bold;color:#c00;}
  .info-grid{display:grid;grid-template-columns:1fr 1fr;gap:3px 20px;margin-bottom:12px;font-size:12px;}
  .info-row{display:flex;gap:6px;} .info-label{font-weight:bold;min-width:60px;}
  table{width:100%;border-collapse:collapse;margin:8px 0;}
  th{background:#ddd;padding:6px 8px;text-align:left;font-size:12px;border:1px solid #bbb;}
  td{padding:5px 8px;border-bottom:1px solid #eee;font-size:12px;}
  .td-total{text-align:right;font-weight:600;}
  .servico-row td{background:#f5f5f5;font-style:italic;}
  .total-row td{font-weight:bold;font-size:14px;border-top:2px solid #000;padding-top:8px;}
  @media print{body{margin:0;}}
</style></head><body>
<div class="header"><h1>Sistema de Gestão de Loja</h1><p>Ordem de Serviço</p></div>
<div class="pedido-bar"><span style="font-weight:bold;font-size:14px;">OS</span><span class="pedido-num">${os.code}</span></div>
<div class="info-grid">
  <div class="info-row"><span class="info-label">Cliente:</span><span>${os.cliente}</span></div>
  <div class="info-row"><span class="info-label">Mecânico:</span><span>${os.mecanico ?? "—"}</span></div>
  <div class="info-row"><span class="info-label">Moto:</span><span>${os.moto}</span></div>
  <div class="info-row"><span class="info-label">Placa:</span><span>${os.placa ?? "—"}</span></div>
  <div class="info-row"><span class="info-label">Data:</span><span>${new Date(os.abertaEm).toLocaleDateString("pt-BR")}</span></div>
  <div class="info-row"><span class="info-label">Km:</span><span>${os.km?.toLocaleString("pt-BR") ?? "—"}</span></div>
</div>
<table><thead><tr><th>Discriminação</th><th style="text-align:right;width:110px;">Total</th></tr></thead><tbody>
${os.pecas.map(p => `<tr><td>${p.qtd.toLocaleString("pt-BR")} - ${p.nome}${p.qtd !== 1 ? ` (R$ ${p.unitario.toFixed(2)} un.)` : ""}</td><td class="td-total">R$ ${p.valor.toFixed(2)}</td></tr>`).join("")}
${os.servicos.map(sv => `<tr class="servico-row"><td>SERVIÇO: ${sv.qtd !== 1 ? `${sv.qtd.toLocaleString("pt-BR")} - ` : ""}${sv.nome}</td><td class="td-total">R$ ${sv.valor.toFixed(2)}</td></tr>`).join("")}
${os.valorMecanico > 0 ? `<tr class="servico-row"><td>MÃO DE OBRA</td><td class="td-total">R$ ${os.valorMecanico.toFixed(2)}</td></tr>` : ""}
<tr class="total-row"><td style="text-align:right;">TOTAL R$</td><td class="td-total">R$ ${total.toFixed(2)}</td></tr>
</tbody></table>
${os.relatoCliente ? `<p style="font-size:11px;color:#555;border-top:1px solid #ddd;padding-top:8px;margin-top:8px;"><strong>Relato do cliente:</strong> ${os.relatoCliente}</p>` : ""}
</body></html>`;
  const w = window.open("", "_blank", "width=620,height=750");
  if (w) { w.document.write(html); w.document.close(); w.print(); }
}

// Guarda a OS aberta e o rascunho da Nova OS: se a página recarregar (trocar de sistema), volta como estava
const RASCUNHO = "os-rascunho", OS_ABERTA = "os-aberta";
const ler = (k: string) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } };
const gravar = (k: string, v: unknown) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } };
const soPlaca = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, "");

const FORM_EMPTY = { clienteId: "", moto: "", placa: "", km: "", mecanicoId: "", relato: "", previsao: "" };

export function Mecanicos() {
  const { membership } = useAuth();
  const [aba, setAba] = useState<Aba>("ordens");
  const [ordens, setOrdens] = useState<OrdemServico[]>([]);
  const [mecanicos, setMecanicos] = useState<Mecanico[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [selecionada, setSelecionada] = useState<OrdemServico | null>(null);
  const [modalAberto, setModalAberto] = useState(false);
  const [filtroStatus, setFiltroStatus] = useState<StatusOS | "todas">("todas");
  const [salvando, setSalvando] = useState(false);
  const [mudandoStatus, setMudandoStatus] = useState(false);

  const [modalMecanico, setModalMecanico] = useState(false);
  const [novoMecanico, setNovoMecanico] = useState({ nome: "", especialidade: "" });
  const [salvandoMecanico, setSalvandoMecanico] = useState(false);
  const [excluindoMecanico, setExcluindoMecanico] = useState<Mecanico | null>(null);

  const [formOS, setFormOS] = useState(FORM_EMPTY);
  // Peças e serviços (valor digitado por quem opera) e valor do mecânico
  const [itensNovos, setItensNovos] = useState<ItemOS[]>([]);
  const [valorMecNovo, setValorMecNovo] = useState("");
  const [pecasEstoque, setPecasEstoque] = useState<PecaDisponivel[]>([]);
  const [itensEdit, setItensEdit] = useState<ItemOS[]>([]);
  const [itensSujos, setItensSujos] = useState(false);
  const [valorMecEdit, setValorMecEdit] = useState("");
  const [salvandoItens, setSalvandoItens] = useState(false);
  const [estoqueVeiculos, setEstoqueVeiculos] = useState<VeiculoEstoque[]>([]);
  const restaurou = React.useRef(false);
  const [listaMotos, setListaMotos] = useState<null | "moto" | "placa">(null);

  function carregarEstoque() {
    if (membership) fetchEstoqueAutogestao(membership.companyId).then(setEstoqueVeiculos).catch(() => setEstoqueVeiculos([]));
  }

  // Grava a OS aberta e o rascunho a cada mudança
  useEffect(() => { if (!loading) gravar(OS_ABERTA, selecionada?.id ?? null); }, [selecionada?.id, loading]);
  useEffect(() => {
    if (loading) return;
    gravar(RASCUNHO, modalAberto ? { form: formOS, itens: itensNovos, mec: valorMecNovo } : null);
  }, [modalAberto, formOS, itensNovos, valorMecNovo, loading]);

  async function carregarPecas() {
    if (!membership) return;
    try { setPecasEstoque(await fetchPecasParaOS(membership.companyId)); }
    catch (e: any) { toast.error("Erro ao carregar peças do estoque", { description: e.message }); }
  }

  // Ao abrir (ou recarregar) uma OS, monta as linhas editáveis a partir do que está salvo
  useEffect(() => {
    if (!selecionada) return;
    setItensEdit(itensDaOS(selecionada));
    setItensSujos(false);
    setValorMecEdit(selecionada.valorMecanico ? moneyText(selecionada.valorMecanico) : "");
  }, [selecionada]);
  useEffect(() => { if (selecionada) carregarPecas(); }, [selecionada?.id]);

  async function carregar() {
    if (!membership?.branchId) return;
    setLoading(true);
    try {
      const [os, mecs, cls, wh] = await Promise.all([
        fetchOrdens(membership.companyId, membership.branchId),
        fetchMecanicos(membership.companyId),
        fetchClientes(membership.companyId),
        fetchDefaultWarehouse(membership.branchId),
      ]);
      setOrdens(os); setMecanicos(mecs); setClientes(cls); setWarehouseId(wh);
      const abertaId = selecionada?.id ?? ler(OS_ABERTA);
      if (abertaId) setSelecionada(os.find(o => o.id === abertaId) ?? null);
      const r = restaurou.current ? null : ler(RASCUNHO);
      restaurou.current = true;
      if (r && !modalAberto) {
        setFormOS({ ...FORM_EMPTY, ...r.form }); setItensNovos(r.itens ?? []); setValorMecNovo(r.mec ?? "");
        carregarPecas(); carregarEstoque(); setModalAberto(true);
      }
    } catch (e: any) {
      toast.error("Erro ao carregar oficina", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, [membership]);

  const filtradas = ordens.filter(o => filtroStatus === "todas" || o.status === filtroStatus);

  function abrirNovaOS() {
    setFormOS(FORM_EMPTY);
    setItensNovos([]);
    setValorMecNovo("");
    carregarPecas();
    carregarEstoque();
    setModalAberto(true);
  }

  async function salvarItensDaOS() {
    if (!selecionada) return;
    const fechada = ["completed", "delivered", "cancelled"].includes(selecionada.status);
    const erro = fechada ? null : validarItens(itensEdit);
    if (erro) { toast.error(erro); return; }
    setSalvandoItens(true);
    try {
      if (!fechada && itensSujos) await salvarItensOS(selecionada.id, itensEdit, { servicos: selecionada.servicos, pecas: selecionada.pecas });
      const v = valorMecEdit === "" ? 0 : parseMoney(valorMecEdit);
      if (v !== selecionada.valorMecanico) await salvarValorMecanico(selecionada.id, v);
      toast.success("OS salva.");
      await carregar();
      carregarPecas();
    } catch (e: any) {
      toast.error("Não foi possível salvar as peças e serviços", { description: e.message, duration: 8000 });
      await carregar();
    } finally {
      setSalvandoItens(false);
    }
  }

  async function salvarOS() {
    if (!membership?.branchId || !warehouseId) return;
    if (!formOS.clienteId || !formOS.moto || !formOS.mecanicoId) {
      toast.error("Preencha cliente, moto e mecânico.");
      return;
    }
    const erro = validarItens(itensNovos);
    if (erro) { toast.error(erro); return; }
    setSalvando(true);
    try {
      const nova = await criarOrdem({
        companyId: membership.companyId, branchId: membership.branchId, warehouseId,
        clienteId: formOS.clienteId, moto: formOS.moto, placa: formOS.placa, km: formOS.km,
        mecanicoId: formOS.mecanicoId, previsao: formOS.previsao, relatoCliente: formOS.relato,
      });
      try {
        await salvarItensOS(nova.id, itensNovos, { servicos: [], pecas: [] });
        if (valorMecNovo !== "") await salvarValorMecanico(nova.id, parseMoney(valorMecNovo));
        toast.success(`${nova.code} criada!`);
      } catch (e: any) {
        // A OS já existe: o que faltou dá para completar abrindo a OS
        toast.warning(`${nova.code} criada, mas nem todos os itens foram salvos`, { description: e.message, duration: 10000 });
      }
      gravar(RASCUNHO, null);
      setModalAberto(false);
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível criar a OS", { description: e.message, duration: 8000 });
    } finally {
      setSalvando(false);
    }
  }

  async function mudarStatus(os: OrdemServico, novo: StatusOS) {
    setMudandoStatus(true);
    try {
      await alterarStatusOS(os.id, novo);
      toast.success(`OS ${os.code} → "${STATUS_LABEL[novo]}"`);
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível mudar o status", { description: e.message, duration: 8000 });
    } finally {
      setMudandoStatus(false);
    }
  }

  async function aprovar(os: OrdemServico) {
    try {
      await aprovarOS(os.id);
      toast.success("Aprovação do cliente registrada.");
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível registrar aprovação", { description: e.message });
    }
  }

  async function handleCriarMecanico() {
    if (!membership?.branchId || !novoMecanico.nome.trim()) { toast.error("Informe o nome do mecânico."); return; }
    setSalvandoMecanico(true);
    try {
      await criarMecanico(membership.companyId, membership.branchId, novoMecanico.nome.trim(), novoMecanico.especialidade.trim());
      toast.success("Mecânico cadastrado!");
      setModalMecanico(false);
      setNovoMecanico({ nome: "", especialidade: "" });
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível cadastrar", { description: e.message, duration: 8000 });
    } finally {
      setSalvandoMecanico(false);
    }
  }

  async function alternarDisponibilidade(m: Mecanico) {
    try {
      await alternarDisponibilidadeMecanico(m.id, !m.disponivel);
      toast.success(m.disponivel ? "Marcado como indisponível." : "Marcado como disponível.");
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível alterar", { description: e.message });
    }
  }

  async function handleExcluirMecanico() {
    if (!excluindoMecanico) return;
    try {
      await excluirMecanico(excluindoMecanico.id);
      toast.success("Mecânico excluído.");
      setExcluindoMecanico(null);
      await carregar();
    } catch (e: any) {
      toast.error("Não foi possível excluir", { description: e.message, duration: 8000 });
    }
  }

  if (loading) return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando oficina...</div>;

  return (
    <div className="space-y-4">
      {/* Abas */}
      <div className="flex gap-2">
        {(["ordens", "mecanicos"] as Aba[]).map(a => (
          <button key={a} onClick={() => setAba(a)}
            className="px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            style={{ background: aba === a ? "#F97316" : "white", color: aba === a ? "white" : "#6B7280", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
            {a === "ordens" ? "Ordens de Serviço" : "Mecânicos"}
          </button>
        ))}
      </div>

      {aba === "ordens" && (
        <>
          <div className="bg-white rounded-xl p-4 flex gap-3 items-center" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
            <select value={filtroStatus} onChange={e => setFiltroStatus(e.target.value as any)}
              style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>
              <option value="todas">Todos os status</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <span style={{ fontSize: 12, color: "#9CA3AF" }}>{filtradas.length} ordens</span>
            <button onClick={abrirNovaOS} className="ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#F97316" }}>
              <Plus size={14} /> Nova OS
            </button>
          </div>

          {filtradas.length === 0 ? (
            <div className="bg-white rounded-xl" style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
              Nenhuma ordem de serviço encontrada.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {filtradas.map(os => {
                const st = STATUS_STYLE[os.status];
                return (
                  <div key={os.id} onClick={() => setSelecionada(os)}
                    className="bg-white rounded-xl p-4 cursor-pointer transition-shadow"
                    style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.boxShadow = "0 4px 12px rgba(0,0,0,0.12)"}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.boxShadow = "0 1px 3px rgba(0,0,0,0.08)"}>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, fontWeight: 700, color: "#1A1F2E" }}>{os.code}</p>
                        <p style={{ fontSize: 13, color: "#374151" }}>{os.cliente}</p>
                      </div>
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: st.bg, color: st.color }}>
                        {st.icon} {STATUS_LABEL[os.status]}
                      </span>
                    </div>
                    <p style={{ fontSize: 12, color: "#6B7280" }}>{os.moto} {os.placa ? `· ${os.placa}` : ""}</p>
                    <p style={{ fontSize: 12, color: "#6B7280" }}>Mecânico: {os.mecanico ?? "—"}</p>
                    <div className="flex justify-between items-center mt-3 pt-2" style={{ borderTop: "1px solid #F3F4F6" }}>
                      <span style={{ fontSize: 11, color: "#9CA3AF" }}>{new Date(os.abertaEm).toLocaleDateString("pt-BR")}</span>
                      <span style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>R$ {totalOS(os).toFixed(2)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {aba === "mecanicos" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button onClick={() => setModalMecanico(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#F97316" }}>
              <Plus size={14} /> Novo Mecânico
            </button>
          </div>
          <div className="grid grid-cols-3 gap-4">
          {mecanicos.map(m => (
            <div key={m.id} className="bg-white rounded-xl p-4" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg" style={{ background: "#1A1F2E" }}>
                  {m.nome.split(" ").map(n => n[0]).slice(0, 2).join("")}
                </div>
                <div>
                  <p style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E" }}>{m.nome}</p>
                  <p style={{ fontSize: 12, color: "#6B7280" }}>{m.especialidade ?? "—"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 mb-3">
                <button onClick={() => alternarDisponibilidade(m)}
                  className="px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: m.disponivel ? "#D1FAE5" : "#F3F4F6", color: m.disponivel ? "#065F46" : "#9CA3AF" }}>
                  {m.disponivel ? "Disponível" : "Indisponível"}
                </button>
                <button onClick={() => setExcluindoMecanico(m)} title="Excluir mecânico" className="ml-auto p-1.5 rounded-lg hover:bg-red-50">
                  <Trash2 size={13} style={{ color: "#EF4444" }} />
                </button>
              </div>
              {(() => {
                // Soma do "valor do serviço do mecânico" nas OS deste mês (não canceladas)
                const mes = new Date().toISOString().slice(0, 7);
                const valor = ordens.filter(o => o.mecanicoId === m.id && o.status !== "cancelled" && o.abertaEm.slice(0, 7) === mes).reduce((t, o) => t + o.valorMecanico, 0);
                return (
                  <div className="rounded-lg p-2 mb-2 flex justify-between items-center" style={{ background: "#F9FAFB" }}>
                    <span style={{ fontSize: 11, color: "#6B7280" }}>Serviços no mês (a pagar ao mecânico)</span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E" }}>{valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span>
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg p-2 text-center" style={{ background: "#FFF7ED" }}>
                  <p style={{ fontSize: 16, fontWeight: 700, color: "#F97316" }}>{m.osAbertas}</p>
                  <p style={{ fontSize: 10, color: "#6B7280" }}>OS abertas</p>
                </div>
                <div className="rounded-lg p-2 text-center" style={{ background: "#F0FDF4" }}>
                  <p style={{ fontSize: 16, fontWeight: 700, color: "#22C55E" }}>{m.osConcluidas}</p>
                  <p style={{ fontSize: 10, color: "#6B7280" }}>OS concluídas</p>
                </div>
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      {/* Modal novo mecânico */}
      {modalMecanico && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 16 }}>Novo Mecânico</p>
            <div className="space-y-3">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Nome *</label>
                <input value={novoMecanico.nome} onChange={e => setNovoMecanico(f => ({ ...f, nome: e.target.value }))}
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} autoFocus />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Especialidade</label>
                <input value={novoMecanico.especialidade} onChange={e => setNovoMecanico(f => ({ ...f, especialidade: e.target.value }))}
                  placeholder="Ex: Motor e injeção, Freios e suspensão..."
                  style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, outline: "none" }} />
              </div>
            </div>
            <p style={{ fontSize: 11, color: "#9CA3AF", marginTop: 10 }}>
              Login pro mecânico acessar o sistema (se precisar) é feito separado, em Configurações → Usuários.
            </p>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setModalMecanico(false)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={handleCriarMecanico} disabled={salvandoMecanico}
                className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvandoMecanico ? 0.6 : 1 }}>
                {salvandoMecanico ? "Salvando..." : "Cadastrar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmar exclusão de mecânico */}
      {excluindoMecanico && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 8 }}>Excluir mecânico?</p>
            <p style={{ fontSize: 13, color: "#6B7280", marginBottom: 20 }}>
              "{excluindoMecanico.nome}" será apagado do banco. Se ele já tiver OS ou agendamento vinculado, o banco vai recusar — nesse caso, marque como indisponível em vez de excluir.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setExcluindoMecanico(null)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={handleExcluirMecanico} className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#EF4444" }}>Excluir</button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer de detalhes */}
      {selecionada && (
        <div className="fixed inset-0 z-50 flex items-center justify-end" style={{ background: "rgba(0,0,0,0.4)" }} onClick={() => setSelecionada(null)}>
          <div className="bg-white h-full overflow-y-auto p-6" style={{ width: "min(760px, 100vw)" }} onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-start mb-4">
              <div>
                <p style={{ fontSize: 20, fontWeight: 500, color: OS_COR.texto }}>{selecionada.code} · {selecionada.cliente}</p>
                <p style={{ fontSize: 13, color: OS_COR.suave, marginTop: 2 }}>Peças e mão de obra podem ser adicionadas, editadas ou removidas enquanto a OS não for entregue.</p>
              </div>
              <button onClick={() => setSelecionada(null)} className="p-1 hover:bg-gray-100 rounded-lg"><X size={18} /></button>
            </div>

            <div className="space-y-1 p-3 rounded-xl mb-4" style={{ background: "#F9FAFB" }}>
              <p style={{ fontSize: 12, color: "#374151" }}>Moto: {selecionada.moto} {selecionada.placa ? `· ${selecionada.placa}` : ""}</p>
              <p style={{ fontSize: 12, color: "#374151" }}>Km: {selecionada.km?.toLocaleString("pt-BR") ?? "—"}</p>
              <p style={{ fontSize: 12, color: "#374151" }}>Mecânico: {selecionada.mecanico ?? "—"}</p>
              <p style={{ fontSize: 12, color: "#374151" }}>Aberta em: {new Date(selecionada.abertaEm).toLocaleDateString("pt-BR")}</p>
              {selecionada.relatoCliente && <p style={{ fontSize: 12, color: "#374151" }}>Relato: {selecionada.relatoCliente}</p>}
            </div>

            <div className="mb-4">
              <p style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6 }}>Status</p>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-1 rounded-full text-xs font-medium" style={{ background: STATUS_STYLE[selecionada.status].bg, color: STATUS_STYLE[selecionada.status].color }}>
                  {STATUS_LABEL[selecionada.status]}
                </span>
                {TRANSICOES_VALIDAS[selecionada.status].map(s => (
                  <button key={s} disabled={mudandoStatus || (s === "completed" && !selecionada.aprovadoCliente)}
                    onClick={() => mudarStatus(selecionada, s)}
                    title={s === "completed" && !selecionada.aprovadoCliente ? "Precisa da aprovação do cliente primeiro" : ""}
                    className="px-2 py-1 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280", opacity: (s === "completed" && !selecionada.aprovadoCliente) ? 0.4 : 1 }}>
                    → {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
              {!selecionada.aprovadoCliente && selecionada.status !== "cancelled" && (
                <button onClick={() => aprovar(selecionada)}
                  className="mt-2 flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#DBEAFE", color: "#1D4ED8" }}>
                  <ThumbsUp size={12} /> Registrar aprovação do cliente
                </button>
              )}
            </div>

            {(() => {
              const fechada = ["completed", "delivered", "cancelled"].includes(selecionada.status);
              const maoFechada = ["delivered", "cancelled"].includes(selecionada.status);
              const mecMudou = (valorMecEdit === "" ? 0 : parseMoney(valorMecEdit)) !== selecionada.valorMecanico;
              const mudou = itensSujos || mecMudou;
              return (
                <div className="mb-4">
                  <OSItensEditor itens={itensEdit} onChange={(l) => { setItensEdit(l); setItensSujos(true); }}
                    pecas={pecasEstoque} bloqueado={fechada} mecanico={selecionada.mecanico}
                    maoDeObra={valorMecEdit} onMaoDeObra={setValorMecEdit} maoDeObraBloqueada={maoFechada} />
                  {mudou && !maoFechada && (
                    <div className="flex gap-2 mt-4">
                      <button onClick={() => { setItensEdit(itensDaOS(selecionada)); setItensSujos(false); setValorMecEdit(selecionada.valorMecanico ? moneyText(selecionada.valorMecanico) : ""); }}
                        className="px-4 py-2.5 rounded-lg text-sm" style={{ border: `1px solid ${OS_COR.borda}`, color: OS_COR.suave }}>Desfazer</button>
                      <button onClick={salvarItensDaOS} disabled={salvandoItens} className="flex-1 py-2.5 rounded-lg text-white text-sm font-semibold" style={{ background: "#F97316", opacity: salvandoItens ? 0.6 : 1 }}>
                        {salvandoItens ? "Salvando..." : "Salvar OS"}
                      </button>
                    </div>
                  )}
                  <p style={{ fontSize: 12, color: "#9CA3AF", marginTop: 10 }}>
                    {fechada
                      ? `OS ${STATUS_LABEL[selecionada.status].toLowerCase()}: as peças não podem mais ser alteradas.${maoFechada ? "" : " A mão de obra ainda pode ser preenchida."}`
                      : "As peças saem do estoque disponível ao entrar na OS e são baixadas quando a OS é concluída. Tirar uma peça devolve ao estoque."}
                  </p>
                </div>
              );
            })()}

            <button onClick={() => imprimirOS(selecionada)} className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
              <Printer size={14} /> Imprimir OS
            </button>
          </div>
        </div>
      )}

      {/* Modal nova OS */}
      {modalAberto && (() => {
        const lbl: React.CSSProperties = { fontSize: 13, color: OS_COR.suave, display: "block", marginBottom: 6 };
        const inp: React.CSSProperties = { width: "100%", border: `1px solid ${OS_COR.borda}`, borderRadius: 8, padding: "9px 12px", fontSize: 14, background: "white", color: OS_COR.texto, outline: "none" };
        const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const motasEstoque = estoqueVeiculos.filter(v => {
          if (listaMotos === "placa") {
            const p = soPlaca(formOS.placa);
            return !p || (v.placa ?? "").includes(p);
          }
          const q = semAcento(formOS.moto).replace(/[^a-z0-9 ]/g, " ").trim();
          if (!q) return true;
          const alvo = semAcento(`${nomeVeiculoEstoque(v)} ${v.placa ?? ""}`);
          const junto = alvo.replace(/[^a-z0-9]/g, "");
          return q.split(/\s+/).every(w => alvo.includes(w) || junto.includes(w));
        }).sort((a, b) => Number(a.situacao === "sold") - Number(b.situacao === "sold")).slice(0, 15);
        const escolherDoEstoque = (v: VeiculoEstoque) => {
          const dados = { moto: nomeVeiculoEstoque(v), placa: v.placa ?? "", km: v.km != null ? String(v.km) : "" };
          setListaMotos(null);
          if (v.situacao === "sold" && v.cliente) {
            // Vendida: o cliente da OS é o comprador. Se ainda não estiver cadastrado aqui, cadastra com os dados do AutoGestão.
            const ja = acharCliente(clientes, v.cliente, v.cliente_documento);
            setFormOS(f => ({ ...f, ...dados, km: dados.km || f.km, clienteId: ja?.id ?? "" }));
            if (!ja && membership) {
              cadastroRapido(membership.companyId, v.cliente, v.cliente_telefone ?? "", v.cliente_documento ?? "")
                .then(c => {
                  setClientes(l => [...l, c].sort((a, b) => a.nome.localeCompare(b.nome)));
                  setFormOS(f => (f.placa === dados.placa ? { ...f, clienteId: c.id } : f));
                  toast.success(`${c.nome} cadastrado como cliente.`);
                })
                .catch((e: any) => toast.error("Não foi possível cadastrar o comprador", { description: e.message }));
            }
            return;
          }
          // No estoque: o cliente é a própria loja, se estiver cadastrada
          const loja = clientes.filter(c => /milton/i.test(c.nome));
          setFormOS(f => ({ ...f, ...dados, km: dados.km || f.km, clienteId: f.clienteId || (loja.length === 1 ? loja[0].id : "") }));
        };
        const listaEstoque = listaMotos && (
          <div className="absolute z-20 left-0 bg-white rounded-xl overflow-y-auto" style={{ top: "100%", marginTop: 4, maxHeight: 280, minWidth: "100%", width: 520, border: `1px solid ${OS_COR.linha}`, boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
            <p style={{ fontSize: 11, color: "#9CA3AF", padding: "8px 12px 4px", textTransform: "uppercase", fontWeight: 600 }}>Motos da loja (AutoGestão) — no estoque e vendidas</p>
            {motasEstoque.map(v => (
              <button key={v.id} onMouseDown={e => e.preventDefault()} onClick={() => escolherDoEstoque(v)}
                className="w-full flex justify-between items-center gap-3 px-3 py-2 text-left hover:bg-blue-50" style={{ fontSize: 14, borderBottom: "1px solid #F3F4F6" }}>
                <span>
                  {nomeVeiculoEstoque(v)}
                  {v.situacao === "sold" && v.cliente && <span style={{ display: "block", fontSize: 12, color: OS_COR.suave }}>Comprador: {v.cliente}</span>}
                </span>
                <span className="flex items-center gap-2" style={{ fontSize: 12, color: OS_COR.suave, whiteSpace: "nowrap" }}>
                  {v.placa ?? "sem placa"}
                  {v.situacao === "reserved" && <span style={{ padding: "1px 6px", borderRadius: 999, background: "#FEF3C7", color: "#B45309" }}>reservada</span>}
                  {v.situacao === "sold" && <span style={{ padding: "1px 6px", borderRadius: 999, background: "#E5E7EB", color: "#374151" }}>vendida</span>}
                </span>
              </button>
            ))}
            {motasEstoque.length === 0 && (
              <p style={{ fontSize: 13, color: "#9CA3AF", padding: "6px 12px 10px" }}>
                {estoqueVeiculos.length === 0
                  ? "As motos do AutoGestão ainda não chegaram aqui. A lista é atualizada a cada 10 minutos."
                  : "Nenhuma moto da loja com esse nome ou placa. Se for moto de cliente de fora, é só continuar digitando."}
              </p>
            )}
          </div>
        );
        const doEstoque = formOS.placa ? estoqueVeiculos.find(v => v.placa && v.placa === soPlaca(formOS.placa)) : undefined;
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full flex flex-col" style={{ maxWidth: 860, maxHeight: "94vh" }}>
            <div className="px-8 pt-6 pb-3">
              <p style={{ fontSize: 20, fontWeight: 500, color: OS_COR.texto }}>Nova ordem de serviço</p>
            </div>
            <div className="px-8 pb-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label style={lbl}>Cliente *</label>
                  <ClienteBusca clientes={clientes} valor={formOS.clienteId} companyId={membership!.companyId} estilo={inp}
                    onChange={id => setFormOS(f => ({ ...f, clienteId: id }))}
                    onCriado={c => setClientes(l => [...l, c].sort((a, b) => a.nome.localeCompare(b.nome)))} />
                </div>
                <div>
                  <label style={lbl}>Mecânico *</label>
                  <select value={formOS.mecanicoId} onChange={e => setFormOS(f => ({ ...f, mecanicoId: e.target.value }))} style={inp}>
                    <option value="">Selecione...</option>
                    {mecanicos.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
                  </select>
                </div>
                <div className="relative">
                  <label style={lbl}>Placa</label>
                  <input value={formOS.placa} placeholder="Busca no estoque"
                    onChange={e => {
                      const placa = e.target.value.toUpperCase();
                      // Placa completa de uma moto do estoque: já preenche moto e km
                      const achou = soPlaca(placa).length >= 7 ? estoqueVeiculos.find(v => v.placa === soPlaca(placa)) : undefined;
                      if (achou) escolherDoEstoque(achou);
                      else { setFormOS(f => ({ ...f, placa })); setListaMotos("placa"); }
                    }}
                    onFocus={() => setListaMotos("placa")} onBlur={() => setTimeout(() => setListaMotos(null), 150)}
                    style={{ ...inp, letterSpacing: 1 }} />
                  {listaMotos === "placa" && listaEstoque}
                </div>
                <div>
                  <label style={lbl}>Km</label>
                  <input type="number" value={formOS.km} onChange={e => setFormOS(f => ({ ...f, km: e.target.value }))} placeholder="—" style={inp} />
                </div>
              </div>
              <div className="grid gap-3" style={{ gridTemplateColumns: "3fr 1fr" }}>
                <div className="relative">
                  <label style={lbl}>Moto * <span style={{ color: "#9CA3AF" }}>— digite ou escolha do estoque da loja</span></label>
                  <input value={formOS.moto} onChange={e => { setFormOS(f => ({ ...f, moto: e.target.value })); setListaMotos("moto"); }}
                    onFocus={() => setListaMotos("moto")} onBlur={() => setTimeout(() => setListaMotos(null), 150)}
                    placeholder="Ex: Honda CG 160, ou a placa de uma moto do estoque" style={inp} />
                  {listaMotos === "moto" && listaEstoque}
                  {doEstoque && <p style={{ fontSize: 12, color: OS_COR.azul, marginTop: 4 }}>
                    {doEstoque.situacao === "sold"
                      ? `Moto vendida${doEstoque.cliente ? ` para ${doEstoque.cliente}` : ""}.${formOS.clienteId ? " O comprador já está no campo Cliente." : doEstoque.cliente ? " Cadastrando o comprador..." : " Escolha ou cadastre o cliente."}`
                      : "Moto do estoque: quando a OS for concluída, as peças e a mão de obra entram como gasto dela no AutoGestão."}
                  </p>}
                </div>
                <div>
                  <label style={lbl}>Previsão</label>
                  <input type="date" value={formOS.previsao} onChange={e => setFormOS(f => ({ ...f, previsao: e.target.value }))} style={inp} />
                </div>
              </div>
              <div>
                <label style={lbl}>Relato do cliente</label>
                <textarea value={formOS.relato} onChange={e => setFormOS(f => ({ ...f, relato: e.target.value }))} rows={2} style={inp} />
              </div>

              <OSItensEditor itens={itensNovos} onChange={setItensNovos} pecas={pecasEstoque}
                maoDeObra={valorMecNovo} onMaoDeObra={setValorMecNovo} mecanico={mecanicos.find(m => m.id === formOS.mecanicoId)?.nome} />
            </div>
            <div className="flex gap-3 px-8 py-4" style={{ borderTop: `1px solid ${OS_COR.linha}` }}>
              <button onClick={() => { gravar(RASCUNHO, null); setModalAberto(false); }} className="flex-1 py-3 rounded-xl text-sm" style={{ border: `1px solid ${OS_COR.borda}`, color: OS_COR.suave }}>Cancelar</button>
              <button onClick={salvarOS} disabled={salvando} className="flex-1 py-3 rounded-xl text-white text-sm font-semibold" style={{ background: "#F97316", opacity: salvando ? 0.6 : 1 }}>
                {salvando ? "Salvando..." : "Criar OS"}
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
}