import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Clock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { fetchAgenda, criarAgendamento, fetchVeiculosCliente, type ItemAgenda, type VeiculoCliente, type StatusAgenda } from "../../lib/agendaData";
import { fetchMecanicos, fetchServicosCatalogo, type Mecanico, type ServicoCatalogo } from "../../lib/workshopData";
import { fetchClientes, type Cliente } from "../../lib/clientesData";

const HORAS = ["08:00","09:00","10:00","11:00","12:00","13:00","14:00","15:00","16:00","17:00","18:00"];

const STATUS_COLORS: Record<StatusAgenda, { bg: string; color: string; border: string }> = {
  scheduled:   { bg: "#F3F4F6", color: "#6B7280", border: "#E5E7EB" },
  confirmed:   { bg: "#DBEAFE", color: "#1D4ED8", border: "#93C5FD" },
  in_progress: { bg: "#FEF3C7", color: "#92400E", border: "#FCD34D" },
  done:        { bg: "#D1FAE5", color: "#065F46", border: "#6EE7B7" },
  no_show:     { bg: "#FEE2E2", color: "#991B1B", border: "#FCA5A5" },
  cancelled:   { bg: "#F3F4F6", color: "#9CA3AF", border: "#E5E7EB" },
};
const STATUS_LABEL: Record<StatusAgenda, string> = {
  scheduled: "Agendado", confirmed: "Confirmado", in_progress: "Em andamento",
  done: "Concluído", no_show: "Não compareceu", cancelled: "Cancelado",
};

function gerarSemana(base: Date) {
  const seg = new Date(base);
  seg.setDate(base.getDate() - ((base.getDay() + 6) % 7));
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(seg);
    d.setDate(seg.getDate() + i);
    return d;
  });
}

const FORM_EMPTY = { clienteId: "", vehicleId: "", mecanicoId: "", servicoId: "" };

