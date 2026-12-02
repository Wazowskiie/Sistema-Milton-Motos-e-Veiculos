import { supabase } from "./supabase";

export interface CashMovement {
  id: string;
  type: string; // sale, supply, withdrawal, expense, refund...
  direction: "in" | "out";
  amount: number;
  description: string | null;
  paymentMethodName: string | null;
  occurredAt: string;
  createdByName: string;
}

export async function fetchCashMovements(sessionId: string): Promise<CashMovement[]> {
  const { data, error } = await supabase
    .from("cash_movements")
    .select("id, movement_type, direction, amount, description, occurred_at, created_by_name, payment_methods(name)")
    .eq("cash_session_id", sessionId)
    .order("occurred_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((m: any) => ({
    id: m.id,
    type: m.movement_type,
    direction: m.direction,
    amount: Number(m.amount),
    description: m.description,
    paymentMethodName: m.payment_methods?.name ?? null,
    occurredAt: m.occurred_at,
    createdByName: m.created_by_name,
  }));
}

export async function registerWithdrawal(sessionId: string, amount: number, description: string) {
  const { error } = await supabase.rpc("register_cash_withdrawal", {
    p_session_id: sessionId, p_amount: amount, p_description: description,
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}

export async function registerSupply(sessionId: string, amount: number, description: string) {
  const { error } = await supabase.rpc("register_cash_supply", {
    p_session_id: sessionId, p_amount: amount, p_description: description,
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}

export async function registerExpense(sessionId: string, amount: number, description: string) {
  const { error } = await supabase.rpc("register_cash_expense", {
    p_session_id: sessionId, p_amount: amount, p_description: description,
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
}

export interface CloseResult {
  expectedAmount: number;
  countedAmount: number;
  differenceAmount: number;
}

/**
 * Fecha o caixa. `cashPaymentMethodId` é o método de pagamento "Dinheiro"
 * (o único que afeta a gaveta física — cartão/PIX não contam aqui).
 * `countedCash` é a contagem física feita pelo operador na hora de fechar.
 */
export async function closeCashSession(
  sessionId: string,
  cashPaymentMethodId: string,
  countedCash: number,
  differenceReason?: string
): Promise<CloseResult> {
  const { data, error } = await supabase.rpc("close_cash_session", {
    p_session_id: sessionId,
    p_counts: [{ payment_method_id: cashPaymentMethodId, counted_amount: countedCash }],
    p_difference_reason: differenceReason ?? null,
    p_idempotency_key: crypto.randomUUID(),
  });
  if (error) throw error;
  const r = data as any;
  return {
    expectedAmount: Number(r.expected_amount),
    countedAmount: Number(r.counted_amount),
    differenceAmount: Number(r.difference_amount),
  };
}