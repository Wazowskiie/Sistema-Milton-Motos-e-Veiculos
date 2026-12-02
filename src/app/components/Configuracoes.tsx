import React, { useEffect, useState } from "react";
import { Building2, Users, Tag, Layers, CreditCard, FileText, Printer, Database, Plus, Edit2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import {
  fetchEmpresa, salvarEmpresa, type DadosEmpresa,
  fetchPapeis, fetchUsuariosComPapel, fetchPerfisSemVinculo, vincularUsuario, alterarPapelUsuario, revogarUsuario, editarNomeUsuario,
  type Papel, type UsuarioComPapel,
  fetchCategoriasConf, criarCategoria, renomearCategoria, excluirCategoria, type CategoriaConf,
  fetchMarcasConf, criarMarca, renomearMarca, excluirMarca, type MarcaConf,
  fetchFormasPagamento, alternarFormaPagamento, type FormaPagamentoConf,
} from "../../lib/configuracoesData";
import { fetchPecasEstoque } from "../../lib/estoqueData";
import { fetchClientes } from "../../lib/clientesData";
import { baixarCSV } from "../../lib/relatoriosData";
import { supabase } from "../../lib/supabase";
import { maskCNPJ, maskPhone } from "../../lib/masks";

type Secao = "empresa" | "usuarios" | "categorias" | "marcas" | "pagamentos" | "fiscal" | "impressora" | "backup";

const SECOES: { id: Secao; label: string; icon: React.ReactNode }[] = [
  { id: "empresa", label: "Dados da Empresa", icon: <Building2 size={16} /> },
  { id: "usuarios", label: "Usuários e Permissões", icon: <Users size={16} /> },
  { id: "categorias", label: "Categorias", icon: <Tag size={16} /> },
  { id: "marcas", label: "Marcas", icon: <Layers size={16} /> },
  { id: "pagamentos", label: "Formas de Pagamento", icon: <CreditCard size={16} /> },
  { id: "fiscal", label: "Configurações Fiscais", icon: <FileText size={16} /> },
  { id: "impressora", label: "Impressora de Etiquetas", icon: <Printer size={16} /> },
  { id: "backup", label: "Backup e Exportação", icon: <Database size={16} /> },
];

function Campo({ label, value, onChange, type = "text", placeholder = "" }:
  { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <div>
      <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#374151", background: "white", outline: "none" }}
        onFocus={e => (e.target as HTMLInputElement).style.borderColor = "#F97316"}
        onBlur={e => (e.target as HTMLInputElement).style.borderColor = "#E5E7EB"}
      />
    </div>
  );
}

export function Configuracoes() {
  const { membership } = useAuth();
  const [secao, setSecao] = useState<Secao>("empresa");

  return (
    <div className="flex gap-5">
      <div className="bg-white rounded-xl p-3 shrink-0" style={{ width: 220, boxShadow: "0 1px 3px rgba(0,0,0,0.08)", alignSelf: "start" }}>
        {SECOES.map(s => (
          <button key={s.id} onClick={() => setSecao(s.id)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg mb-0.5 text-left transition-colors"
            style={{ background: secao === s.id ? "rgba(249,115,22,0.1)" : "transparent", color: secao === s.id ? "#F97316" : "#6B7280" }}>
            {s.icon}
            <span style={{ fontSize: 13, fontWeight: secao === s.id ? 600 : 400 }}>{s.label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 min-w-0">
        {secao === "empresa" && membership && <SecaoEmpresa companyId={membership.companyId} />}
        {secao === "usuarios" && membership && <SecaoUsuarios companyId={membership.companyId} />}
        {secao === "categorias" && membership && <SecaoCategorias companyId={membership.companyId} />}
        {secao === "marcas" && membership && <SecaoMarcas companyId={membership.companyId} />}
        {secao === "pagamentos" && membership && <SecaoPagamentos companyId={membership.companyId} />}
        {secao === "fiscal" && <SecaoFiscal />}
        {secao === "impressora" && <SecaoImpressora />}
        {secao === "backup" && membership && <SecaoBackup companyId={membership.companyId} />}
      </div>
    </div>
  );
}

function SecaoEmpresa({ companyId }: { companyId: string }) {
  const [dados, setDados] = useState<DadosEmpresa | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    fetchEmpresa(companyId).then(setDados).catch(e => toast.error("Erro ao carregar empresa", { description: e.message })).finally(() => setLoading(false));
  }, [companyId]);

  async function salvar() {
    if (!dados) return;
    const cnpjDigits = dados.taxId.replace(/\D/g, "");
    if (cnpjDigits.length !== 14) {
      toast.error("CNPJ inválido", { description: `Precisa ter exatamente 14 dígitos (você digitou ${cnpjDigits.length}).` });
      return;
    }
    setSalvando(true);
    try {
      await salvarEmpresa(companyId, { ...dados, taxId: cnpjDigits });
      toast.success("Dados da empresa salvos!");
    } catch (e: any) {
      toast.error("Não foi possível salvar", { description: e.message });
    } finally {
      setSalvando(false);
    }
  }

  if (loading || !dados) return <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>Carregando...</div>;

  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 20 }}>Dados da Empresa</p>
      <div className="grid grid-cols-2 gap-4">
        <Campo label="Razão Social" value={dados.legalName} onChange={v => setDados({ ...dados, legalName: v })} />
        <Campo label="Nome Fantasia" value={dados.tradeName ?? ""} onChange={v => setDados({ ...dados, tradeName: v })} />
        <Campo label="CNPJ" value={maskCNPJ(dados.taxId)} onChange={v => setDados({ ...dados, taxId: v })} placeholder="00.000.000/0000-00" />
        <Campo label="Inscrição Estadual" value={dados.stateRegistration ?? ""} onChange={v => setDados({ ...dados, stateRegistration: v })} />
        <Campo label="Telefone" value={maskPhone(dados.phone ?? "")} onChange={v => setDados({ ...dados, phone: v })} placeholder="(00) 00000-0000" />
        <Campo label="E-mail" value={dados.email ?? ""} onChange={v => setDados({ ...dados, email: v })} type="email" />
      </div>
      <p style={{ fontSize: 11, color: "#9CA3AF", marginTop: 12 }}>
        Troque o CNPJ pelo real da loja antes de ir pra produção — endereço e logo ainda não estão ligados a esta tela.
      </p>
      <div className="flex justify-end mt-6">
        <button onClick={salvar} disabled={salvando} className="px-6 py-2 rounded-lg text-white text-sm font-medium" style={{ background: "#F97316", opacity: salvando ? 0.6 : 1 }}>
          {salvando ? "Salvando..." : "Salvar alterações"}
        </button>
      </div>
    </div>
  );
}

function SecaoUsuarios({ companyId }: { companyId: string }) {
  const [usuarios, setUsuarios] = useState<UsuarioComPapel[]>([]);
  const [semVinculo, setSemVinculo] = useState<{ id: string; nome: string }[]>([]);
  const [papeis, setPapeis] = useState<Papel[]>([]);
  const [loading, setLoading] = useState(true);
  const [vinculando, setVinculando] = useState<{ userId: string; roleId: string } | null>(null);
  const [editandoNome, setEditandoNome] = useState<{ userId: string; nome: string } | null>(null);

  async function carregar() {
    setLoading(true);
    try {
      const [us, sv, pp] = await Promise.all([fetchUsuariosComPapel(companyId), fetchPerfisSemVinculo(companyId), fetchPapeis(companyId)]);
      setUsuarios(us); setSemVinculo(sv); setPapeis(pp);
    } catch (e: any) {
      toast.error("Erro ao carregar usuários", { description: e.message });
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { carregar(); }, [companyId]);

  async function mudarPapel(userId: string, roleId: string) {
    try {
      await alterarPapelUsuario(companyId, userId, roleId);
      toast.success("Papel atualizado.");
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível mudar o papel", { description: e.message });
    }
  }

  async function revogar(userId: string) {
    try {
      await revogarUsuario(companyId, userId);
      toast.success("Acesso revogado.");
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível revogar", { description: e.message });
    }
  }

  async function salvarNome() {
    if (!editandoNome || !editandoNome.nome.trim()) return;
    try {
      await editarNomeUsuario(editandoNome.userId, editandoNome.nome.trim());
      toast.success("Nome atualizado.");
      setEditandoNome(null);
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível salvar o nome", { description: e.message, duration: 8000 });
    }
  }

  async function confirmarVinculo() {
    if (!vinculando) return;
    try {
      await vincularUsuario(companyId, vinculando.userId, vinculando.roleId);
      toast.success("Usuário vinculado!");
      setVinculando(null);
      carregar();
    } catch (e: any) {
      toast.error("Não foi possível vincular", { description: e.message });
    }
  }

  if (loading) return <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>Carregando...</div>;

  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 4 }}>Usuários e Permissões</p>
      <p style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 16 }}>
        Criar um usuário novo (com senha) precisa ser feito no painel do Supabase → Authentication → Users.
        Aqui você vincula esse usuário à empresa e escolhe o papel dele.
      </p>

      <div className="space-y-3 mb-6">
        {usuarios.map(u => (
          <div key={u.userId} className="flex items-center gap-4 p-4 rounded-xl" style={{ border: "1px solid #F3F4F6" }}>
            <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold shrink-0" style={{ background: "#F97316" }}>
              {u.nome.split(" ").map(n => n[0]).slice(0, 2).join("")}
            </div>
            <div className="flex-1">
              {editandoNome?.userId === u.userId ? (
                <div className="flex items-center gap-2">
                  <input value={editandoNome.nome} onChange={e => setEditandoNome({ ...editandoNome, nome: e.target.value })}
                    autoFocus onKeyDown={e => e.key === "Enter" && salvarNome()}
                    style={{ fontSize: 13, border: "1px solid #F97316", borderRadius: 6, padding: "3px 8px" }} />
                  <button onClick={salvarNome} className="px-2 py-1 rounded-lg text-xs text-white" style={{ background: "#22C55E" }}>OK</button>
                  <button onClick={() => setEditandoNome(null)} className="px-2 py-1 rounded-lg text-xs" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>Cancelar</button>
                </div>
              ) : (
                <button onClick={() => setEditandoNome({ userId: u.userId, nome: u.nome === "(sem nome)" ? "" : u.nome })}
                  className="flex items-center gap-2 group" title="Clique para editar o nome">
                  <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>{u.nome}</p>
                  <Edit2 size={11} style={{ color: "#D1D5DB" }} />
                </button>
              )}
            </div>
            <select value={u.papelId} onChange={e => mudarPapel(u.userId, e.target.value)}
              style={{ fontSize: 12, border: "1px solid #E5E7EB", borderRadius: 8, padding: "6px 10px", color: "#374151" }}>
              {papeis.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button onClick={() => revogar(u.userId)} title="Revogar acesso deste usuário à empresa (não apaga o login dele, só tira o acesso)" className="p-1.5 rounded-lg hover:bg-red-50">
              <Trash2 size={13} style={{ color: "#EF4444" }} />
            </button>
          </div>
        ))}
      </div>

      {semVinculo.length > 0 && (
        <div className="p-4 rounded-xl" style={{ background: "#FFF7ED", border: "1px dashed #FDBA74" }}>
          <p style={{ fontSize: 12, fontWeight: 600, color: "#9A3412", marginBottom: 8 }}>
            Usuários que já fizeram login mas ainda não têm acesso liberado
          </p>
          <div className="space-y-2">
            {semVinculo.map(p => (
              <div key={p.id} className="flex items-center justify-between p-2 rounded-lg bg-white">
                <span style={{ fontSize: 13, color: "#374151" }}>{p.nome}</span>
                <button onClick={() => setVinculando({ userId: p.id, roleId: papeis[0]?.id ?? "" })}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white" style={{ background: "#F97316" }}>
                  <Plus size={12} /> Liberar acesso
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {vinculando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E" }}>Liberar acesso</p>
              <button onClick={() => setVinculando(null)}><X size={16} /></button>
            </div>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Papel</label>
            <select value={vinculando.roleId} onChange={e => setVinculando({ ...vinculando, roleId: e.target.value })}
              className="w-full rounded-lg px-3 py-2 mb-4" style={{ border: "1px solid #E5E7EB", fontSize: 13 }}>
              {papeis.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button onClick={confirmarVinculo} className="w-full py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316" }}>Confirmar</button>
          </div>
        </div>
      )}
    </div>
  );
}

function SecaoCategorias({ companyId }: { companyId: string }) {
  const [categorias, setCategorias] = useState<CategoriaConf[]>([]);
  const [loading, setLoading] = useState(true);
  const [nova, setNova] = useState("");
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null);

  async function carregar() {
    setLoading(true);
    try { setCategorias(await fetchCategoriasConf(companyId)); }
    catch (e: any) { toast.error("Erro ao carregar categorias", { description: e.message }); }
    finally { setLoading(false); }
  }
  useEffect(() => { carregar(); }, [companyId]);

  async function adicionar() {
    if (!nova.trim()) return;
    try { await criarCategoria(companyId, nova.trim()); setNova(""); toast.success("Categoria criada!"); carregar(); }
    catch (e: any) { toast.error("Não foi possível criar", { description: e.message }); }
  }
  async function salvarEdicao() {
    if (!editando) return;
    try { await renomearCategoria(editando.id, editando.nome); setEditando(null); toast.success("Categoria renomeada."); carregar(); }
    catch (e: any) { toast.error("Não foi possível renomear", { description: e.message }); }
  }
  async function excluir(id: string) {
    try { await excluirCategoria(id); toast.success("Categoria excluída."); carregar(); }
    catch (e: any) { toast.error("Não foi possível excluir", { description: e.message, duration: 6000 }); }
  }

  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <div className="flex justify-between items-center mb-5">
        <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>Gerenciamento de Categorias</p>
        <div className="flex gap-2">
          <input value={nova} onChange={e => setNova(e.target.value)} placeholder="Nova categoria..."
            style={{ fontSize: 13, border: "1px solid #E5E7EB", borderRadius: 8, padding: "6px 10px" }} />
          <button onClick={adicionar} className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#F97316" }}>
            <Plus size={14} /> Adicionar
          </button>
        </div>
      </div>
      {loading ? <p style={{ fontSize: 13, color: "#9CA3AF" }}>Carregando...</p> : (
        <div className="grid grid-cols-2 gap-2">
          {categorias.map(c => (
            <div key={c.id} className="flex items-center justify-between p-3 rounded-xl" style={{ border: "1px solid #F3F4F6" }}>
              {editando?.id === c.id ? (
                <input value={editando.nome} onChange={e => setEditando({ ...editando, nome: e.target.value })} autoFocus
                  onKeyDown={e => e.key === "Enter" && salvarEdicao()}
                  style={{ fontSize: 13, border: "1px solid #F97316", borderRadius: 6, padding: "2px 6px", flex: 1, marginRight: 8 }} />
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full" style={{ background: "#F97316" }} />
                  <span style={{ fontSize: 13, color: "#374151" }}>{c.name}</span>
                </div>
              )}
              <div className="flex gap-1">
                {editando?.id === c.id ? (
                  <button onClick={salvarEdicao} className="px-2 py-1 rounded-lg text-xs text-white" style={{ background: "#22C55E" }}>OK</button>
                ) : (
                  <button onClick={() => setEditando({ id: c.id, nome: c.name })} className="p-1.5 rounded-lg hover:bg-gray-100"><Edit2 size={12} style={{ color: "#6B7280" }} /></button>
                )}
                <button onClick={() => excluir(c.id)} className="p-1.5 rounded-lg hover:bg-red-50"><Trash2 size={12} style={{ color: "#EF4444" }} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SecaoMarcas({ companyId }: { companyId: string }) {
  const [marcas, setMarcas] = useState<MarcaConf[]>([]);
  const [loading, setLoading] = useState(true);
  const [nova, setNova] = useState("");
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null);

  async function carregar() {
    setLoading(true);
    try { setMarcas(await fetchMarcasConf(companyId)); }
    catch (e: any) { toast.error("Erro ao carregar marcas", { description: e.message }); }
    finally { setLoading(false); }
  }
  useEffect(() => { carregar(); }, [companyId]);

  async function adicionar() {
    if (!nova.trim()) return;
    try { await criarMarca(companyId, nova.trim()); setNova(""); toast.success("Marca criada!"); carregar(); }
    catch (e: any) { toast.error("Não foi possível criar", { description: e.message }); }
  }
  async function salvarEdicao() {
    if (!editando) return;
    try { await renomearMarca(editando.id, editando.nome); setEditando(null); toast.success("Marca renomeada."); carregar(); }
    catch (e: any) { toast.error("Não foi possível renomear", { description: e.message }); }
  }
  async function excluir(id: string) {
    try { await excluirMarca(id); toast.success("Marca excluída."); carregar(); }
    catch (e: any) { toast.error("Não foi possível excluir", { description: e.message, duration: 6000 }); }
  }

  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <div className="flex justify-between items-center mb-5">
        <div>
          <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>Gerenciamento de Marcas</p>
          <p style={{ fontSize: 12, color: "#9CA3AF" }}>As marcas de exemplo do seed ("Marca Fictícia A" etc.) podem ser renomeadas ou excluídas aqui.</p>
        </div>
        <div className="flex gap-2">
          <input value={nova} onChange={e => setNova(e.target.value)} placeholder="Nova marca..."
            style={{ fontSize: 13, border: "1px solid #E5E7EB", borderRadius: 8, padding: "6px 10px" }} />
          <button onClick={adicionar} className="flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm" style={{ background: "#F97316" }}>
            <Plus size={14} /> Adicionar
          </button>
        </div>
      </div>
      {loading ? <p style={{ fontSize: 13, color: "#9CA3AF" }}>Carregando...</p> : (
        <div className="grid grid-cols-2 gap-2">
          {marcas.map(m => (
            <div key={m.id} className="flex items-center justify-between p-3 rounded-xl" style={{ border: "1px solid #F3F4F6" }}>
              {editando?.id === m.id ? (
                <input value={editando.nome} onChange={e => setEditando({ ...editando, nome: e.target.value })} autoFocus
                  onKeyDown={e => e.key === "Enter" && salvarEdicao()}
                  style={{ fontSize: 13, border: "1px solid #F97316", borderRadius: 6, padding: "2px 6px", flex: 1, marginRight: 8 }} />
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full" style={{ background: "#3B82F6" }} />
                  <span style={{ fontSize: 13, color: "#374151" }}>{m.name}</span>
                </div>
              )}
              <div className="flex gap-1">
                {editando?.id === m.id ? (
                  <button onClick={salvarEdicao} className="px-2 py-1 rounded-lg text-xs text-white" style={{ background: "#22C55E" }}>OK</button>
                ) : (
                  <button onClick={() => setEditando({ id: m.id, nome: m.name })} className="p-1.5 rounded-lg hover:bg-gray-100"><Edit2 size={12} style={{ color: "#6B7280" }} /></button>
                )}
                <button onClick={() => excluir(m.id)} className="p-1.5 rounded-lg hover:bg-red-50"><Trash2 size={12} style={{ color: "#EF4444" }} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SecaoPagamentos({ companyId }: { companyId: string }) {
  const [formas, setFormas] = useState<FormaPagamentoConf[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFormasPagamento(companyId).then(setFormas).catch(e => toast.error("Erro", { description: e.message })).finally(() => setLoading(false));
  }, [companyId]);

  async function toggle(id: string, ativo: boolean) {
    setFormas(prev => prev.map(f => f.id === id ? { ...f, isActive: ativo } : f));
    try { await alternarFormaPagamento(id, ativo); }
    catch (e: any) {
      toast.error("Não foi possível alterar", { description: e.message });
      setFormas(prev => prev.map(f => f.id === id ? { ...f, isActive: !ativo } : f));
    }
  }

  if (loading) return <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>Carregando...</div>;

  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 4 }}>Formas de Pagamento</p>
      <p style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 16 }}>Desativar aqui some com a opção no PDV — não apaga o cadastro.</p>
      {formas.map(pg => (
        <div key={pg.id} className="flex items-center justify-between p-4 rounded-xl mb-2" style={{ border: "1px solid #F3F4F6" }}>
          <span style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{pg.name}</span>
          <label className="relative cursor-pointer">
            <input type="checkbox" checked={pg.isActive} onChange={e => toggle(pg.id, e.target.checked)} className="sr-only" />
            <div className="w-9 h-5 rounded-full" style={{ background: pg.isActive ? "#22C55E" : "#D1D5DB" }}>
              <div className="w-4 h-4 bg-white rounded-full absolute top-0.5 transition-transform" style={{ left: pg.isActive ? "calc(100% - 18px)" : 2, boxShadow: "0 1px 2px rgba(0,0,0,0.2)" }} />
            </div>
          </label>
        </div>
      ))}
    </div>
  );
}

function SecaoFiscal() {
  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 12 }}>Configurações Fiscais</p>
      <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.6 }}>
        O banco guarda CFOP, CST/CSOSN, NCM e alíquota <strong>por produto</strong> (tabela de perfis fiscais),
        não como uma configuração única da empresa como essa tela sugeria. E como não há integração com a
        SEFAZ (emissão de nota exige certificado digital — fora do escopo por enquanto), essas configurações
        não têm efeito prático hoje. Vou deixar essa tela pendente até decidirmos se vale a pena montar o
        cadastro de perfil fiscal por produto.
      </p>
    </div>
  );
}

function SecaoImpressora() {
  const [modelo, setModelo] = useState("Zebra ZD410");
  const [porta, setPorta] = useState("USB001");
  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 8 }}>Impressora de Etiquetas</p>
      <p style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 16 }}>
        Configuração de hardware fica só neste computador (não é algo que o banco de dados guarda) — ainda não
        conectei com uma impressora de verdade, isso é só a prévia visual.
      </p>
      <div className="grid grid-cols-2 gap-4 mb-6">
        <Campo label="Modelo da impressora" value={modelo} onChange={setModelo} />
        <Campo label="Porta / IP" value={porta} onChange={setPorta} />
      </div>
      <div className="p-4 rounded-xl mb-4" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
        <p style={{ fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 8 }}>Prévia da Etiqueta</p>
        <div className="flex items-center justify-center p-4 rounded-lg bg-white" style={{ border: "2px dashed #E5E7EB", minHeight: 80 }}>
          <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, textAlign: "center" }}>
            <p style={{ fontWeight: 700, fontSize: 12 }}>SUA LOJA</p>
            <p>Nome do produto</p>
            <p style={{ fontSize: 14, fontWeight: 700 }}>R$ 00,00</p>
            <p style={{ fontSize: 8 }}>||||| |||| ||||| ||||</p>
            <p style={{ fontSize: 8 }}>SKU-0000</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function SecaoBackup({ companyId }: { companyId: string }) {
  const [gerando, setGerando] = useState<string | null>(null);

  async function exportarEstoque() {
    setGerando("estoque");
    try {
      const pecas = await fetchPecasEstoque(companyId);
      baixarCSV("estoque", pecas.map(p => ({ SKU: p.sku, Produto: p.nome, Categoria: p.cat, Marca: p.marca, Entrada: p.entrada, Venda: p.venda, Estoque: p.qtd, Minimo: p.min })));
      toast.success("Estoque exportado!");
    } catch (e: any) { toast.error("Erro ao exportar", { description: e.message }); }
    finally { setGerando(null); }
  }

  async function exportarClientes() {
    setGerando("clientes");
    try {
      const clientes = await fetchClientes(companyId);
      baixarCSV("clientes", clientes.map(c => ({ Nome: c.nome, CPF: c.cpfCnpj ?? "", Telefone: c.telefone ?? "", "Total Gasto": c.totalGasto, "Ultima Compra": c.ultimaCompra ?? "" })));
      toast.success("Clientes exportados!");
    } catch (e: any) { toast.error("Erro ao exportar", { description: e.message }); }
    finally { setGerando(null); }
  }

  async function exportarVendas() {
    setGerando("vendas");
    try {
      const { data, error } = await supabase.from("sales").select("code, sold_at, total, status").eq("company_id", companyId).order("sold_at", { ascending: false }).limit(1000);
      if (error) throw error;
      baixarCSV("vendas", (data ?? []).map((v: any) => ({ Codigo: v.code, Data: v.sold_at, Total: v.total, Status: v.status })));
      toast.success("Vendas exportadas!");
    } catch (e: any) { toast.error("Erro ao exportar", { description: e.message }); }
    finally { setGerando(null); }
  }

  async function backupCompleto() {
    setGerando("backup");
    try {
      const [produtos, clientes, fornecedores, vendas] = await Promise.all([
        supabase.from("products").select("*").eq("company_id", companyId),
        supabase.from("customers").select("*").eq("company_id", companyId),
        supabase.from("suppliers").select("*").eq("company_id", companyId),
        supabase.from("sales").select("*").eq("company_id", companyId).limit(2000),
      ]);
      const pacote = { geradoEm: new Date().toISOString(), produtos: produtos.data, clientes: clientes.data, fornecedores: fornecedores.data, vendas: vendas.data };
      const blob = new Blob([JSON.stringify(pacote, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `backup_${new Date().toISOString().slice(0, 10)}.json`; a.click();
      URL.revokeObjectURL(url);
      toast.success("Backup gerado!");
    } catch (e: any) { toast.error("Erro ao gerar backup", { description: e.message }); }
    finally { setGerando(null); }
  }

  const botoes = [
    { titulo: "Backup completo", desc: "Exporta produtos, clientes, fornecedores e vendas em JSON", btn: "Gerar Backup", color: "#1A1F2E", key: "backup", onClick: backupCompleto },
    { titulo: "Exportar Estoque", desc: "CSV com todos os produtos e quantidades", btn: "Exportar CSV", color: "#22C55E", key: "estoque", onClick: exportarEstoque },
    { titulo: "Exportar Vendas", desc: "Últimas 1000 vendas em CSV", btn: "Exportar CSV", color: "#3B82F6", key: "vendas", onClick: exportarVendas },
    { titulo: "Exportar Clientes", desc: "Lista de clientes com total gasto", btn: "Exportar CSV", color: "#8B5CF6", key: "clientes", onClick: exportarClientes },
  ];

  return (
    <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 4 }}>Backup e Exportação</p>
      <p style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 16 }}>
        O backup automático diário citado antes não existe de verdade — teria que rodar em um servidor, não no seu navegador. Exportações abaixo são sob demanda e reais.
      </p>
      <div className="grid grid-cols-2 gap-4">
        {botoes.map(b => (
          <div key={b.titulo} className="p-4 rounded-xl" style={{ border: "1px solid #F3F4F6" }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E", marginBottom: 4 }}>{b.titulo}</p>
            <p style={{ fontSize: 12, color: "#6B7280", marginBottom: 12 }}>{b.desc}</p>
            <button onClick={b.onClick} disabled={gerando === b.key} className="px-4 py-2 rounded-lg text-white text-xs font-medium" style={{ background: b.color, opacity: gerando === b.key ? 0.6 : 1 }}>
              {gerando === b.key ? "Gerando..." : b.btn}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}