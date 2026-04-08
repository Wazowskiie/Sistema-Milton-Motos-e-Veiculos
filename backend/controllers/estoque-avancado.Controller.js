const estoqueService = require('../services/estoque.service');
const Produto        = require('../models/produto.Model');

// GET /api/estoque/:produtoId/saldo
async function getSaldo(req, res) {
  try {
    const saldo = await estoqueService.getSaldo(req.params.produtoId);
    res.json({ saldo });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
}

// GET /api/estoque/:produtoId/historico?pagina=1&limite=20&tipo=entrada
async function getHistorico(req, res) {
  try {
    const { pagina, limite, tipo } = req.query;
    const resultado = await estoqueService.getHistorico(req.params.produtoId, {
      pagina: Number(pagina) || 1,
      limite: Number(limite) || 20,
      tipo
    });
    res.json(resultado);
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
}

// POST /api/estoque/entrada
// Body: { produtoId, quantidade, custo?, notaFiscal?, observacao? }
async function registrarEntrada(req, res) {
  try {
    const resultado = await estoqueService.registrarEntrada({
      ...req.body,
      usuarioId: req.usuario?._id
    });
    res.status(201).json(resultado);
  } catch (err) {
    res.status(400).json({ erro: err.message });
  }
}

// POST /api/estoque/saida
// Body: { produtoId, quantidade, vendaId?, ordemServicoId?, observacao? }
async function registrarSaida(req, res) {
  try {
    const resultado = await estoqueService.registrarSaida({
      ...req.body,
      usuarioId: req.usuario?._id
    });
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ erro: err.message });
  }
}

// POST /api/estoque/ajuste
// Body: { produtoId, novoSaldo, observacao? }
async function ajustarEstoque(req, res) {
  try {
    const resultado = await estoqueService.ajustarEstoque({
      ...req.body,
      usuarioId: req.usuario?._id
    });
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ erro: err.message });
  }
}

// POST /api/estoque/devolucao
// Body: { produtoId, quantidade, vendaId?, observacao? }
async function registrarDevolucao(req, res) {
  try {
    const resultado = await estoqueService.registrarDevolucao({
      ...req.body,
      usuarioId: req.usuario?._id
    });
    res.json(resultado);
  } catch (err) {
    res.status(400).json({ erro: err.message });
  }
}

// GET /api/estoque/alertas/baixo
async function getProdutosBaixo(req, res) {
  try {
    const resultado = await estoqueService.getProdutosComEstoqueBaixo();
    res.json(resultado);
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
}

module.exports = {
  getSaldo,
  getHistorico,
  registrarEntrada,
  registrarSaida,
  ajustarEstoque,
  registrarDevolucao,
  getProdutosBaixo
};