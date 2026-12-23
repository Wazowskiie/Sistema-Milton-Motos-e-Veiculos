import React, { useEffect, useState } from "react";
import { Search, Plus, Minus, X, QrCode, ShoppingCart, User, Receipt, ScanBarcode, Lock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import {
  searchProdutos, fetchPaymentMethods, fetchCashRegisters, fetchOpenSession,
  openCashSession, fetchDefaultWarehouse, finalizeSale,
  type ProdutoBusca, type PaymentMethod, type CashRegister, type OpenSession,
} from "../../lib/salesData";
import { pareceCodigo } from "../../lib/codigoBarras";

interface CartItem { id: string; sku: string; nome: string; preco: number; qtd: number; estoque: number; }

export function PDV() {
  const { membership } = useAuth();

  const [registers, setRegisters] = useState<CashRegister[]>([]);
  const [selectedRegister, setSelectedRegister] = useState<string>("");
  const [session, setSession] = useState<OpenSession | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [openingAmount, setOpeningAmount] = useState("");
  const [opening, setOpening] = useState(false);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);

  const [search, setSearch] = useState("");
  const [resultados, setResultados] = useState<ProdutoBusca[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [pgMethod, setPgMethod] = useState<PaymentMethod | null>(null);
  const [desconto, setDesconto] = useState(0);
  const [parcelas, setParcelas] = useState(1);
  const [showQR, setShowQR] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [cliente, setCliente] = useState("");
  const [valorRecebido, setValorRecebido] = useState("");
  const [finalizando, setFinalizando] = useState(false);
  const [ultimaVenda, setUltimaVenda] = useState<{ code: string; total: number } | null>(null);

  useEffect(() => {
    if (!membership?.branchId) return;
    setCheckingSession(true);
    Promise.all([
      fetchCashRegisters(membership.branchId),
      fetchPaymentMethods(membership.companyId),
      fetchDefaultWarehouse(membership.branchId),
    ])
      .then(([regs, methods, wh]) => {
        setRegisters(regs);
        setPaymentMethods(methods);
        setWarehouseId(wh);
        if (regs.length > 0) setSelectedRegister(regs[0].id);
      })
      .catch((e) => toast.error("Erro ao carregar PDV", { description: e.message }))
      .finally(() => setCheckingSession(false));
  }, [membership]);

  useEffect(() => {
    if (!selectedRegister) return;
    fetchOpenSession(selectedRegister)
      .then(setSession)
      .catch((e) => toast.error("Erro ao verificar caixa", { description: e.message }));
  }, [selectedRegister]);

  useEffect(() => {
    if (!membership?.branchId || search.length <= 1) { setResultados([]); return; }
    const t = setTimeout(() => {
      searchProdutos(membership.companyId, membership.branchId!, search)
        .then(setResultados)
        .catch((e) => toast.error("Erro na busca", { description: e.message }));
    }, 250);
    return () => clearTimeout(t);
  }, [search, membership]);

  async function handleAbrirCaixa() {
    if (!selectedRegister) return;
    setOpening(true);
    try {
      await openCashSession(selectedRegister, +openingAmount || 0);
      const s = await fetchOpenSession(selectedRegister);
      setSession(s);
      toast.success("Caixa aberto com sucesso.");
    } catch (e: any) {
      toast.error("Não foi possível abrir o caixa", { description: e.message });
    } finally {
      setOpening(false);
    }
  }

  function addItem(p: ProdutoBusca) {
    if (p.estoque === 0) return;
    setCart((prev) => {
      const exist = prev.find((c) => c.id === p.id);
      if (exist) {
        if (exist.qtd >= p.estoque) {
          toast.warning("Quantidade máxima atingida", { description: `Apenas ${p.estoque} un. em estoque.` });
          return prev;
        }
        return prev.map((c) => (c.id === p.id ? { ...c, qtd: c.qtd + 1 } : c));
      }
      return [...prev, { id: p.id, sku: p.sku, nome: p.nome, preco: p.preco, estoque: p.estoque, qtd: 1 }];
    });
    setSearch("");
    toast.success(`${p.nome.split(" ").slice(0, 3).join(" ")} adicionado`, { duration: 1500 });
  }

  /** O leitor digita o código e manda Enter: a peça vai direto pro carrinho. */
  async function lerCodigo(texto: string) {
    const codigo = texto.trim();
    if (!membership?.branchId || !pareceCodigo(codigo)) return;
    setSearch(""); // libera o campo na hora para a próxima leitura
    try {
      const achados = await searchProdutos(membership.companyId, membership.branchId, codigo);
      const peca = achados.find((p) => p.codigoExato);
      if (!peca) toast.error("Código não cadastrado", { description: codigo });
      else if (peca.estoque <= 0) toast.error("Peça sem estoque", { description: peca.nome });
      else addItem(peca);
    } catch (e: any) {
      toast.error("Erro na busca", { description: e.message });
    }
  }

  function removeItem(id: string) {
    setCart((prev) => prev.filter((c) => c.id !== id));
    toast.info("Item removido do carrinho", { duration: 1500 });
  }

  function changeQtd(id: string, d: number) {
    setCart((prev) => prev.map((c) => (c.id === id ? { ...c, qtd: Math.max(1, c.qtd + d) } : c)));
  }

  const subtotal = cart.reduce((s, c) => s + c.preco * c.qtd, 0);
  const total = Math.max(0, subtotal - desconto);
  const recebido = +valorRecebido || 0;
  const troco = pgMethod?.code === "cash" && recebido > 0 ? Math.max(0, recebido - total) : 0;

  async function finalizarVenda() {
    if (cart.length === 0) { toast.error("Carrinho vazio."); return; }
    if (!pgMethod) { toast.error("Selecione uma forma de pagamento."); return; }
    if (pgMethod.code === "cash" && recebido < total) {
      toast.error("Valor recebido insuficiente.", { description: `Faltam R$ ${(total - recebido).toFixed(2)}` });
      return;
    }
    if (!session || !membership?.branchId || !warehouseId) {
      toast.error("Caixa não está aberto.");
      return;
    }

    setFinalizando(true);
    try {
      const result = await finalizeSale({
        companyId: membership.companyId,
        branchId: membership.branchId,
        warehouseId,
        cashSessionId: session.id,
        items: cart.map((c) => ({ product_id: c.id, quantity: c.qtd })),
        payments: [{
          payment_method_id: pgMethod.id,
          amount: pgMethod.code === "cash" ? recebido : total,
          change_amount: troco,
          installments: pgMethod.allowsInstallments ? parcelas : 1,
        }],
        discountAmount: desconto,
      });
      setUltimaVenda({ code: String((result as any)?.code ?? "—"), total });
      setShowModal(true);
    } catch (e: any) {
      toast.error("Não foi possível finalizar a venda", { description: e.message });
    } finally {
      setFinalizando(false);
    }
  }

  function novaVenda() {
    setCart([]); setPgMethod(null); setDesconto(0); setValorRecebido(""); setParcelas(1); setShowModal(false);
    toast.success("Nova venda iniciada.");
  }

  if (checkingSession) {
    return <div style={{ padding: 40, textAlign: "center", color: "#9CA3AF", fontSize: 13 }}>Carregando PDV...</div>;
  }

  if (!session) {
    return (
      <div className="flex items-center justify-center" style={{ height: "calc(100vh - 140px)" }}>
        <div className="bg-white rounded-2xl p-8 w-96 text-center" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4" style={{ background: "#FFF7ED" }}>
            <Lock size={26} style={{ color: "#F97316" }} />
          </div>
          <p style={{ fontSize: 16, fontWeight: 700, color: "#1A1F2E" }}>Caixa fechado</p>
          <p style={{ fontSize: 13, color: "#6B7280", margin: "6px 0 20px" }}>
            Abra o caixa para começar a vender.
          </p>

          {registers.length === 0 ? (
            <p style={{ fontSize: 13, color: "#EF4444" }}>Nenhum caixa cadastrado para esta filial.</p>
          ) : (
            <div className="text-left space-y-3">
              <label style={{ fontSize: 12, color: "#6B7280" }}>
                Caixa
                <select value={selectedRegister} onChange={(e) => setSelectedRegister(e.target.value)}
                  className="w-full mt-1" style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 10px", fontSize: 13 }}>
                  {registers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12, color: "#6B7280" }}>
                Valor de abertura (troco inicial)
                <input type="number" value={openingAmount} onChange={(e) => setOpeningAmount(e.target.value)}
                  placeholder="0,00" className="w-full mt-1" style={{ border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 10px", fontSize: 13 }} />
              </label>
              <button onClick={handleAbrirCaixa} disabled={opening}
                className="w-full py-2.5 rounded-xl font-semibold text-white" style={{ background: "#F97316", opacity: opening ? 0.6 : 1 }}>
                {opening ? "Abrindo..." : "Abrir caixa"}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-5" style={{ height: "calc(100vh - 140px)" }}>
      <div className="flex flex-col" style={{ flex: "0 0 60%", maxWidth: "60%" }}>
        <div className="bg-white rounded-xl flex-1 overflow-hidden flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="flex items-center gap-3 px-5 py-4" style={{ borderBottom: "1px solid #F3F4F6" }}>
            <ShoppingCart size={18} style={{ color: "#F97316" }} />
            <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E" }}>Carrinho</p>
            {cart.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-white text-xs" style={{ background: "#F97316" }}>{cart.length}</span>
            )}
            {cart.length > 0 && (
              <button onClick={() => { setCart([]); toast.info("Carrinho limpo."); }}
                className="ml-auto text-xs" style={{ color: "#EF4444" }}>
                Limpar tudo
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-3">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-32 text-center">
                <ShoppingCart size={32} style={{ color: "#E5E7EB", marginBottom: 8 }} />
                <p style={{ fontSize: 13, color: "#9CA3AF" }}>Carrinho vazio — busque produtos ao lado</p>
              </div>
            ) : (
              <div className="space-y-2">
                {cart.map(item => (
                  <div key={item.id} className="flex items-center gap-3 p-3 rounded-xl" style={{ border: "1px solid #F3F4F6" }}>
                    <div className="flex-1 min-w-0">
                      <p style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }} className="truncate">{item.nome}</p>
                      <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#9CA3AF" }}>{item.sku}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <p style={{ fontSize: 12, color: "#6B7280" }}>R$ {item.preco.toFixed(2)}</p>
                      <div className="flex items-center gap-1 rounded-lg" style={{ border: "1px solid #E5E7EB" }}>
                        <button onClick={() => changeQtd(item.id, -1)} className="w-7 h-7 flex items-center justify-center hover:bg-gray-100"><Minus size={12} /></button>
                        <span style={{ fontSize: 13, fontWeight: 600, width: 28, textAlign: "center", color: "#1A1F2E" }}>{item.qtd}</span>
                        <button onClick={() => changeQtd(item.id, 1)} className="w-7 h-7 flex items-center justify-center hover:bg-gray-100"><Plus size={12} /></button>
                      </div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: "#1A1F2E", width: 72, textAlign: "right" }}>
                        R$ {(item.preco * item.qtd).toFixed(2)}
                      </p>
                      <button onClick={() => removeItem(item.id)} className="p-1 rounded-lg hover:bg-red-50">
                        <X size={13} style={{ color: "#EF4444" }} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="px-5 pb-5 pt-3" style={{ borderTop: "1px solid #F3F4F6" }}>
            <div className="space-y-1.5 mb-4">
              <div className="flex justify-between">
                <span style={{ fontSize: 13, color: "#6B7280" }}>Subtotal</span>
                <span style={{ fontSize: 13, color: "#1A1F2E" }}>R$ {subtotal.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ fontSize: 13, color: "#6B7280" }}>Desconto</span>
                <div className="flex items-center gap-1">
                  <span style={{ fontSize: 12, color: "#6B7280" }}>R$</span>
                  <input type="number" value={desconto || ""} onChange={e => setDesconto(+e.target.value)} min={0} max={subtotal}
                    style={{ width: 72, textAlign: "right", border: "1px solid #E5E7EB", borderRadius: 6, padding: "2px 6px", fontSize: 13, color: "#374151", outline: "none" }} />
                </div>
              </div>
              <div className="flex justify-between pt-2" style={{ borderTop: "2px solid #F3F4F6" }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: "#1A1F2E" }}>TOTAL</span>
                <span style={{ fontSize: 20, fontWeight: 700, color: "#F97316" }}>R$ {total.toFixed(2)}</span>
              </div>
            </div>

            <p style={{ fontSize: 11, fontWeight: 600, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Forma de Pagamento</p>
            <div className="grid gap-2 mb-3" style={{ gridTemplateColumns: `repeat(${Math.max(paymentMethods.length, 1)}, 1fr)` }}>
              {paymentMethods.map(m => (
                <button key={m.id} onClick={() => { setPgMethod(m); setShowQR(m.code === "pix"); setValorRecebido(""); }}
                  className="flex flex-col items-center gap-1 py-2 rounded-xl transition-colors"
                  style={{ border: `2px solid ${pgMethod?.id === m.id ? "#F97316" : "#E5E7EB"}`, background: pgMethod?.id === m.id ? "rgba(249,115,22,0.08)" : "white", color: pgMethod?.id === m.id ? "#F97316" : "#374151" }}>
                  <span style={{ fontSize: 11, fontWeight: 500 }}>{m.name}</span>
                </button>
              ))}
            </div>

            {pgMethod?.code === "cash" && (
              <div className="rounded-xl p-3 mb-3 space-y-2" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
                <div className="flex items-center justify-between">
                  <span style={{ fontSize: 12, color: "#6B7280" }}>Valor recebido:</span>
                  <div className="flex items-center gap-1">
                    <span style={{ fontSize: 12, color: "#6B7280" }}>R$</span>
                    <input type="number" value={valorRecebido} onChange={e => setValorRecebido(e.target.value)}
                      placeholder={total.toFixed(2)} min={0} step={0.01} autoFocus
                      style={{ width: 90, textAlign: "right", border: "1px solid #E5E7EB", borderRadius: 6, padding: "4px 8px", fontSize: 14, fontWeight: 700, color: "#1A1F2E", outline: "none" }} />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1" style={{ borderTop: "1px solid #E5E7EB" }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>Troco:</span>
                  <span style={{ fontSize: 18, fontWeight: 700, color: troco > 0 ? "#22C55E" : recebido > 0 && recebido < total ? "#EF4444" : "#9CA3AF" }}>
                    {recebido > 0 && recebido < total ? `- R$ ${(total - recebido).toFixed(2)}` : `R$ ${troco.toFixed(2)}`}
                  </span>
                </div>
              </div>
            )}

            {pgMethod?.allowsInstallments && (
              <div className="flex items-center gap-2 mb-3">
                <span style={{ fontSize: 12, color: "#6B7280" }}>Parcelas:</span>
                <select value={parcelas} onChange={e => setParcelas(+e.target.value)}
                  style={{ border: "1px solid #E5E7EB", borderRadius: 6, padding: "4px 8px", fontSize: 12, color: "#374151", outline: "none" }}>
                  {[1,2,3,4,5,6,10,12].map(n => <option key={n} value={n}>{n}x de R$ {(total / n).toFixed(2)}</option>)}
                </select>
              </div>
            )}

            {showQR && (
              <div className="rounded-xl p-4 mb-3 flex items-center gap-4" style={{ background: "#F0FDF4", border: "1px solid #BBF7D0" }}>
                <div className="w-16 h-16 rounded-xl flex items-center justify-center" style={{ background: "#22C55E" }}>
                  <QrCode size={32} style={{ color: "white" }} />
                </div>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 600, color: "#065F46" }}>PIX</p>
                  <p style={{ fontSize: 20, fontWeight: 700, color: "#1A1F2E" }}>R$ {total.toFixed(2)}</p>
                  <p style={{ fontSize: 11, color: "#6B7280" }}>Confirmação manual — sem gateway integrado ainda.</p>
                </div>
              </div>
            )}

            <button onClick={finalizarVenda} disabled={finalizando}
              className="w-full py-3 rounded-xl font-semibold transition-all"
              style={{ background: "#F97316", color: "white", opacity: cart.length === 0 || finalizando ? 0.5 : 1 }}>
              {finalizando ? "Finalizando..." : `Finalizar Venda → R$ ${total.toFixed(2)}`}
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col" style={{ flex: "0 0 40%", maxWidth: "40%" }}>
        <div className="bg-white rounded-xl flex-1 flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
          <div className="px-4 py-4" style={{ borderBottom: "1px solid #F3F4F6" }}>
            <p style={{ fontSize: 15, fontWeight: 600, color: "#1A1F2E", marginBottom: 10 }}>Adicionar Produto</p>
            <div className="flex items-center gap-2 rounded-xl px-3 py-2.5" style={{ background: "#F9FAFB", border: "1px solid #E5E7EB" }}>
              <Search size={15} style={{ color: "#9CA3AF" }} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Nome, SKU ou código de barras..." autoFocus
                onKeyDown={e => { if (e.key === "Enter") lerCodigo(e.currentTarget.value); }}
                style={{ background: "none", border: "none", outline: "none", fontSize: 13, color: "#374151", flex: 1 }} />
              <ScanBarcode size={15} style={{ color: "#9CA3AF" }} />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {search.length > 1 ? (
              resultados.length > 0 ? (
                <div className="space-y-2">
                  {resultados.map(p => (
                    <button key={p.id} onClick={() => addItem(p)} disabled={p.estoque === 0}
                      className="w-full flex items-center gap-3 p-3 rounded-xl text-left transition-colors"
                      style={{ border: "1px solid #F3F4F6", opacity: p.estoque === 0 ? 0.5 : 1 }}
                      onMouseEnter={e => { if (p.estoque > 0) (e.currentTarget as HTMLElement).style.borderColor = "#F97316"; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = "#F3F4F6"; }}>
                      <div className="flex-1 min-w-0">
                        <p style={{ fontSize: 13, fontWeight: 500, color: "#1A1F2E" }} className="truncate">{p.nome}</p>
                        <p style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, color: "#9CA3AF" }}>{p.sku}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p style={{ fontSize: 14, fontWeight: 700, color: "#F97316" }}>R$ {p.preco.toFixed(2)}</p>
                        <p style={{ fontSize: 11, color: p.estoque === 0 ? "#EF4444" : "#22C55E" }}>
                          {p.estoque === 0 ? "Sem estoque" : `${p.estoque} em estoque`}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 13, color: "#9CA3AF", textAlign: "center", marginTop: 32 }}>Nenhum produto encontrado</p>
              )
            ) : (
              <p style={{ fontSize: 13, color: "#9CA3AF", textAlign: "center", marginTop: 32 }}>Digite ao menos 2 letras para buscar</p>
            )}
          </div>

          <div className="px-4 pb-4 pt-2" style={{ borderTop: "1px solid #F3F4F6" }}>
            <p style={{ fontSize: 11, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>Cliente (opcional)</p>
            <div className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ border: "1px solid #E5E7EB" }}>
              <User size={14} style={{ color: "#9CA3AF" }} />
              <input value={cliente} onChange={e => setCliente(e.target.value)} placeholder="Nome ou CPF... (busca ainda não ligada)"
                style={{ background: "none", border: "none", outline: "none", fontSize: 13, color: "#374151", flex: 1 }} />
            </div>
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.4)" }}>
          <div className="bg-white rounded-2xl p-6 w-96" style={{ boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
            <div className="text-center mb-6">
              <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3" style={{ background: "#D1FAE5" }}>
                <Receipt size={28} style={{ color: "#22C55E" }} />
              </div>
              <p style={{ fontSize: 18, fontWeight: 700, color: "#1A1F2E" }}>Venda Finalizada!</p>
              <p style={{ fontSize: 13, color: "#6B7280", marginTop: 4 }}>Nº {ultimaVenda?.code} · {new Date().toLocaleString("pt-BR")}</p>
            </div>
            <div className="rounded-xl p-4 mb-4" style={{ background: "#F9FAFB" }}>
              {cart.map(i => (
                <div key={i.id} className="flex justify-between py-1">
                  <span style={{ fontSize: 12, color: "#374151" }} className="truncate pr-2">{i.nome} x{i.qtd}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#1A1F2E" }}>R$ {(i.preco * i.qtd).toFixed(2)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 mt-1" style={{ borderTop: "1px solid #E5E7EB" }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: "#1A1F2E" }}>Total</span>
                <span style={{ fontSize: 16, fontWeight: 700, color: "#F97316" }}>R$ {total.toFixed(2)}</span>
              </div>
              {pgMethod?.code === "cash" && troco > 0 && (
                <div className="flex justify-between pt-1 mt-1" style={{ borderTop: "1px solid #E5E7EB" }}>
                  <span style={{ fontSize: 13, color: "#6B7280" }}>Troco</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: "#22C55E" }}>R$ {troco.toFixed(2)}</span>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <button className="flex-1 py-2 rounded-xl text-sm" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
                Imprimir comprovante
              </button>
              <button onClick={novaVenda} className="flex-1 py-2 rounded-xl text-white text-sm font-medium" style={{ background: "#F97316" }}>
                Nova venda
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}