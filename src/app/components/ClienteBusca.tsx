import React, { useMemo, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { criarCliente, type Cliente } from "../../lib/clientesData";
import { maskCPF, maskPhone } from "../../lib/masks";

export const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const digitos = (t: string | null | undefined) => (t ?? "").replace(/\D/g, "");

/** Procura um cliente já cadastrado pelo CPF ou, sem CPF, pelo nome igual */
export function acharCliente(clientes: Cliente[], nome: string, documento?: string | null) {
  const doc = digitos(documento);
  if (doc) {
    const porDoc = clientes.find(c => digitos(c.cpfCnpj) === doc);
    if (porDoc) return porDoc;
  }
  const iguais = clientes.filter(c => semAcento(c.nome) === semAcento(nome));
  return iguais.length === 1 ? iguais[0] : undefined;
}

/** Cadastra o cliente (nome, telefone e CPF) e devolve no formato da lista */
export async function cadastroRapido(companyId: string, nome: string, telefone = "", cpf = ""): Promise<Cliente> {
  const { id } = await criarCliente({ companyId, nome: nome.trim(), cpfCnpj: cpf, telefone, email: "", loyaltyTierId: null });
  return { id, nome: nome.trim(), cpfCnpj: cpf || null, telefone: telefone || null, ultimaCompra: null, totalGasto: 0, fidelidade: null, saldoFiado: 0, ativo: true };
}

/** Campo Cliente da OS: busca pelo nome, CPF ou telefone, com cadastro rápido */
export function ClienteBusca({ clientes, valor, onChange, onCriado, companyId, estilo }: {
  clientes: Cliente[];
  valor: string;
  onChange: (id: string) => void;
  onCriado: (c: Cliente) => void;
  companyId: string;
  estilo: React.CSSProperties;
}) {
  const atual = clientes.find(c => c.id === valor);
  const [texto, setTexto] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);
  const [novo, setNovo] = useState<null | { nome: string; telefone: string; cpf: string }>(null);
  const [salvando, setSalvando] = useState(false);

  const busca = texto ?? "";
  const lista = useMemo(() => {
    const q = semAcento(busca), d = digitos(busca);
    const base = clientes.filter(c => c.ativo !== false);
    if (!q) return base.slice(0, 30);
    return base.filter(c => semAcento(c.nome).includes(q) || (d.length >= 3 && (digitos(c.cpfCnpj).includes(d) || digitos(c.telefone).includes(d)))).slice(0, 30);
  }, [busca, clientes]);

  const escolher = (c: Cliente) => { onChange(c.id); setTexto(null); setAberto(false); };

  async function salvarNovo() {
    if (!novo || !novo.nome.trim()) { toast.error("Informe o nome do cliente."); return; }
    setSalvando(true);
    try {
      const c = await cadastroRapido(companyId, novo.nome, novo.telefone, novo.cpf);
      onCriado(c);
      escolher(c);
      setNovo(null);
      toast.success(`${c.nome} cadastrado.`);
    } catch (e: any) {
      toast.error("Não foi possível cadastrar o cliente", { description: e.message });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="relative">
      <input value={texto ?? atual?.nome ?? ""} placeholder="Buscar ou cadastrar..."
        onChange={e => { setTexto(e.target.value); setAberto(true); if (valor) onChange(""); }}
        onFocus={() => setAberto(true)} onBlur={() => setTimeout(() => { setAberto(false); setTexto(null); }, 150)}
        style={estilo} />
      {aberto && (
        <div className="absolute z-30 left-0 bg-white rounded-xl overflow-y-auto" style={{ top: "100%", marginTop: 4, width: 340, maxHeight: 300, border: "1px solid #E5E7EB", boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
          {lista.map(c => (
            <button key={c.id} onMouseDown={e => e.preventDefault()} onClick={() => escolher(c)}
              className="w-full text-left px-3 py-2 hover:bg-blue-50" style={{ fontSize: 14, borderBottom: "1px solid #F3F4F6" }}>
              {c.nome}
              {(c.telefone || c.cpfCnpj) && <span style={{ display: "block", fontSize: 12, color: "#9CA3AF" }}>{[c.telefone, c.cpfCnpj].filter(Boolean).join(" · ")}</span>}
            </button>
          ))}
          {lista.length === 0 && <p style={{ fontSize: 13, color: "#9CA3AF", padding: "8px 12px" }}>Nenhum cliente encontrado.</p>}
          <button onMouseDown={e => e.preventDefault()}
            onClick={() => { setNovo({ nome: busca.trim(), telefone: "", cpf: "" }); setAberto(false); }}
            className="w-full flex items-center gap-2 text-left px-3 py-2.5" style={{ fontSize: 14, color: "#1D4ED8", background: "#EFF6FF" }}>
            <UserPlus size={16} /> {busca.trim() ? `Cadastrar "${busca.trim()}" como novo cliente` : "Cadastrar novo cliente"}
          </button>
        </div>
      )}

      {novo && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: "rgba(0,0,0,0.35)" }} onClick={() => setNovo(null)}>
          <div className="bg-white rounded-2xl w-full p-6 space-y-3" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <p style={{ fontSize: 17, fontWeight: 600, color: "#1A1F2E" }}>Cadastro rápido de cliente</p>
              <button onClick={() => setNovo(null)} className="p-1 rounded-lg hover:bg-gray-100"><X size={18} /></button>
            </div>
            <div>
              <label style={{ fontSize: 13, color: "#6B7280" }}>Nome *</label>
              <input autoFocus value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} style={{ ...estilo, marginTop: 4 }} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label style={{ fontSize: 13, color: "#6B7280" }}>Telefone</label>
                <input value={novo.telefone} inputMode="tel" onChange={e => setNovo({ ...novo, telefone: maskPhone(e.target.value) })} style={{ ...estilo, marginTop: 4 }} />
              </div>
              <div>
                <label style={{ fontSize: 13, color: "#6B7280" }}>CPF</label>
                <input value={novo.cpf} inputMode="numeric" onChange={e => setNovo({ ...novo, cpf: maskCPF(e.target.value) })} style={{ ...estilo, marginTop: 4 }} />
              </div>
            </div>
            <p style={{ fontSize: 12, color: "#9CA3AF" }}>O restante dos dados pode ser completado depois em Clientes.</p>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setNovo(null)} className="flex-1 py-2.5 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
              <button onClick={salvarNovo} disabled={salvando} className="flex-1 py-2.5 rounded-xl text-sm text-white font-semibold" style={{ background: "#F97316", opacity: salvando ? 0.6 : 1 }}>
                {salvando ? "Salvando..." : "Cadastrar e usar na OS"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
