/** Funções de máscara para campos de formulário brasileiros.
 *  Todas recebem o valor atual (já digitado) e devolvem o texto formatado.
 *  Sempre reformatam a partir dos dígitos, então funcionam bem mesmo
 *  apagando/​editando no meio do campo. */

export function maskCPF(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export function maskCNPJ(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

/** Telefone fixo (10 dígitos) ou celular (11 dígitos), detectado pelo tamanho. */
export function maskPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) {
    return d
      .replace(/(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  }
  return d
    .replace(/(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{1,4})$/, "$1-$2");
}
/** Dinheiro digitado: só dígitos, sempre com 2 casas ("18500" → "185,00", "1234567" → "12.345,67"). Vazio fica vazio. */
export function maskMoney(value: string): string {
  const d = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!d) return "";
  const cents = d.padStart(3, "0");
  const int = cents.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${int},${cents.slice(-2)}`;
}
/** Texto de dinheiro ("1.234,56") → número */
export function parseMoney(value: string): number {
  return Number(String(value).replace(/\./g, "").replace(",", "."));
}
/** Número → texto de dinheiro para o campo ("185" → "185,00") */
export function moneyText(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
