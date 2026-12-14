import React, { useState } from "react";
import { Toaster } from "sonner";
import { useAuth } from "../lib/AuthContext";
import { Login } from "./components/Login";
import { Layout, type Screen } from "./components/Layout";
import { Dashboard } from "./components/Dashboard";
import { Estoque } from "./components/Estoque";
import { CadastroPeca } from "./components/CadastroPeca";
import { ImportacaoNF } from "./components/ImportacaoNF";
import { Capacetes } from "./components/Capacetes";
import { Acessorios } from "./components/Acessorios";
import { PDV } from "./components/PDV";
import { Vendas } from "./components/Vendas";
import { AlertasEstoque } from "./components/AlertasEstoque";
import { Mecanicos } from "./components/Mecanicos";
import { Pecas } from "./components/Pecas";
import { Agenda } from "./components/Agenda";
import { Caixa } from "./components/Caixa";
import { Financeiro } from "./components/Financeiro";
import { Fornecedores } from "./components/Fornecedores";
import { Clientes } from "./components/Clientes";
import { Relatorios } from "./components/Relatorios";
import { Configuracoes } from "./components/Configuracoes";

export default function App() {
  // A tela aberta fica guardada: ao recarregar a página, volta para ela
  const [screen, setScreenState] = useState<Screen>(() => {
    try { return (localStorage.getItem("tela-aberta") as Screen) || "dashboard"; } catch { return "dashboard"; }
  });
  const setScreen = (s: Screen) => { setScreenState(s); try { localStorage.setItem("tela-aberta", s); } catch { /* sem storage */ } };
  const { session, loading, error, membership, signOut } = useAuth();

  if (loading) {
    return <div style={{ padding: 40, fontFamily: "sans-serif" }}>Carregando...</div>;
  }

  if (!session) {
    return (
      <>
        <Toaster position="top-right" />
        <Login />
      </>
    );
  }

  if (!membership) {
    // Autenticado, mas sem empresa/papel vinculado (ver semvinculo@loja.test).
    return (
      <div style={{ padding: 40, fontFamily: "sans-serif", maxWidth: 480 }}>
        <h2>Sem acesso liberado</h2>
        <p>{error ?? "Este usuário ainda não tem empresa/papel vinculado."}</p>
        <button onClick={() => signOut()}>Sair</button>
      </div>
    );
  }

  function renderScreen() {
    switch (screen) {
      case "dashboard":     return <Dashboard />;
      case "estoque":       return <Estoque onNavigate={setScreen} />;
      case "cadastro-peca": return <CadastroPeca />;
      case "importacao-nf": return <ImportacaoNF />;
      case "capacetes":     return <Capacetes />;
      case "acessorios":    return <Acessorios />;
      case "pdv":           return <PDV />;
      case "vendas":        return <Vendas />;
      case "alertas":       return <AlertasEstoque />;
      case "mecanicos":     return <Mecanicos />;
      case "pecas":         return <Pecas onNavigate={setScreen} />;
      case "agenda":        return <Agenda />;
      case "caixa":         return <Caixa />;
      case "financeiro":    return <Financeiro />;
      case "fornecedores":  return <Fornecedores />;
      case "clientes":      return <Clientes />;
      case "relatorios":    return <Relatorios />;
      case "configuracoes": return <Configuracoes />;
      default:              return <Dashboard />;
    }
  }

  return (
    <>
      <Toaster
        position="top-right"
        toastOptions={{ style: { fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13 } }}
      />
      <Layout current={screen} onNavigate={setScreen}>
        {renderScreen()}
      </Layout>
    </>
  );
}