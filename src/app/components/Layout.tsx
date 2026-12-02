import React, { useState, useEffect } from "react";
import {
  LayoutDashboard, Package, Plus, FileText, Shield, Tag, ShoppingCart,
  AlertTriangle, Truck, Users, BarChart3, Settings, Bell, ChevronRight, LogOut, Menu, Wrench,
  Calendar, DollarSign, TrendingUp, Receipt, PackageCheck
} from "lucide-react";
import { GlobalSearch } from "./GlobalSearch";
import { useAuth } from "../../lib/AuthContext";
import { fetchContagemAlertas, fetchAlertas, type AlertaItem } from "../../lib/alertasData";

export type Screen =
  | "dashboard" | "estoque" | "cadastro-peca" | "importacao-nf"
  | "capacetes" | "acessorios" | "pdv" | "vendas" | "alertas" | "fornecedores"
  | "clientes" | "relatorios" | "configuracoes" | "mecanicos"
  | "agenda" | "caixa" | "financeiro" | "pecas";

interface NavItem { id: Screen; label: string; icon: React.ReactNode; badge?: number; group?: string; }

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard",     label: "Dashboard",        icon: <LayoutDashboard size={18} />, group: "geral" },
  { id: "cadastro-peca", label: "Cadastrar Peça",   icon: <Plus size={18} />,            group: "estoque" },
  { id: "estoque",       label: "Peças / Estoque",  icon: <Package size={18} />,         group: "estoque" },
  { id: "acessorios",    label: "Acessórios",       icon: <Tag size={18} />,             group: "estoque" },
  { id: "capacetes",     label: "Capacetes",        icon: <Shield size={18} />,          group: "estoque" },
  { id: "importacao-nf", label: "Importar NF-e",    icon: <FileText size={18} />,        group: "estoque" },
  { id: "alertas",       label: "Alertas",          icon: <AlertTriangle size={18} />,   group: "estoque" },
  { id: "pdv",           label: "PDV — Caixa",      icon: <ShoppingCart size={18} />,    group: "vendas" },
  { id: "vendas",        label: "Vendas",           icon: <Receipt size={18} />,         group: "vendas" },
  { id: "mecanicos",     label: "Mecânicos / OS",   icon: <Wrench size={18} />,          group: "servicos" },
  { id: "pecas",         label: "Peças",            icon: <PackageCheck size={18} />,    group: "servicos" },
  { id: "agenda",        label: "Agenda",           icon: <Calendar size={18} />,        group: "servicos" },
  { id: "caixa",         label: "Controle de Caixa",icon: <DollarSign size={18} />,      group: "vendas" },
  { id: "financeiro",    label: "Financeiro",       icon: <TrendingUp size={18} />,      group: "gestao" },
  { id: "fornecedores",  label: "Fornecedores",     icon: <Truck size={18} />,           group: "cadastros" },
  { id: "clientes",      label: "Clientes",         icon: <Users size={18} />,           group: "cadastros" },
  { id: "relatorios",    label: "Relatórios",       icon: <BarChart3 size={18} />,       group: "gestao" },
  { id: "configuracoes", label: "Configurações",    icon: <Settings size={18} />,        group: "gestao" },
];

const GROUP_LABELS: Record<string, string> = {
  geral: "Geral", estoque: "Estoque", vendas: "Vendas",
  servicos: "Serviços", cadastros: "Cadastros", gestao: "Gestão",
};

interface LayoutProps { current: Screen; onNavigate: (s: Screen) => void; children: React.ReactNode; }

