import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

interface Profile {
  id: string;
  full_name: string | null;
  display_name: string | null;
}

interface Membership {
  companyId: string;
  branchId: string | null;
  role: string; // admin | manager | salesperson | stock_clerk | cashier | mechanic | finance
}

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  membership: Membership | null;
  loading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [loading, setLoading] = useState(true);
  const usuarioCarregado = useRef<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadUserData(userId: string) {
    setError(null);

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, display_name")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      setError(profileError.message);
      return;
    }
    setProfile(profileData ?? null);

    // user_roles: vínculo do usuário com empresa/filial/papel (RBAC do seu primo).
    // role_id aponta para public.roles, então trazemos o code (ex.: "admin",
    // "cashier") junto via join.
    const { data: roleData, error: roleError } = await supabase
      .from("user_roles")
      .select("company_id, branch_id, status, roles(code, name)")
      .eq("user_id", userId)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();

    if (roleError) {
      setError(roleError.message);
      return;
    }

    if (!roleData) {
      // Usuário autenticado mas sem empresa/papel vinculado (comportamento
      // intencional do banco — ver "semvinculo@loja.test" no seed).
      setMembership(null);
      setError(
        "Este usuário não tem empresa ou papel vinculado. Peça a um administrador para conceder acesso."
      );
      return;
    }

    const roleInfo = Array.isArray(roleData.roles) ? roleData.roles[0] : roleData.roles;

    // A filial "de trabalho" do usuário vem de user_branches (is_default),
    // não de user_roles.branch_id — esse último costuma ficar nulo para
    // papéis que enxergam a empresa toda (ex.: admin).
    const { data: branchData } = await supabase
      .from("user_branches")
      .select("branch_id")
      .eq("user_id", userId)
      .eq("is_default", true)
      .maybeSingle();

    setMembership({
      companyId: roleData.company_id,
      branchId: branchData?.branch_id ?? roleData.branch_id ?? null,
      role: roleInfo?.code ?? "desconhecido",
    });
    usuarioCarregado.current = userId;
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) {
        loadUserData(data.session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        // Ao voltar para a aba o login é renovado (mesmo usuário): não recarrega a tela, senão a OS aberta se perde
        if (usuarioCarregado.current === newSession.user.id) return;
        setLoading(true);
        loadUserData(newSession.user.id).finally(() => setLoading(false));
      } else {
        usuarioCarregado.current = null;
        setProfile(null);
        setMembership(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      setError(signInError.message);
      return { error: signInError.message };
    }
    return { error: null };
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  return (
    <AuthContext.Provider value={{ session, profile, membership, loading, error, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de <AuthProvider>");
  return ctx;
}