import React, { useState, useCallback, useEffect } from "react";
import { Upload, X, Plus, Printer, Save, XCircle, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../../lib/AuthContext";
import { abrirJanelaEtiquetas, preencherEtiquetas } from "../../lib/etiquetas";
import {
  fetchCategorias, fetchMarcas, fetchUnidades, gerarProximoSku, criarPeca,
  fetchVersoesVeiculo, fetchFornecedoresSimples,
  type Categoria, type Marca, type Unidade, type VersaoVeiculo, type FornecedorSimples,
} from "../../lib/cadastroPecaData";
import { fetchDefaultWarehouse } from "../../lib/salesData";

interface FormData {
  nome: string;
  categoryId: string;
  brandId: string;
  unitId: string;
  qtdInicial: string;
  estoqueMin: string;
  entrada: string;
}

interface Errors {
  nome?: string;
  qtdInicial?: string;
  estoqueMin?: string;
  entrada?: string;
}

function validate(data: FormData): Errors {
  const errs: Errors = {};
  if (!data.nome.trim()) errs.nome = "Nome do produto é obrigatório";
  if (!data.entrada || +data.entrada <= 0) errs.entrada = "Informe o valor de entrada";
  if (!data.qtdInicial || +data.qtdInicial < 0) errs.qtdInicial = "Quantidade inválida";
  if (!data.estoqueMin || +data.estoqueMin < 0) errs.estoqueMin = "Estoque mínimo inválido";
  return errs;
}

export function CadastroPeca() {
  const { membership } = useAuth();
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [versoes, setVersoes] = useState<VersaoVeiculo[]>([]);
  const [fornecedores, setFornecedores] = useState<FornecedorSimples[]>([]);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [carregandoOpcoes, setCarregandoOpcoes] = useState(true);
  const [salvando, setSalvando] = useState(false);

  const [form, setForm] = useState<FormData>({ nome: "", categoryId: "", brandId: "", unitId: "", qtdInicial: "", estoqueMin: "", entrada: "28" });
  const [modelos, setModelos] = useState<string[]>([]); // ids de vehicle_versions
  const [fornecedorId, setFornecedorId] = useState("");
  const [notaFiscal, setNotaFiscal] = useState("");
  const [codigoBarras, setCodigoBarras] = useState("");
  const [dataEntrada, setDataEntrada] = useState("");
  const [margem, setMargem] = useState(80);
  const [vendaStr, setVendaStr] = useState("50.40");
  const [drag, setDrag] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [skuGen, setSkuGen] = useState("");

  useEffect(() => {
    if (!membership) return;
    setCarregandoOpcoes(true);
    Promise.all([
      fetchCategorias(membership.companyId),
      fetchMarcas(membership.companyId),
      fetchUnidades(membership.companyId),
      fetchVersoesVeiculo(),
      fetchFornecedoresSimples(membership.companyId),
      membership.branchId ? fetchDefaultWarehouse(membership.branchId) : Promise.resolve(null),
    ])
      .then(([cats, brs, uns, vers, forns, wh]) => {
        setCategorias(cats);
        setMarcas(brs);
        setUnidades(uns);
        setVersoes(vers);
        setFornecedores(forns);
        setWarehouseId(wh);
        setForm(f => ({
          ...f,
          categoryId: cats[0]?.id ?? "",
          brandId: brs[0]?.id ?? "",
          unitId: uns.find(u => u.code === "UN")?.id ?? uns[0]?.id ?? "",
        }));
      })
      .catch((e) => toast.error("Erro ao carregar opções de cadastro", { description: e.message }))
      .finally(() => setCarregandoOpcoes(false));
  }, [membership]);

  // Gera um SKU sugerido assim que o nome tem conteúdo suficiente.
  useEffect(() => {
    if (!membership || form.nome.trim().length < 2) { setSkuGen(""); return; }
    const t = setTimeout(() => {
      gerarProximoSku(membership.companyId, form.nome).then(setSkuGen).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [form.nome, membership]);

  const entrada = +form.entrada || 0;
  const venda = +vendaStr || 0;
  const lucro = venda - entrada;

  function onEntradaChange(v: string) {
    setField("entrada", v);
    const e = +v || 0;
    setVendaStr((e * (1 + margem / 100)).toFixed(2));
  }

  function onMargemChange(v: number) {
    setMargem(v);
    const e = +form.entrada || 0;
    setVendaStr((e * (1 + v / 100)).toFixed(2));
  }

  function onVendaChange(v: string) {
    setVendaStr(v);
    const e = +form.entrada || 0;
    const vn = +v || 0;
    if (e > 0 && vn > 0) setMargem(Math.max(0, Math.round((vn / e - 1) * 100)));
  }

  function setField(k: keyof FormData, v: string) {
    setForm(f => ({ ...f, [k]: v }));
    setTouched(t => new Set([...t, k]));
    setErrors(e => ({ ...e, [k]: undefined }));
  }

  function toggleModelo(m: string) {
    const next = modelos.includes(m) ? modelos.filter(x => x !== m) : [...modelos, m];
    setModelos(next);
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDrag(false);
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith("image/")) setFoto(URL.createObjectURL(file));
  }, []);

  async function handleSalvar(imprimir = false) {
    const errs = validate(form);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      setTouched(new Set(Object.keys(errs)));
      toast.error("Corrija os campos em destaque antes de salvar.");
      return;
    }
    if (!membership?.branchId || !warehouseId || !skuGen) {
      toast.error("Ainda carregando dados necessários, tente de novo em instantes.");
      return;
    }

    // Precisa abrir a janela AGORA (ainda dentro do clique), antes de
    // qualquer "await" — senão o navegador bloqueia por achar que não foi
    // pedido pelo usuário.
    let janelaEtiqueta: Window | null = null;
    if (imprimir) {
      janelaEtiqueta = abrirJanelaEtiquetas();
      if (!janelaEtiqueta) {
        toast.error("O navegador bloqueou a janela de impressão.", {
          description: "Procure o ícone de pop-up bloqueado na barra de endereço e permita para este site, depois tenta de novo.",
          duration: 8000,
        });
      }
    }

    setSalvando(true);
    try {
      await criarPeca({
        companyId: membership.companyId,
        branchId: membership.branchId,
        warehouseId,
        sku: skuGen,
        nome: form.nome.trim(),
        categoryId: form.categoryId || null,
        brandId: form.brandId || null,
        unitId: form.unitId,
        precoEntrada: entrada,
        precoVenda: venda,
        estoqueMinimo: +form.estoqueMin,
        quantidadeInicial: +form.qtdInicial,
        modelosCompativeis: modelos,
        fornecedorId: fornecedorId || null,
        notaFiscal: notaFiscal || undefined,
        codigoBarras: codigoBarras || undefined,
        dataEntrada: dataEntrada || undefined,
      });
      toast.success(imprimir ? "Peça salva! Etiqueta enviada para impressão." : "Peça cadastrada com sucesso!", {
        description: `SKU ${skuGen} adicionado ao estoque.`,
      });
      if (imprimir && janelaEtiqueta) preencherEtiquetas(janelaEtiqueta, [{ sku: skuGen, nome: form.nome.trim(), preco: venda }]);
      // reset
      setForm({ nome: "", categoryId: categorias[0]?.id ?? "", brandId: marcas[0]?.id ?? "", unitId: unidades.find(u => u.code === "UN")?.id ?? "", qtdInicial: "", estoqueMin: "", entrada: "28" });
      setModelos([]); setFornecedorId(""); setNotaFiscal(""); setCodigoBarras(""); setDataEntrada("");
      setFoto(null); setErrors({}); setTouched(new Set()); setMargem(80); setVendaStr("50.40");
    } catch (e: any) {
      janelaEtiqueta?.close();
      toast.error("Não foi possível cadastrar a peça", { description: e.message, duration: 8000 });
    } finally {
      setSalvando(false);
    }
  }

  function FieldError({ field }: { field: keyof Errors }) {
    if (!errors[field] || !touched.has(field)) return null;
    return (
      <div className="flex items-center gap-1 mt-1">
        <AlertCircle size={11} style={{ color: "#EF4444" }} />
        <span style={{ fontSize: 11, color: "#EF4444" }}>{errors[field]}</span>
      </div>
    );
  }

  function fieldStyle(field: keyof Errors) {
    return {
      width: "100%", border: `1px solid ${errors[field] && touched.has(field) ? "#EF4444" : "#E5E7EB"}`,
      borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#374151",
      background: "white", outline: "none", transition: "border-color 0.15s",
    } as React.CSSProperties;
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white rounded-xl p-6" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        <div className="flex items-center justify-between mb-6 pb-5" style={{ borderBottom: "1px solid #F3F4F6" }}>
          <div>
            <p style={{ fontSize: 16, fontWeight: 600, color: "#1A1F2E" }}>Cadastrar Nova Peça</p>
            <p style={{ fontSize: 12, color: "#6B7280" }}>Preencha os dados abaixo para adicionar ao estoque</p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg" style={{ background: "#F3F4F6" }}>
            <span style={{ fontSize: 11, color: "#6B7280" }}>SKU gerado:</span>
            <span style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>{skuGen}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          {/* Left */}
          <div className="space-y-4">
            <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>Informações Gerais</p>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Nome do Produto *</label>
              <input value={form.nome} onChange={e => setField("nome", e.target.value)}
                placeholder="Ex: Pastilha de Freio Dianteira" style={fieldStyle("nome")}
                onFocus={e => { if (!errors.nome) (e.target as HTMLInputElement).style.borderColor = "#F97316"; }}
                onBlur={e => { (e.target as HTMLInputElement).style.borderColor = errors.nome ? "#EF4444" : "#E5E7EB"; setTouched(t => new Set([...t, "nome"])); }} />
              <FieldError field="nome" />
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Código de Barras</label>
              <input className="field-input" value={codigoBarras} onChange={e => setCodigoBarras(e.target.value.trim())}
                placeholder="Clique aqui e passe o leitor (opcional)" style={{ fontFamily: "'IBM Plex Mono', monospace" }} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Categoria</label>
                <select className="field-input" value={form.categoryId} onChange={e => setField("categoryId", e.target.value)}>
                  {categorias.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Marca</label>
                <select className="field-input" value={form.brandId} onChange={e => setField("brandId", e.target.value)}>
                  {marcas.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Unidade de Medida</label>
                <select className="field-input" value={form.unitId} onChange={e => setField("unitId", e.target.value)}>
                  {unidades.map(u => <option key={u.id} value={u.id}>{u.description} ({u.code})</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>SKU gerado</label>
                <input readOnly value={skuGen || "…"} className="field-input" style={{ fontFamily: "'IBM Plex Mono', monospace", background: "#F9FAFB" }} />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>
                Modelos Compatíveis <span style={{ fontWeight: 400, color: "#9CA3AF" }}>({versoes.length} modelos cadastrados no banco)</span>
              </label>
              <div className="rounded-lg p-3" style={{ border: "1px solid #E5E7EB", minHeight: 80 }}>
                <div className="flex flex-wrap gap-1 mb-2">
                  {modelos.map(id => {
                    const v = versoes.find(x => x.id === id);
                    return (
                      <span key={id} className="flex items-center gap-1 px-2 py-0.5 rounded-full text-white text-xs" style={{ background: "#F97316" }}>
                        {v?.label ?? "…"}<button onClick={() => toggleModelo(id)}><X size={10} /></button>
                      </span>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-1">
                  {versoes.filter(v => !modelos.includes(v.id)).map(v => (
                    <button key={v.id} onClick={() => toggleModelo(v.id)}
                      className="flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs transition-colors"
                      style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = "#F97316"; (e.currentTarget as HTMLElement).style.color = "#F97316"; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = "#E5E7EB"; (e.currentTarget as HTMLElement).style.color = "#6B7280"; }}>
                      <Plus size={9} /> {v.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Foto do Produto</label>
              <div onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                onDrop={onDrop} onClick={() => document.getElementById("foto-input")?.click()}
                className="rounded-lg border-2 border-dashed flex flex-col items-center justify-center p-6 cursor-pointer transition-colors"
                style={{ borderColor: drag ? "#F97316" : "#E5E7EB", background: drag ? "rgba(249,115,22,0.05)" : "#FAFAFA", minHeight: 120 }}>
                {foto ? (
                  <img src={foto} alt="produto" className="h-20 object-contain rounded" />
                ) : (
                  <>
                    <Upload size={24} style={{ color: "#9CA3AF", marginBottom: 8 }} />
                    <p style={{ fontSize: 12, color: "#6B7280" }}>Arraste a foto ou clique para selecionar</p>
                    <p style={{ fontSize: 11, color: "#9CA3AF" }}>PNG, JPG até 5MB</p>
                  </>
                )}
                <input id="foto-input" type="file" accept="image/*" className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) setFoto(URL.createObjectURL(f)); }} />
              </div>
            </div>
          </div>

          {/* Right */}
          <div className="space-y-4">
            {/* Precificação */}
            <div className="rounded-xl p-4" style={{ border: "1px solid #F3F4F6", background: "#FAFAFA" }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E", marginBottom: 12 }}>Precificação</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Custo (Entrada) R$ *</label>
                  <input type="number" value={form.entrada} onChange={e => onEntradaChange(e.target.value)}
                    style={fieldStyle("entrada")} min={0} step={0.01} />
                  <FieldError field="entrada" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Valor de Venda R$ *</label>
                  <input type="number" value={vendaStr} onChange={e => onVendaChange(e.target.value)}
                    style={{ width: "100%", border: "1px solid #E5E7EB", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#C2410C", fontWeight: 700, background: "white", outline: "none" }}
                    min={0} step={0.01}
                    onFocus={e => (e.target as HTMLInputElement).style.borderColor = "#F97316"}
                    onBlur={e => (e.target as HTMLInputElement).style.borderColor = "#E5E7EB"} />
                </div>
              </div>
              <div className="mt-3">
                <div className="flex justify-between mb-1">
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151" }}>Margem de Lucro</label>
                  <span style={{ fontSize: 12, fontWeight: 700, color: "#F97316" }}>{margem}%</span>
                </div>
                <input type="range" min={0} max={500} value={margem} onChange={e => onMargemChange(+e.target.value)}
                  className="w-full" style={{ accentColor: "#F97316" }} />
                <div className="flex justify-between mt-1" style={{ fontSize: 10, color: "#9CA3AF" }}>
                  <span>0%</span><span>500%</span>
                </div>
              </div>
              <div className="mt-4 rounded-lg p-3 flex justify-between items-center" style={{ background: "rgba(249,115,22,0.1)" }}>
                <div>
                  <p style={{ fontSize: 11, color: "#EA580C" }}>Margem aplicada</p>
                  <p style={{ fontSize: 22, fontWeight: 700, color: "#C2410C" }}>{margem}%</p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p style={{ fontSize: 11, color: "#6B7280" }}>Lucro unitário</p>
                  <p style={{ fontSize: 14, fontWeight: 600, color: lucro >= 0 ? "#22C55E" : "#EF4444" }}>
                    {lucro >= 0 ? "+" : ""}R$ {lucro.toFixed(2).replace(".", ",")}
                  </p>
                </div>
              </div>
            </div>

            {/* Estoque */}
            <div className="rounded-xl p-4" style={{ border: "1px solid #F3F4F6", background: "#FAFAFA" }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E", marginBottom: 12 }}>Estoque Inicial</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Quantidade inicial *</label>
                  <input type="number" value={form.qtdInicial} onChange={e => setField("qtdInicial", e.target.value)}
                    placeholder="0" style={fieldStyle("qtdInicial")} min={0} />
                  <FieldError field="qtdInicial" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Estoque mínimo *</label>
                  <input type="number" value={form.estoqueMin} onChange={e => setField("estoqueMin", e.target.value)}
                    placeholder="5" style={fieldStyle("estoqueMin")} min={0} />
                  <FieldError field="estoqueMin" />
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Localização no depósito</label>
                <input className="field-input" placeholder="Ex: Prateleira A-3, Caixa 12" />
              </div>
            </div>

            {/* Fornecedor */}
            <div className="rounded-xl p-4" style={{ border: "1px solid #F3F4F6", background: "#FAFAFA" }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: "#1A1F2E" }}>Fornecedor</p>
              <p style={{ fontSize: 11, color: "#9CA3AF", marginBottom: 12 }}>
                Se escolher um fornecedor e tiver quantidade inicial, a entrada vira uma compra de verdade (aparece no histórico do fornecedor).
              </p>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Fornecedor</label>
                <select className="field-input" value={fornecedorId} onChange={e => setFornecedorId(e.target.value)}>
                  <option value="">Nenhum (entrada manual de estoque)</option>
                  {fornecedores.map(f => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Nº da Nota Fiscal</label>
                  <input className="field-input" placeholder="00000" value={notaFiscal} onChange={e => setNotaFiscal(e.target.value)}
                    style={{ fontFamily: "'IBM Plex Mono', monospace" } as React.CSSProperties} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 4 }}>Data de Entrada</label>
                  <input type="date" className="field-input" value={dataEntrada} onChange={e => setDataEntrada(e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Botões */}
        <div className="flex gap-3 justify-end mt-6 pt-5" style={{ borderTop: "1px solid #F3F4F6" }}>
          <button className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm transition-colors" style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
            <XCircle size={14} /> Cancelar
          </button>
          <button onClick={() => handleSalvar(true)} disabled={salvando || carregandoOpcoes}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-white transition-colors" style={{ background: "#1A1F2E", opacity: salvando || carregandoOpcoes ? 0.6 : 1 }}>
            <Printer size={14} /> Salvar e Imprimir Etiqueta
          </button>
          <button onClick={() => handleSalvar(false)} disabled={salvando || carregandoOpcoes}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm text-white transition-colors" style={{ background: "#F97316", opacity: salvando || carregandoOpcoes ? 0.6 : 1 }}>
            <Save size={14} /> {salvando ? "Salvando..." : "Salvar Peça"}
          </button>
        </div>
      </div>

      <style>{`
        .field-input {
          width: 100%; border: 1px solid #E5E7EB; border-radius: 8px;
          padding: 8px 12px; font-size: 13px; color: #374151; background: white;
          outline: none; transition: border-color 0.15s;
        }
        .field-input:focus { border-color: #F97316; }
      `}</style>
    </div>
  );
}