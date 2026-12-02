import JsBarcode from "jsbarcode";

export interface ItemEtiqueta {
  sku: string;
  nome: string;
  preco: number;
}

/** Precisa ser chamado direto no clique do botão (antes de qualquer
 *  "await"), senão o navegador bloqueia por achar que não foi o usuário
 *  quem pediu a janela nova. */
export function abrirJanelaEtiquetas(): Window | null {
  return window.open("", "_blank", "width=340,height=500");
}

function gerarBarcodeSvg(sku: string): string {
  const svgEl = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(svgEl, sku, { format: "CODE128", displayValue: false, height: 40, margin: 0 });
  return svgEl.outerHTML;
}

/** Preenche a janela já aberta com uma etiqueta por item, cada uma em sua
 *  própria "página" de impressão (50x30mm), com código de barras real
 *  (CODE128). */
export function preencherEtiquetas(w: Window, itens: ItemEtiqueta[]) {
  const paginas = itens.map(item => `
    <div class="etiqueta">
      <div class="nome">${item.nome}</div>
      <div class="preco">R$ ${item.preco.toFixed(2)}</div>
      <div class="barcode">${gerarBarcodeSvg(item.sku)}</div>
      <div class="sku">${item.sku}</div>
    </div>
  `).join("");

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Etiquetas</title>
<style>
  @page { size: 50mm 30mm; margin: 2mm; }
  body { font-family: Arial, sans-serif; margin: 0; }
  .etiqueta { width: 46mm; padding: 2mm; text-align: center; page-break-after: always; }
  .etiqueta:last-child { page-break-after: auto; }
  .nome { font-size: 9px; font-weight: 600; margin-bottom: 2px; line-height: 1.2; max-height: 22px; overflow: hidden; }
  .preco { font-size: 16px; font-weight: 700; margin: 3px 0; }
  .barcode { width: 100%; height: 11mm; }
  .barcode svg { width: 100%; height: 100%; }
  .sku { font-family: monospace; font-size: 10px; letter-spacing: 1px; margin-top: 1px; }
</style></head><body>${paginas}</body></html>`;

  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}