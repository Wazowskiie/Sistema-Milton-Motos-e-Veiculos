const express          = require('express');
const router           = express.Router();
const auth             = require('../middleware/auth.middleware');
const estoqueController = require('../controllers/estoque.Controller');

// Alertas
router.get('/alertas/baixo',            auth, estoqueController.getProdutosBaixo);

// Movimentações
router.post('/entrada',                 auth, estoqueController.registrarEntrada);
router.post('/saida',                   auth, estoqueController.registrarSaida);
router.post('/ajuste',                  auth, estoqueController.ajustarEstoque);
router.post('/devolucao',               auth, estoqueController.registrarDevolucao);

// Consultas por produto
router.get('/:produtoId/saldo',         auth, estoqueController.getSaldo);
router.get('/:produtoId/historico',     auth, estoqueController.getHistorico);

module.exports = router;