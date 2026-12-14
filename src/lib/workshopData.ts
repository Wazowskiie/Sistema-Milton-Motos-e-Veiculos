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

export interface ServicoOS { id: string; nome: string; qtd: number; unitario: number; valor: number; }
export interface PecaOS { id: string; nome: string; sku: string | null; produtoId: string; qtd: number; unitario: number; valor: number; status: string; }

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
  /** Valor que a loja paga ao mecânico (não entra no total do cliente) */
  valorMecanico: number;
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
      id, code, status, customer_approved, opened_at, expected_at, odometer, customer_report, mechanic_amount,
      customers(id, name),
      vehicles(make_name, model_name, plate),
      mechanics(id, name),
      work_order_services(id, description_snapshot, quantity, unit_price, total, status, created_at),
      work_order_parts(id, product_id, description_snapshot, quantity, unit_price, total, status, created_at)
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
    servicos: (o.work_order_services ?? [])
      .filter((s: any) => s.status !== "cancelled")
      .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)))
      .map((s: any) => ({ id: s.id, nome: s.description_snapshot, qtd: Number(s.quantity), unitario: Number(s.unit_price), valor: Number(s.total) })),
    pecas: (o.work_order_parts ?? [])
      .filter((p: any) => p.status !== "cancelled")
      .sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)))
      .map((p: any) => ({ id: p.id, nome: p.description_snapshot, sku: null, produtoId: p.product_id, qtd: Number(p.quantity), unitario: Number(p.unit_price), valor: Number(p.total), status: p.status })),
    valorMecanico: Number(o.mechanic_amount ?? 0),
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

/** Linha de peça ou serviço sendo editada na tela (id vazio = ainda não salva) */
export interface ItemOS {
  key: string;
  tipo: "peca" | "servico";
  id: string | null;
  produtoId: string | null;
  nome: string;
  qtd: string;
  valor: string; // valor unitário digitado pelo operador ("" = ainda não informado)
}

const num = (t: string) => Number(String(t).replace(/\./g, "").replace(",", "."));

/**
 * Salva as peças e serviços da OS comparando com o que já está no banco.
 * Peças sempre são do estoque: entram reservadas (saem do disponível) e são baixadas ao concluir a OS.
 */
export async function salvarItensOS(workOrderId: string, itens: ItemOS[], original: { servicos: ServicoOS[]; pecas: PecaOS[] }) {
  const keepS = new Set(itens.filter(i => i.tipo === "servico" && i.id).map(i => i.id));
  const keepP = new Set(itens.filter(i => i.tipo === "peca" && i.id).map(i => i.id));
  for (const s of original.servicos) if (!keepS.has(s.id)) {
    const { error } = await supabase.rpc("remove_work_order_service", { p_service_id: s.id }); if (error) throw error;
  }
  for (const p of original.pecas) if (!keepP.has(p.id)) {
    const { error } = await supabase.rpc("remove_work_order_part", { p_part_id: p.id }); if (error) throw error;
  }
  for (const i of itens) {
    const q = num(i.qtd), v = num(i.valor);
    if (i.tipo === "servico") {
      const o = original.servicos.find(s => s.id === i.id);
      if (o && o.nome === i.nome.trim() && o.qtd === q && o.unitario === v) continue;
      const { error } = await supabase.rpc("save_work_order_service", {
        p_work_order_id: workOrderId, p_service_id: i.id, p_description: i.nome.trim(), p_quantity: q, p_unit_price: v,
      });
      if (error) throw error;
    } else if (!i.id) {
      const { error } = await supabase.rpc("add_work_order_part", {
        p_payload: { work_order_id: workOrderId, product_id: i.produtoId, quantity: q, unit_price: v },
        p_idempotency_key: crypto.randomUUID(),
      });
      if (error) throw error;
    } else {
      const o = original.pecas.find(p => p.id === i.id);
      if (o && o.qtd === q && o.unitario === v) continue;
      const { error } = await supabase.rpc("update_work_order_part", { p_part_id: i.id, p_quantity: q, p_unit_price: v });
      if (error) throw error;
    }
  }
}

/** Lança uma peça na OS pelo preço do catálogo (tela de Peças) */
export async function adicionarPecaOS(workOrderId: string, productId: string, quantity: number) {
  const { error } = await supabase.rpc("add_work_order_part", {
    p_payload: { work_order_id: workOrderId, product_id: productId, quantity },
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}

export async function salvarValorMecanico(workOrderId: string, valor: number) {
  const { error } = await supabase.rpc("set_work_order_mechanic_amount", { p_work_order_id: workOrderId, p_amount: valor });
  if (error) throw error;
}

/** Peças do estoque para escolher na OS (com o disponível, já descontando o que está reservado) */
export interface PecaDisponivel { id: string; sku: string | null; nome: string; disponivel: number; }
export async function fetchPecasParaOS(companyId: string): Promise<PecaDisponivel[]> {
  const [{ data: prods, error: pErr }, { data: stock, error: sErr }] = await Promise.all([
    supabase.from("products").select("id, sku, name").eq("company_id", companyId).eq("is_active", true).is("deleted_at", null).order("name"),
    supabase.from("v_stock_availability").select("product_id, available").eq("company_id", companyId),
  ]);
  if (pErr) throw pErr;
  if (sErr) throw sErr;
  const disp = new Map<string, number>();
  for (const r of stock ?? []) disp.set(r.product_id, (disp.get(r.product_id) ?? 0) + Number(r.available ?? 0));
  return (prods ?? []).map((p: any) => ({ id: p.id, sku: p.sku, nome: p.name, disponivel: disp.get(p.id) ?? 0 }));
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
/** Moto/carro do AutoGestão (no estoque ou vendido) (enviado pelo AutoGestão a cada 10 minutos) */
export interface VeiculoEstoque {
  id: string; tipo: string; marca: string; modelo: string; versao: string | null; ano: number | null;
  cor: string | null; placa: string | null; km: number | null; situacao: string | null;
  /** Moto vendida: comprador */
  cliente?: string | null;
  cliente_telefone?: string | null;
  cliente_documento?: string | null;
}

export async function fetchEstoqueAutogestao(companyId: string): Promise<VeiculoEstoque[]> {
  const { data, error } = await supabase
    .from("autogestao_estoque")
    .select("*")
    .eq("company_id", companyId)
    .order("marca").order("modelo");
  if (error) throw error;
  return (data ?? []) as VeiculoEstoque[];
}

/** "Honda NXR160 BROS 2024 Vermelha" */
export function nomeVeiculoEstoque(v: VeiculoEstoque) {
  return [v.marca, v.modelo, v.versao, v.ano, v.cor].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}
