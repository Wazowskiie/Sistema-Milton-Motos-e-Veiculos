import React, { useState } from "react";
import { useAuth } from "../../lib/AuthContext";

export function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setLocalError(null);
    const { error } = await signIn(email, password);
    if (error) setLocalError(error);
    setSubmitting(false);
  }

  return (
    <div style={{
      minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "'IBM Plex Sans', sans-serif", background: "#f5f5f5",
    }}>
      <form onSubmit={handleSubmit} style={{
        width: 340, background: "#fff", padding: 32, borderRadius: 12,
        boxShadow: "0 1px 3px rgba(0,0,0,0.1)", display: "flex", flexDirection: "column", gap: 16,
      }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Sistema de Gestão de Loja</h1>
          <p style={{ fontSize: 13, color: "#666", margin: "4px 0 0" }}>Entre com seu e-mail e senha</p>
        </div>

        <label style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
          E-mail
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
            style={{ padding: "8px 10px", border: "1px solid #ddd", borderRadius: 6, fontSize: 14 }}
          />
        </label>

        <label style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
          Senha
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            style={{ padding: "8px 10px", border: "1px solid #ddd", borderRadius: 6, fontSize: 14 }}
          />
        </label>

        {localError && (
          <p style={{ color: "#c0392b", fontSize: 13, margin: 0 }}>{localError}</p>
        )}

        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: "10px 0", borderRadius: 6, border: "none", background: "#111",
            color: "#fff", fontSize: 14, fontWeight: 600, cursor: submitting ? "default" : "pointer",
            opacity: submitting ? 0.6 : 1,
          }}
        >
          {submitting ? "Entrando..." : "Entrar"}
        </button>
      </form>
    </div>
  );
}
