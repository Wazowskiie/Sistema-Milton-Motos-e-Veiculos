import { supabase } from "./supabase";

export type StatusOS = "open" | "diagnosing" | "awaiting_approval" | "in_progress" | "awaiting_parts" | "completed" | "delivered" | "cancelled";

export const STATUS_LABEL: Record<StatusOS, string> = {
  open: "Aberta",
  diagnosing: "Diagnosticando",
  awaiting_approval: "Aguardando aprovação",
  in_progress: "Em andamento",
  awaiting_parts: "Aguardando peça",
  completed: "Concluída",
  delivered: "Entregue",
  cancelled: "Cancelada",
};

/** Espelha private.is_valid_work_order_transition() do banco, para o combo
 *  de status só oferecer opções que o banco realmente vai aceitar. */
export const TRANSICOES_VALIDAS: Record<StatusOS, StatusOS[]> = {
  open: ["diagnosing", "awaiting_approval", "in_progress", "cancelled"],
  diagnosing: ["awaiting_approval", "in_progress", "cancelled"],
  awaiting_approval: ["in_progress", "diagnosing", "cancelled"],
  in_progress: ["awaiting_parts", "completed", "cancelled"],
  awaiting_parts: ["in_progress", "completed", "cancelled"],
  completed: ["delivered"],
  delivered: [],
  cancelled: [],
};

export interface ServicoOS { id: string; nome: string; valor: number; }
export interface PecaOS { id: string; nome: string; sku: string | null; valor: number; }

export interface OrdemServico {
  id: string;
  code: string;
  cliente: string;
  clienteId: string | null;
  moto: string;
  placa: string | null;
  km: number | null;
  mecanico: string | null;
  mecanicoId: string | null;
  status: StatusOS;
  aprovadoCliente: boolean;
  abertaEm: string;
  previsao: string | null;
  relatoCliente: string | null;
  servicos: ServicoOS[];
  pecas: PecaOS[];
}

export interface Mecanico {
  id: string;
  nome: string;
  especialidade: string | null;
  disponivel: boolean;
  osAbertas: number;
  osConcluidas: number;
}

export interface ServicoCatalogo { id: string; nome: string; precoPadrao: number; }

export async function fetchServicosCatalogo(companyId: string): Promise<ServicoCatalogo[]> {
  const { data, error } = await supabase
    .from("services")
    .select("id, name, default_price")
    .eq("company_id", companyId).eq("status", "active").order("name");
  if (error) throw error;
  return (data ?? []).map((s: any) => ({ id: s.id, nome: s.name, precoPadrao: Number(s.default_price) }));
}

export async function fetchMecanicos(companyId: string): Promise<Mecanico[]> {
  const [{ data: mecs, error: mErr }, { data: ordens, error: oErr }] = await Promise.all([
    supabase.from("mechanics").select("id, name, specialty, is_available").eq("company_id", companyId).eq("status", "active").order("name"),
    supabase.from("work_orders").select("mechanic_id, status").eq("company_id", companyId),
  ]);
  if (mErr) throw mErr;
  if (oErr) throw oErr;

  return (mecs ?? []).map((m: any) => {
    const os = (ordens ?? []).filter((o: any) => o.mechanic_id === m.id);
    return {
      id: m.id,
      nome: m.name,
      especialidade: m.specialty,
      disponivel: m.is_available,
      osAbertas: os.filter((o: any) => !["completed", "delivered", "cancelled"].includes(o.status)).length,
      osConcluidas: os.filter((o: any) => ["completed", "delivered"].includes(o.status)).length,
    };
  });
}

export async function fetchOrdens(companyId: string, branchId: string): Promise<OrdemServico[]> {
  const { data, error } = await supabase
    .from("work_orders")
    .select(`
      id, code, status, customer_approved, opened_at, expected_at, odometer, customer_report,
      customers(id, name),
      vehicles(make_name, model_name, plate),
      mechanics(id, name),
      work_order_services(id, description_snapshot, total),
      work_order_parts(id, description_snapshot, total, status)
    `)
    .eq("company_id", companyId).eq("branch_id", branchId)
    .order("opened_at", { ascending: false });
  if (error) throw error;

  return (data ?? []).map((o: any) => ({
    id: o.id,
    code: o.code,
    cliente: o.customers?.name ?? "Cliente não identificado",
    clienteId: o.customers?.id ?? null,
    moto: [o.vehicles?.make_name, o.vehicles?.model_name].filter(Boolean).join(" ") || "—",
    placa: o.vehicles?.plate ?? null,
    km: o.odometer !== null ? Number(o.odometer) : null,
    mecanico: o.mechanics?.name ?? null,
    mecanicoId: o.mechanics?.id ?? null,
    status: o.status,
    aprovadoCliente: o.customer_approved,
    abertaEm: o.opened_at,
    previsao: o.expected_at,
    relatoCliente: o.customer_report,
    servicos: (o.work_order_services ?? []).map((s: any) => ({ id: s.id, nome: s.description_snapshot, valor: Number(s.total) })),
    pecas: (o.work_order_parts ?? [])
      .filter((p: any) => p.status !== "cancelled")
      .map((p: any) => ({ id: p.id, nome: p.description_snapshot, sku: null, valor: Number(p.total) })),
  }));
}

