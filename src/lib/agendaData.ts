import { supabase } from "./supabase";

export type StatusAgenda = "scheduled" | "confirmed" | "in_progress" | "done" | "no_show" | "cancelled";

export interface ItemAgenda {
  id: string;
  inicio: string; // ISO
  fim: string;
  cliente: string;
  moto: string;
  servico: string;
  mecanico: string;
  mecanicoId: string;
  status: StatusAgenda;
}

export async function fetchAgenda(companyId: string, branchId: string, inicio: Date, fim: Date): Promise<ItemAgenda[]> {
  const { data, error } = await supabase
    .from("appointments")
    .select(`
      id, starts_at, ends_at, status,
      customers(name), vehicles(make_name, model_name), mechanics(id, name), services(name), title
    `)
    .eq("company_id", companyId).eq("branch_id", branchId)
    .gte("starts_at", inicio.toISOString())
    .lt("starts_at", fim.toISOString())
    .order("starts_at");
  if (error) throw error;
  return (data ?? []).map((a: any) => ({
    id: a.id,
    inicio: a.starts_at,
    fim: a.ends_at,
    cliente: a.customers?.name ?? "—",
    moto: [a.vehicles?.make_name, a.vehicles?.model_name].filter(Boolean).join(" ") || "—",
    servico: a.services?.name ?? a.title ?? "—",
    mecanico: a.mechanics?.name ?? "—",
    mecanicoId: a.mechanics?.id ?? "",
    status: a.status,
  }));
}

export interface NovoAgendamento {
  companyId: string;
  branchId: string;
  clienteId: string;
  vehicleId: string | null;
  mecanicoId: string;
  servicoId: string;
  inicio: Date;
  duracaoMinutos: number;
}

export async function criarAgendamento(a: NovoAgendamento): Promise<void> {
  const fim = new Date(a.inicio.getTime() + a.duracaoMinutos * 60000);
  const { error } = await supabase.from("appointments").insert({
    company_id: a.companyId, branch_id: a.branchId,
    customer_id: a.clienteId, vehicle_id: a.vehicleId, mechanic_id: a.mecanicoId, service_id: a.servicoId,
    starts_at: a.inicio.toISOString(), ends_at: fim.toISOString(),
    status: "scheduled",
  });
  if (error) throw error;
}

export interface VeiculoCliente { id: string; label: string; }

export async function fetchVeiculosCliente(companyId: string, customerId: string): Promise<VeiculoCliente[]> {
  const { data, error } = await supabase
    .from("vehicles")
    .select("id, make_name, model_name, plate")
    .eq("company_id", companyId).eq("customer_id", customerId).is("deleted_at", null);
  if (error) throw error;
  return (data ?? []).map((v: any) => ({
    id: v.id,
    label: [v.make_name, v.model_name, v.plate ? `(${v.plate})` : null].filter(Boolean).join(" "),
  }));
}