export function Agenda() {
  const { membership } = useAuth();
  const hoje = new Date();
  const [semanaBase, setSemanaBase] = useState(new Date(hoje));
  const [diaSel, setDiaSel] = useState(Math.min(((hoje.getDay() + 6) % 7), 5));
  const [mecanicoFiltro, setMecanicoFiltro] = useState<string>("Todos");

  const [agenda, setAgenda] = useState<ItemAgenda[]>([]);
  const [mecanicos, setMecanicos] = useState<Mecanico[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [catalogo, setCatalogo] = useState<ServicoCatalogo[]>([]);
  const [veiculosCliente, setVeiculosCliente] = useState<VeiculoCliente[]>([]);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const [novoModal, setNovoModal] = useState<{ hora: string } | null>(null);
  const [form, setForm] = useState(FORM_EMPTY);

  const semana = gerarSemana(semanaBase);
  const diasSemana = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const mesesPt = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];

  async function carregar() {
    if (!membership?.branchId) return;
    setLoading(true);
    try {
      const inicio = new Date(semana[0]); inicio.setHours(0, 0, 0, 0);
      const fim = new Date(semana[5]); fim.setHours(23, 59, 59, 999);
      const [ag, mecs, cls, cat] = await Promise.all([
        fetchAgenda(membership.companyId, membership.branchId, inicio, fim),
        fetchMecanicos(membership.companyId),
        fetchClientes(membership.companyId),
        fetchServicosCatalogo(membership.companyId),
      ]);
      setAgenda(ag); setMecanicos(mecs); setClientes(cls); setCatalogo(cat);
    } catch (e: any) {
      toast.error("Erro ao carregar agenda", { description: e.message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, [membership, semanaBase.toDateString()]);

  useEffect(() => {
    if (!membership || !form.clienteId) { setVeiculosCliente([]); return; }
    fetchVeiculosCliente(membership.companyId, form.clienteId).then(setVeiculosCliente).catch(() => {});
  }, [form.clienteId, membership]);

  const itemsDia = agenda.filter(a => {
    if (mecanicoFiltro !== "Todos" && a.mecanico !== mecanicoFiltro) return false;
    const d = new Date(a.inicio);
    return d.toDateString() === semana[diaSel]?.toDateString();
  });

  function itemNaHora(hora: string) {
    return itemsDia.find(a => new Date(a.inicio).toTimeString().slice(0, 5) === hora);
  }

  function abrirNovo(hora: string) {
    setForm(FORM_EMPTY);
    setNovoModal({ hora });
  }

  async function agendar() {
    if (!membership?.branchId || !novoModal) return;
    if (!form.clienteId || !form.mecanicoId || !form.servicoId) {
      toast.error("Preencha cliente, serviço e mecânico.");
      return;
    }
    const [h, m] = novoModal.hora.split(":").map(Number);
    const inicio = new Date(semana[diaSel]);
    inicio.setHours(h, m, 0, 0);

    setSalvando(true);
    try {
      await criarAgendamento({
        companyId: membership.companyId, branchId: membership.branchId,
        clienteId: form.clienteId, vehicleId: form.vehicleId || null,
        mecanicoId: form.mecanicoId, servicoId: form.servicoId,
        inicio, duracaoMinutos: 60,
      });
      toast.success("Agendado com sucesso!");
      setNovoModal(null);
      await carregar();
    } catch (e: any) {
      const msg = e.message?.includes("ex_appointments_mechanic_no_overlap")
        ? "Esse mecânico já tem outro agendamento nesse horário."
        : e.message;
      toast.error("Não foi possível agendar", { description: msg, duration: 8000 });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-4 flex items-center gap-4 flex-wrap" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="flex items-center gap-2">
          <button onClick={() => { const d = new Date(semanaBase); d.setDate(d.getDate() - 7); setSemanaBase(d); }}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100" style={{ border: "1px solid #E5E7EB" }}>
            <ChevronLeft size={14} />
          </button>
          <span style={{ fontSize: 14, fontWeight: 600, color: "#1A1F2E", minWidth: 160, textAlign: "center" }}>
            {semana[0].getDate()} – {semana[5].getDate()} de {mesesPt[semana[0].getMonth()]} {semana[0].getFullYear()}
          </span>
          <button onClick={() => { const d = new Date(semanaBase); d.setDate(d.getDate() + 7); setSemanaBase(d); }}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100" style={{ border: "1px solid #E5E7EB" }}>
            <ChevronRight size={14} />
          </button>
          <button onClick={() => setSemanaBase(new Date(hoje))}
            className="px-3 py-1.5 rounded-lg text-xs ml-1" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
            Hoje
          </button>
        </div>

        <div className="flex gap-1 rounded-lg p-1 ml-2 flex-wrap" style={{ background: "#F3F4F6" }}>
          {["Todos", ...mecanicos.map(m => m.nome)].map(m => (
            <button key={m} onClick={() => setMecanicoFiltro(m)}
              className="px-3 py-1.5 rounded-md text-xs transition-colors"
              style={{ background: mecanicoFiltro === m ? "white" : "transparent", color: mecanicoFiltro === m ? "#1A1F2E" : "#6B7280", fontWeight: mecanicoFiltro === m ? 600 : 400, boxShadow: mecanicoFiltro === m ? "0 1px 2px rgba(0,0,0,0.08)" : "none" }}>
              {m}
            </button>
          ))}
        </div>

        <button onClick={() => abrirNovo("09:00")}
          className="ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#F97316" }}>
          <Plus size={14} /> Agendar
        </button>
      </div>

      <div className="bg-white rounded-xl overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="grid" style={{ gridTemplateColumns: "64px repeat(6, 1fr)", borderBottom: "1px solid #F3F4F6" }}>
          <div style={{ background: "#F9FAFB", padding: "12px 0" }} />
          {semana.map((d, i) => {
            const isHoje = d.toDateString() === hoje.toDateString();
            return (
              <button key={i} onClick={() => setDiaSel(i)}
                className="py-3 text-center transition-colors"
                style={{ background: diaSel === i ? "rgba(249,115,22,0.06)" : "#F9FAFB", borderLeft: "1px solid #F3F4F6" }}>
                <p style={{ fontSize: 11, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em" }}>{diasSemana[i]}</p>
                <div className="w-8 h-8 rounded-full flex items-center justify-center mx-auto mt-1"
                  style={{ background: isHoje ? "#F97316" : diaSel === i ? "rgba(249,115,22,0.15)" : "transparent" }}>
                  <p style={{ fontSize: 14, fontWeight: 600, color: isHoje ? "white" : diaSel === i ? "#F97316" : "#1A1F2E" }}>{d.getDate()}</p>
                </div>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando agenda...</div>
        ) : (
          <div style={{ overflowY: "auto", maxHeight: "calc(100vh - 320px)" }}>
            {HORAS.map((hora) => (
              <div key={hora} className="grid" style={{ gridTemplateColumns: "64px repeat(6, 1fr)", borderBottom: "1px solid #F9FAFB", minHeight: 64 }}>
                <div className="px-3 pt-2 shrink-0" style={{ borderRight: "1px solid #F3F4F6", background: "#FAFAFA" }}>
                  <span style={{ fontSize: 11, color: "#9CA3AF" }}>{hora}</span>
                </div>
                {semana.map((_, di) => {
                  const isSelected = di === diaSel;
                  const item = isSelected ? itemNaHora(hora) : undefined;
                  return (
                    <div key={di} className="relative p-1"
                      style={{ borderLeft: "1px solid #F3F4F6", background: isSelected ? "rgba(249,115,22,0.02)" : "white" }}
                      onClick={() => { if (isSelected && !item) abrirNovo(hora); }}>
                      {item && (
                        <div className="rounded-lg p-2 h-full cursor-pointer transition-shadow"
                          style={{ background: STATUS_COLORS[item.status].bg, border: `1px solid ${STATUS_COLORS[item.status].border}`, minHeight: 60 }}
                          onClick={e => { e.stopPropagation(); toast.info(`${item.cliente} — ${item.servico}`, { description: STATUS_LABEL[item.status] }); }}>
                          <p style={{ fontSize: 11, fontWeight: 700, color: STATUS_COLORS[item.status].color, marginBottom: 1 }}>{item.cliente}</p>
                          <p style={{ fontSize: 10, color: STATUS_COLORS[item.status].color, opacity: 0.8 }}>{item.servico}</p>
                          <p style={{ fontSize: 10, color: STATUS_COLORS[item.status].color, opacity: 0.7, marginTop: 2 }}>👤 {item.mecanico.split(" ")[0]}</p>
                        </div>
                      )}
                      {isSelected && !item && (
                        <div className="w-full h-full flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity cursor-pointer rounded-lg"
                          style={{ border: "1px dashed #E5E7EB" }} onClick={() => abrirNovo(hora)}>
                          <Plus size={12} style={{ color: "#D1D5DB" }} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex gap-4 flex-wrap">
        {Object.entries(STATUS_LABEL).map(([k, label]) => (
          <div key={k} className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded" style={{ background: STATUS_COLORS[k as StatusAgenda].bg, border: `1px solid ${STATUS_COLORS[k as StatusAgenda].border}` }} />
            <span style={{ fontSize: 12, color: "#6B7280" }}>{label}</span>
          </div>
        ))}
      </div>

      {novoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <div className="flex justify-between items-center mb-5">
              <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>Agendar — {diasSemana[diaSel]} {semana[diaSel].getDate()}/{semana[diaSel].getMonth() + 1}, {novoModal.hora}</p>
              <button onClick={() => setNovoModal(null)} className="p-1 hover:bg-gray-100 rounded-lg"><Clock size={16} style={{ color: "#6B7280" }} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 3 }}>Cliente *</label>
                <select value={form.clienteId} onChange={e => setForm(f => ({ ...f, clienteId: e.target.value, vehicleId: "" }))}
                  className="w-full rounded-lg px-3 py-2" style={{ border: "1px solid #E5E7EB", fontSize: 13, outline: "none" }}>
                  <option value="">Selecione...</option>
                  {clientes.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </div>
              {veiculosCliente.length > 0 && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 3 }}>Moto</label>
                  <select value={form.vehicleId} onChange={e => setForm(f => ({ ...f, vehicleId: e.target.value }))}
                    className="w-full rounded-lg px-3 py-2" style={{ border: "1px solid #E5E7EB", fontSize: 13, outline: "none" }}>
                    <option value="">Sem moto cadastrada / não informar</option>
                    {veiculosCliente.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 3 }}>Serviço *</label>
                <select value={form.servicoId} onChange={e => setForm(f => ({ ...f, servicoId: e.target.value }))}
                  className="w-full rounded-lg px-3 py-2" style={{ border: "1px solid #E5E7EB", fontSize: 13, outline: "none" }}>
                  <option value="">Selecione...</option>
                  {catalogo.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 3 }}>Mecânico *</label>
                <select value={form.mecanicoId} onChange={e => setForm(f => ({ ...f, mecanicoId: e.target.value }))}
                  className="w-full rounded-lg px-3 py-2" style={{ border: "1px solid #E5E7EB", fontSize: 13, outline: "none" }}>
                  <option value="">Selecione...</option>
                  {mecanicos.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
                </select>
              </div>
              <p style={{ fontSize: 11, color: "#9CA3AF" }}>Duração fixa de 1h por enquanto — ajustar depois se precisar.</p>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setNovoModal(null)} className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={agendar} disabled={salvando}
                className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvando ? 0.6 : 1 }}>
                {salvando ? "Agendando..." : "Agendar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}