export interface NovaOrdem {
  companyId: string;
  branchId: string;
  warehouseId: string;
  clienteId: string;
  moto: string;
  placa: string;
  km: string;
  mecanicoId: string;
  previsao: string;
  relatoCliente: string;
  servicos: { nome: string; valor: number }[];
}

export async function criarOrdem(o: NovaOrdem): Promise<{ id: string; code: string }> {
  // Encontra (ou cria) o veículo pela placa; se não tiver placa, sempre cria um novo.
  let vehicleId: string | null = null;
  if (o.placa.trim()) {
    const { data: existente } = await supabase
      .from("vehicles").select("id")
      .eq("company_id", o.companyId).eq("customer_id", o.clienteId).eq("plate", o.placa.trim())
      .maybeSingle();
    if (existente) vehicleId = existente.id;
  }
  if (!vehicleId) {
    const partesMoto = o.moto.trim().split(" ");
    const { data: novoVeiculo, error: vErr } = await supabase
      .from("vehicles")
      .insert({
        company_id: o.companyId, customer_id: o.clienteId,
        make_name: partesMoto[0] ?? o.moto, model_name: partesMoto.slice(1).join(" ") || o.moto,
        plate: o.placa.trim() || null,
        current_odometer: o.km ? +o.km : null,
      })
      .select("id").single();
    if (vErr) throw vErr;
    vehicleId = novoVeiculo.id;
  }

  // Código simples e sequencial (não existe gerador automático para OS no banco).
  const { count } = await supabase.from("work_orders").select("id", { count: "exact", head: true }).eq("company_id", o.companyId);
  const code = `OS-${String((count ?? 0) + 1).padStart(4, "0")}`;

  const { data: novaOS, error: oErr } = await supabase
    .from("work_orders")
    .insert({
      company_id: o.companyId, branch_id: o.branchId, warehouse_id: o.warehouseId,
      code, customer_id: o.clienteId, vehicle_id: vehicleId, mechanic_id: o.mecanicoId || null,
      odometer: o.km ? +o.km : null, customer_report: o.relatoCliente || null,
      expected_at: o.previsao || null, status: "open",
    })
    .select("id, code").single();
  if (oErr) throw oErr;

  for (const s of o.servicos) {
    const { error: sErr } = await supabase.from("work_order_services").insert({
      work_order_id: novaOS.id, description_snapshot: s.nome, quantity: 1, unit_price: s.valor, total: s.valor,
    });
    if (sErr) throw sErr;
  }
  // Mantém services_total/parts_total corretos (a função no banco só roda via RPC de peças).
  await supabase.from("work_orders").update({
    services_total: o.servicos.reduce((sum, s) => sum + s.valor, 0),
    final_amount: o.servicos.reduce((sum, s) => sum + s.valor, 0),
  }).eq("id", novaOS.id);

  return novaOS;
}

export async function alterarStatusOS(id: string, novoStatus: StatusOS, motivo?: string) {
  const { error } = await supabase.rpc("change_work_order_status", {
    p_work_order_id: id, p_new_status: novoStatus, p_reason: motivo ?? null,
  });
  if (error) throw error;
}

export async function aprovarOS(id: string) {
  const { error } = await supabase.from("work_orders").update({ customer_approved: true, approved_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function adicionarPecaOS(workOrderId: string, productId: string, quantity: number) {
  const { error } = await supabase.rpc("add_work_order_part", {
    p_payload: { work_order_id: workOrderId, product_id: productId, quantity },
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}

export async function criarMecanico(companyId: string, branchId: string, nome: string, especialidade: string): Promise<void> {
  const { error } = await supabase.from("mechanics").insert({
    company_id: companyId, branch_id: branchId, name: nome, specialty: especialidade || null,
  });
  if (error) throw error;
}

export async function alternarDisponibilidadeMecanico(id: string, disponivel: boolean): Promise<void> {
  const { error } = await supabase.from("mechanics").update({ is_available: disponivel }).eq("id", id);
  if (error) throw error;
}

export async function excluirMecanico(id: string): Promise<void> {
  const { error } = await supabase.from("mechanics").delete().eq("id", id);
  if (error) {
    if (error.code === "23503") {
      throw new Error("Este mecânico já tem OS ou agendamento vinculado, então não pode ser excluído — desative em vez de excluir.");
    }
    throw error;
  }
}