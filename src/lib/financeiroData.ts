import { supabase } from "./supabase";

export type StatusConta = "aberta" | "paga" | "vencida";

export interface Conta {
  id: string; // installment id
  titleId: string;
  descricao: string;
  valor: number;
  vencimento: string; // ISO date
  status: StatusConta;
  categoria: string;
}

function statusConta(installmentStatus: string, dueDate: string): StatusConta {
  if (installmentStatus === "settled") return "paga";
  if (dueDate < new Date().toISOString().slice(0, 10)) return "vencida";
  return "aberta";
}

export async function fetchContas(companyId: string, branchId: string, direction: "payable" | "receivable"): Promise<Conta[]> {
  const { data, error } = await supabase
    .from("financial_installments")
    .select(`
      id, due_date, open_amount, amount, status,
      financial_titles!inner(id, description, direction, company_id, branch_id, customers(name), suppliers(legal_name))
    `)
    .eq("financial_titles.company_id", companyId)
    .eq("financial_titles.branch_id", branchId)
    .eq("financial_titles.direction", direction)
    .neq("financial_titles.status", "cancelled")
    .order("due_date");
  if (error) throw error;

  return (data ?? []).map((i: any) => {
    const titulo = i.financial_titles;
    const quem = titulo.customers?.name ?? titulo.suppliers?.legal_name;
    return {
      id: i.id,
      titleId: titulo.id,
      descricao: [titulo.description, quem].filter(Boolean).join(" — "),
      valor: Number(i.status === "settled" ? i.amount : i.open_amount),
      vencimento: i.due_date,
      status: statusConta(i.status, i.due_date),
      categoria: direction === "payable" ? "Fornecedor/Despesa" : "Receita",
    };
  });
}

export async function pagarConta(installmentId: string, valorEmAberto: number): Promise<void> {
  const { error } = await supabase.rpc("settle_installment", {
    p_payload: { installment_id: installmentId, amount: valorEmAberto },
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}

export interface NovaConta {
  companyId: string;
  branchId: string;
  direction: "payable" | "receivable";
  descricao: string;
  valor: number;
  vencimento: string; // yyyy-mm-dd
}

export async function criarConta(c: NovaConta): Promise<void> {
  const { count } = await supabase.from("financial_titles").select("id", { count: "exact", head: true }).eq("company_id", c.companyId);
  const code = `${c.direction === "payable" ? "CP" : "CR"}-${String((count ?? 0) + 1).padStart(4, "0")}`;

  const { data: titulo, error: tErr } = await supabase
    .from("financial_titles")
    .insert({
      company_id: c.companyId, branch_id: c.branchId, direction: c.direction, code,
      origin_kind: "manual", gross_amount: c.valor, net_amount: c.valor,
      description: c.descricao, status: "open",
    })
    .select("id").single();
  if (tErr) throw tErr;

  const { error: iErr } = await supabase.from("financial_installments").insert({
    company_id: c.companyId, title_id: titulo.id, installment_number: 1,
    due_date: c.vencimento || new Date().toISOString().slice(0, 10), amount: c.valor,
  });
  if (iErr) throw iErr;
}

export interface FluxoMes { mes: string; previsto: number; direction: "payable" | "receivable"; }

/** Projeção de fluxo (baseada no que está em aberto), agrupada por mês —
 *  não é histórico de fluxo já realizado, é o que ainda vai vencer. */
export async function fetchFluxoProjetado(companyId: string, branchId: string): Promise<{ mes: string; entradas: number; saidas: number }[]> {
  const { data, error } = await supabase
    .from("v_cash_flow")
    .select("reference_date, direction, expected_amount")
    .eq("company_id", companyId).eq("branch_id", branchId);
  if (error) throw error;

  const porMes = new Map<string, { entradas: number; saidas: number }>();
  for (const row of data ?? []) {
    const mesKey = String(row.reference_date).slice(0, 7); // yyyy-mm
    const cur = porMes.get(mesKey) ?? { entradas: 0, saidas: 0 };
    if (row.direction === "receivable") cur.entradas += Number(row.expected_amount);
    else cur.saidas += Number(row.expected_amount);
    porMes.set(mesKey, cur);
  }
  return [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, v]) => ({ mes, ...v }));
}