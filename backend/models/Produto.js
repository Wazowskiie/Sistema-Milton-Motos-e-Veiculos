const mongoose = require('mongoose');

const ProdutoSchema = new mongoose.Schema({
  // ── Identificação ──────────────────────────────────────────
  codigo:           { type: String, required: true, unique: true, trim: true },
  codigoBarras:     { type: String, default: null, trim: true },
  tipoCodigoBarras: { type: String, default: 'EAN13' },
  codigoFabricante: { type: String, default: null, trim: true }, // cód. original do fabricante
  codigoOriginal:   { type: String, default: null, trim: true }, // cód. de referência cruzada

  // ── Descrição ──────────────────────────────────────────────
  nome:        { type: String, required: true, trim: true },
  descricao:   { type: String, default: null },
  tipo:        {
    type: String,
    enum: ['Peça', 'Acessório', 'Lubrificante', 'Pneu', 'Elétrico', 'Outro'],
    default: 'Peça'
  },
  categoria:   { type: String, default: null, trim: true },
  marca:       { type: String, default: null, trim: true },
  unidade:     { type: String, default: 'UN', trim: true }, // UN, KG, LT, MT...

  // ── Compatibilidade ────────────────────────────────────────
  compatibilidade: [{
    marca:   { type: String },
    modelo:  { type: String },
    anoInicio: { type: Number },
    anoFim:    { type: Number }
  }],

  // ── Preços ─────────────────────────────────────────────────
  precoCusto:  { type: Number, default: 0 },   // preço de compra
  preco:       { type: Number, required: true }, // preço de venda
  margemLucro: { type: Number, default: 0 },    // % calculada automaticamente

  // ── Estoque ────────────────────────────────────────────────
  // O saldo real fica em MovimentacaoEstoque.
  // Estes campos são de controle/alerta:
  estoqueMinimo:  { type: Number, default: 0 },
  estoqueMaximo:  { type: Number, default: null },
  localizacao:    { type: String, default: null, trim: true }, // ex: "A3-P2" (corredor-prateleira)

  // ── Status ─────────────────────────────────────────────────
  status: {
    type: String,
    enum: ['Disponível', 'Baixo', 'Indisponível', 'Descontinuado'],
    default: 'Disponível'
  },
  ativo: { type: Boolean, default: true },

  // ── Mídia ──────────────────────────────────────────────────
  imagens: [{ type: String }], // URLs ou caminhos de imagem

  // ── Fornecedor padrão ──────────────────────────────────────
  fornecedor: {
    nome:  { type: String, default: null },
    cnpj:  { type: String, default: null },
    prazoEntrega: { type: Number, default: null } // dias
  }

}, { timestamps: true });

// ── Hooks ──────────────────────────────────────────────────────
// Calcula margem de lucro automaticamente antes de salvar
ProdutoSchema.pre('save', function (next) {
  if (this.precoCusto > 0 && this.preco > 0) {
    this.margemLucro = parseFloat(
      (((this.preco - this.precoCusto) / this.precoCusto) * 100).toFixed(2)
    );
  }
  next();
});

// ── Índices ────────────────────────────────────────────────────
ProdutoSchema.index({ codigo: 1 });
ProdutoSchema.index({ codigoBarras: 1 });
ProdutoSchema.index({ nome: 'text', descricao: 'text', categoria: 'text' });

module.exports = mongoose.models.Produto || mongoose.model('Produto', ProdutoSchema);