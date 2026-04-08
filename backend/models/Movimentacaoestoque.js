const mongoose = require('mongoose');

const MovimentacaoEstoqueSchema = new mongoose.Schema({

  produto:   { type: mongoose.Schema.Types.ObjectId, ref: 'Produto', required: true },

  tipo: {
    type: String,
    required: true,
    enum: [
      'entrada',       // compra / recebimento
      'saida',         // venda
      'ajuste_positivo', // acerto de inventário (sobrou)
      'ajuste_negativo', // acerto de inventário (faltou)
      'devolucao',     // devolução de cliente
      'transferencia'  // entre almoxarifados (futuro)
    ]
  },

  quantidade:    { type: Number, required: true, min: 0.001 },
  saldoAnterior: { type: Number, required: true }, // calculado na hora
  saldoAtual:    { type: Number, required: true }, // calculado na hora

  // ── Referência da origem ───────────────────────────────────
  // Preencha o campo que fizer sentido para o tipo:
  venda:          { type: mongoose.Schema.Types.ObjectId, ref: 'Venda',     default: null },
  ordemServico:   { type: mongoose.Schema.Types.ObjectId, ref: 'Ordem',     default: null },
  notaFiscal:     { type: String, default: null }, // número da NF de entrada

  custo:    { type: Number, default: null }, // preço de custo na entrada
  observacao: { type: String, default: null },

  // ── Quem fez ───────────────────────────────────────────────
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', default: null }

}, { timestamps: true });

// ── Índices ────────────────────────────────────────────────────
MovimentacaoEstoqueSchema.index({ produto: 1, createdAt: -1 });
MovimentacaoEstoqueSchema.index({ tipo: 1 });
MovimentacaoEstoqueSchema.index({ venda: 1 });

module.exports =
  mongoose.models.MovimentacaoEstoque ||
  mongoose.model('MovimentacaoEstoque', MovimentacaoEstoqueSchema);