export function Layout({ current, onNavigate, children }: LayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const { session, profile, membership, signOut } = useAuth();
  const today = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const [contagemAlertas, setContagemAlertas] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifItens, setNotifItens] = useState<AlertaItem[]>([]);
  const [carregandoNotif, setCarregandoNotif] = useState(false);

  useEffect(() => {
    if (!membership?.branchId) return;
    fetchContagemAlertas(membership.companyId, membership.branchId).then(setContagemAlertas).catch(() => {});
  }, [membership, current]); // refaz a contagem sempre que troca de tela — pega qualquer mudança recente

  async function toggleNotificacoes() {
    if (notifOpen) { setNotifOpen(false); return; }
    setNotifOpen(true);
    if (!membership?.branchId) return;
    setCarregandoNotif(true);
    try {
      setNotifItens(await fetchAlertas(membership.companyId, membership.branchId));
    } finally {
      setCarregandoNotif(false);
    }
  }

  const navItems = NAV_ITEMS.map(item => item.id === "alertas" ? { ...item, badge: contagemAlertas || undefined } : item);
  const currentLabel = navItems.find(n => n.id === current)?.label ?? "";

  const displayName = profile?.display_name || profile?.full_name || session?.user.email?.split("@")[0] || "Usuário";
  const displayEmail = session?.user.email ?? "";
  const initials = displayName.split(" ").slice(0, 2).map(w => w[0]?.toUpperCase()).join("") || "?";
  const roleLabel: Record<string, string> = {
    admin: "Administrador", manager: "Gerente", salesperson: "Vendedor(a)",
    stock_clerk: "Estoquista", cashier: "Caixa", mechanic: "Mecânico(a)", finance: "Financeiro",
  };
  const roleText = membership ? (roleLabel[membership.role] ?? membership.role) : "";

  // Agrupar itens
  const groups = [...new Set(navItems.map(n => n.group!))];

  return (
    <div className="flex h-screen overflow-hidden" style={{ fontFamily: "'IBM Plex Sans', sans-serif", background: "#F1F3F7" }}>
      {/* Sidebar */}
      <aside style={{ background: "#1A1F2E", minWidth: collapsed ? 64 : 240, width: collapsed ? 64 : 240, transition: "width 0.2s" }}
        className="flex flex-col h-full z-20 shrink-0">
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-4 border-b" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "#f53710" }}>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", color: "#fff", fontSize: 13, fontWeight: 700 }}>M</span>
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p style={{ color: "#fff", fontSize: 14, fontWeight: 600, lineHeight: 1.2 }}>Milton Motos</p>
              <p style={{ color: "#6B7280", fontSize: 11 }}>Gestão de Peças</p>
            </div>
          )}
          <button onClick={() => setCollapsed(c => !c)} className="ml-auto text-gray-400 hover:text-white transition-colors shrink-0">
            {collapsed ? <ChevronRight size={16} /> : <Menu size={16} />}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {groups.map(group => (
            <div key={group} className="mb-2">
              {!collapsed && (
                <p style={{ fontSize: 10, fontWeight: 700, color: "#4B5563", textTransform: "uppercase", letterSpacing: "0.08em", padding: "4px 8px 4px" }}>
                  {GROUP_LABELS[group]}
                </p>
              )}
              {navItems.filter(n => n.group === group).map(item => {
                const active = item.id === current;
                return (
                  <button key={item.id} onClick={() => onNavigate(item.id)}
                    className="w-full flex items-center gap-3 px-2 py-2 rounded-lg mb-0.5 text-left transition-all"
                    style={{ background: active ? "rgba(249,115,22,0.15)" : "transparent", color: active ? "#F97316" : "#9CA3AF" }}
                    onMouseEnter={e => { if (!active) { (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.05)"; (e.currentTarget as HTMLElement).style.color = "#E5E7EB"; } }}
                    onMouseLeave={e => { if (!active) { (e.currentTarget as HTMLElement).style.background = "transparent"; (e.currentTarget as HTMLElement).style.color = "#9CA3AF"; } }}>
                    <span className="shrink-0">{item.icon}</span>
                    {!collapsed && <span style={{ fontSize: 13, fontWeight: active ? 600 : 400, flex: 1 }}>{item.label}</span>}
                    {!collapsed && item.badge && (
                      <span className="rounded-full px-1.5 py-0.5 text-white shrink-0" style={{ background: "#EF4444", fontSize: 10 }}>{item.badge}</span>
                    )}
                    {active && !collapsed && <span className="w-1 h-4 rounded-full shrink-0" style={{ background: "#F97316" }} />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User */}
        <div className="border-t p-3" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white text-xs font-semibold" style={{ background: "#F97316" }}>{initials}</div>
            {!collapsed && (
              <>
                <div className="flex-1 min-w-0">
                  <p style={{ color: "#E5E7EB", fontSize: 12, fontWeight: 500 }} className="truncate">{displayName}</p>
                  <p style={{ color: "#6B7280", fontSize: 10 }} className="truncate">{roleText || displayEmail}</p>
                </div>
                <button onClick={() => signOut()} title="Sair" className="text-gray-500 hover:text-gray-300 transition-colors"><LogOut size={14} /></button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="bg-white border-b flex items-center gap-4 px-6 py-3 shrink-0" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex-1 min-w-0">
            <p style={{ fontSize: 11, color: "#6B7280", textTransform: "capitalize" }}>{today}</p>
            <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>{currentLabel}</p>
          </div>
          <GlobalSearch onNavigate={onNavigate} />
          <div className="relative shrink-0">
            <button onClick={toggleNotificacoes} className="relative p-2 rounded-lg hover:bg-gray-100 transition-colors">
              <Bell size={18} style={{ color: "#6B7280" }} />
              {contagemAlertas > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full" style={{ background: "#EF4444" }} />
              )}
            </button>
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                <div className="absolute right-0 top-full mt-2 z-50 bg-white rounded-xl overflow-hidden" style={{ width: 320, boxShadow: "0 8px 24px rgba(0,0,0,0.15)", border: "1px solid #F3F4F6" }}>
                  <div className="px-4 py-3" style={{ borderBottom: "1px solid #F3F4F6" }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>Notificações</p>
                    <p style={{ fontSize: 11, color: "#9CA3AF" }}>Alertas de estoque baixo/zerado</p>
                  </div>
                  <div style={{ maxHeight: 280, overflowY: "auto" }}>
                    {carregandoNotif ? (
                      <p style={{ padding: 16, fontSize: 12, color: "#9CA3AF", textAlign: "center" }}>Carregando...</p>
                    ) : notifItens.length === 0 ? (
                      <p style={{ padding: 16, fontSize: 12, color: "#9CA3AF", textAlign: "center" }}>Nenhum alerta no momento. 🎉</p>
                    ) : (
                      notifItens.slice(0, 8).map(a => (
                        <div key={a.productId} className="px-4 py-2.5 flex items-start gap-2" style={{ borderBottom: "1px solid #F9FAFB" }}>
                          <AlertTriangle size={13} style={{ color: a.nivel === "critico" ? "#EF4444" : "#F59E0B", marginTop: 2, flexShrink: 0 }} />
                          <div>
                            <p style={{ fontSize: 12, color: "#374151" }}>{a.nome}</p>
                            <p style={{ fontSize: 11, color: "#9CA3AF" }}>{a.nivel === "critico" ? "Sem estoque" : `Estoque baixo — ${a.atual}/${a.min}`}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  {notifItens.length > 0 && (
                    <button onClick={() => { setNotifOpen(false); onNavigate("alertas"); }}
                      className="w-full py-2.5 text-center" style={{ fontSize: 12, color: "#F97316", fontWeight: 600, borderTop: "1px solid #F3F4F6" }}>
                      Ver todos os alertas
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold" style={{ background: "#1A1F2E" }}>{initials}</div>
            <div>
              <p style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }}>{displayName}</p>
              <p style={{ fontSize: 11, color: "#6B7280" }}>{roleText || displayEmail}</p>
            </div>
            <button onClick={() => signOut()} title="Sair" className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
              <LogOut size={16} style={{ color: "#6B7280" }} />
            </button>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6" key={current}
          style={{ animation: "fadeSlideIn 0.18s ease-out" }}>
          {children}
        </main>
      </div>

      <style>{`
        @keyframes fadeSlideIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse-bg { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
        .skeleton-pulse { animation: pulse-bg 1.4s ease-in-out infinite; }
      `}</style>
    </div>
  );
}