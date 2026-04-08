const Produto             = require('../models/produto.Model');
const MovimentacaoEstoque = require('../models/movimentacaoEstoque.Model');

// ─────────────────────────────────────────────────────────────────
// Funções auxiliares
// ─────────────────────────────────────────────────────────────────

/**
 * Retorna o saldo atual de um produto somando todas as movimentações.
 * Use isto sempre que precisar do saldo real.
 */
async function getSaldo(produtoId) {
  const result = await MovimentacaoEstoque.aggregate([
    { $match: { produto: produtoId } },
    {
      $group: {
        _id: '$produto',
        saldo: {
          $sum: {
            $cond: [
              { $in: ['$tipo', ['entrada', 'ajuste_positivo', 'devolucao']] },
              '$quantidade',
              { $multiply: ['$quantidade', -1] }
            ]
          }
        }
      }
    }
  ]);
  return result.length > 0 ? result[0].saldo : 0;
}

/**
 * Atualiza o campo `status` do produto com base no saldo e estoque mínimo.
 */
async function atualizarStatus(produto, saldo) {
  let novoStatus = 'Disponível';
  if (saldo <= 0)                         novoStatus = 'Indisponível';
  else if (saldo <= produto.estoqueMinimo) novoStatus = 'Baixo';

  if (produto.status !== novoStatus) {
    await Produto.findByIdAndUpdate(produto._id, { status: novoStatus });
  }
  return novoStatus;
}

// ─────────────────────────────────────────────────────────────────
// Operações principais
// ─────────────────────────────────────────────────────────────────

/**
 * Registra uma entrada de estoque (compra/recebimento).
 *
 * @param {Object} params
 * @param {string} params.produtoId
 * @param {number} params.quantidade
 * @param {number} [params.custo]          - preço de custo unitário
 * @param {string} [params.notaFiscal]     - número da NF
 * @param {string} [params.observacao]
 * @param {string} [params.usuarioId]
 */
async function registrarEntrada({ produtoId, quantidade, custo, notaFiscal, observacao, usuarioId }) {
  const produto = await Produto.findById(produtoId);
  if (!produto) throw new Error('Produto não encontrado');

  const saldoAnterior = await getSaldo(produto._id);
  const saldoAtual    = saldoAnterior + quantidade;

  const mov = await MovimentacaoEstoque.create({
    produto:       produto._id,
    tipo:          'entrada',
    quantidade,
    saldoAnterior,
    saldoAtual,
    custo:         custo || null,
    notaFiscal:    notaFiscal || null,
    observacao:    observacao || null,
    usuario:       usuarioId || null
  });

  // Atualiza custo médio no produto (se custo informado)
  if (custo && custo > 0) {
    await Produto.findByIdAndUpdate(produto._id, { precoCusto: custo });
  }

  await atualizarStatus(produto, saldoAtual);
  return { movimentacao: mov, saldoAtual };
}

/**
 * Registra uma saída de estoque (venda / uso em ordem de serviço).
 *
 * @param {Object} params
 * @param {string} params.produtoId
 * @param {number} params.quantidade
 * @param {string} [params.vendaId]
 * @param {string} [params.ordemServicoId]
 * @param {string} [params.observacao]
 * @param {string} [params.usuarioId]
 */
async function registrarSaida({ produtoId, quantidade, vendaId, ordemServicoId, observacao, usuarioId }) {
  const produto = await Produto.findById(produtoId);
  if (!produto) throw new Error('Produto não encontrado');

  const saldoAnterior = await getSaldo(produto._id);
  if (saldoAnterior < quantidade) {
    throw new Error(`Estoque insuficiente. Saldo atual: ${saldoAnterior}`);
  }

  const saldoAtual = saldoAnterior - quantidade;

  const mov = await MovimentacaoEstoque.create({
    produto:      produto._id,
    tipo:         'saida',
    quantidade,
    saldoAnterior,
    saldoAtual,
    venda:        vendaId        || null,
    ordemServico: ordemServicoId || null,
    observacao:   observacao     || null,
    usuario:      usuarioId      || null
  });

  await atualizarStatus(produto, saldoAtual);
  return { movimentacao: mov, saldoAtual };
}

/**
 * Ajuste de inventário — corrige o saldo para um valor específico.
 *
 * @param {Object} params
 * @param {string} params.produtoId
 * @param {number} params.novoSaldo      - saldo correto após contagem
 * @param {string} [params.observacao]
 * @param {string} [params.usuarioId]
 */
async function ajustarEstoque({ produtoId, novoSaldo, observacao, usuarioId }) {
  const produto = await Produto.findById(produtoId);
  if (!produto) throw new Error('Produto não encontrado');

  const saldoAnterior = await getSaldo(produto._id);
  const diferenca     = novoSaldo - saldoAnterior;

  if (diferenca === 0) return { mensagem: 'Sem diferença. Nenhum ajuste necessário.' };

  const tipo       = diferenca > 0 ? 'ajuste_positivo' : 'ajuste_negativo';
  const quantidade = Math.abs(diferenca);

  const mov = await MovimentacaoEstoque.create({
    produto: produto._id,
    tipo,
    quantidade,
    saldoAnterior,
    saldoAtual: novoSaldo,
    observacao: observacao || null,
    usuario:    usuarioId  || null
  });

  await atualizarStatus(produto, novoSaldo);
  return { movimentacao: mov, saldoAtual: novoSaldo };
}

/**
 * Registra devolução de cliente (estorno de saída).
 */
async function registrarDevolucao({ produtoId, quantidade, vendaId, observacao, usuarioId }) {
  const produto = await Produto.findById(produtoId);
  if (!produto) throw new Error('Produto não encontrado');

  const saldoAnterior = await getSaldo(produto._id);
  const saldoAtual    = saldoAnterior + quantidade;

  const mov = await MovimentacaoEstoque.create({
    produto: produto._id,
    tipo:    'devolucao',
    quantidade,
    saldoAnterior,
    saldoAtual,
    venda:     vendaId    || null,
    observacao: observacao || null,
    usuario:    usuarioId  || null
  });

  await atualizarStatus(produto, saldoAtual);
  return { movimentacao: mov, saldoAtual };
}

// ─────────────────────────────────────────────────────────────────
// Consultas
// ─────────────────────────────────────────────────────────────────

/**
 * Histórico de movimentações de um produto com paginação.
 */
async function getHistorico(produtoId, { pagina = 1, limite = 20, tipo } = {}) {
  const filtro = { produto: produtoId };
  if (tipo) filtro.tipo = tipo;

  const [movimentacoes, total] = await Promise.all([
    MovimentacaoEstoque.find(filtro)
      .sort({ createdAt: -1 })
      .skip((pagina - 1) * limite)
      .limit(limite)
      .populate('usuario', 'nome'),
    MovimentacaoEstoque.countDocuments(filtro)
  ]);

  return {
    movimentacoes,
    total,
    paginas: Math.ceil(total / limite),
    paginaAtual: pagina
  };
}

/**
 * Relatório de produtos com estoque baixo ou zerado.
 */
async function getProdutosComEstoqueBaixo() {
  const produtos = await Produto.find({ status: { $in: ['Baixo', 'Indisponível'] }, ativo: true });

  const resultado = await Promise.all(
    produtos.map(async (p) => ({
      produto:        p,
      saldoAtual:     await getSaldo(p._id),
      estoqueMinimo:  p.estoqueMinimo
    }))
  );

  return resultado;
}

module.exports = {
  getSaldo,
  registrarEntrada,
  registrarSaida,
  ajustarEstoque,
  registrarDevolucao,
  getHistorico,
  getProdutosComEstoqueBaixo
};