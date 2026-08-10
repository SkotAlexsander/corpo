/* Prato — tabela de alimentos embutida
 *
 * Valores APROXIMADOS por 100 g (ou 100 ml, quando `ml: true`), compilados de
 * referências públicas de composição de alimentos (TACO/IBGE, USDA e rótulos
 * comerciais médios). Servem para acompanhar tendência, não para prescrição
 * clínica: marca, corte, ponto de cozimento e quantidade de óleo mudam o número.
 *
 * Campos: n=nome  c=categoria  k=kcal  p=proteína  ca=carboidrato  g=gordura
 *         u=[[nome da unidade, gramas/ml equivalentes], ...]
 *         ml=true quando a medida natural é volume (líquidos)
 *         alc=gramas de álcool por 100 ml — presente só nas bebidas
 *             alcoólicas. O álcool rende 7 kcal/g e NÃO é proteína,
 *             carboidrato nem gordura: sem este campo a energia do vinho
 *             pareceria erro de digitação (83 kcal com macros somando 11).
 *             O app não exibe o campo; ele existe para a conta fechar.
 *
 * O usuário pode criar alimentos próprios pelo app — eles ficam no navegador
 * e aparecem na busca junto com estes, marcados como "meu".
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.ALIMENTOS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return [
    // ─── Cereais, massas e tubérculos ──────────────────────────────────────
    { n: 'Arroz branco cozido', c: 'Cereais', k: 128, p: 2.5, ca: 28.1, g: 0.2, u: [['colher de servir', 45], ['xícara', 160], ['escumadeira', 90]] },
    { n: 'Arroz integral cozido', c: 'Cereais', k: 124, p: 2.6, ca: 25.8, g: 1.0, u: [['colher de servir', 45], ['xícara', 160]] },
    { n: 'Macarrão cozido', c: 'Cereais', k: 131, p: 4.4, ca: 26.0, g: 0.9, u: [['prato', 200], ['pegador', 70]] },
    { n: 'Macarrão integral cozido', c: 'Cereais', k: 124, p: 5.3, ca: 25.0, g: 0.9, u: [['prato', 200], ['pegador', 70]] },
    { n: 'Macarrão instantâneo (miojo)', c: 'Cereais', k: 436, p: 9.0, ca: 60.0, g: 17.0, u: [['pacote', 80]] },
    { n: 'Batata inglesa cozida', c: 'Cereais', k: 52, p: 1.2, ca: 11.9, g: 0.1, u: [['unidade média', 120]] },
    { n: 'Batata doce cozida', c: 'Cereais', k: 77, p: 0.6, ca: 18.4, g: 0.1, u: [['unidade média', 130], ['fatia', 40]] },
    { n: 'Batata frita', c: 'Cereais', k: 267, p: 3.4, ca: 35.6, g: 12.6, u: [['porção', 100]] },
    { n: 'Purê de batata', c: 'Cereais', k: 96, p: 1.6, ca: 14.5, g: 3.4, u: [['colher de servir', 60]] },
    { n: 'Mandioca cozida', c: 'Cereais', k: 125, p: 0.6, ca: 30.1, g: 0.3, u: [['pedaço', 80]] },
    { n: 'Aveia em flocos', c: 'Cereais', k: 394, p: 13.9, ca: 66.6, g: 8.5, u: [['colher de sopa', 15], ['xícara', 80]] },
    { n: 'Granola', c: 'Cereais', k: 471, p: 9.0, ca: 62.0, g: 20.0, u: [['colher de sopa', 15]] },
    { n: 'Milho verde cozido', c: 'Cereais', k: 98, p: 3.2, ca: 18.7, g: 1.0, u: [['colher de sopa', 25], ['espiga', 90]] },
    { n: 'Cuscuz de milho', c: 'Cereais', k: 113, p: 2.4, ca: 25.3, g: 0.5, u: [['fatia', 100]] },
    { n: 'Farofa pronta', c: 'Cereais', k: 405, p: 3.0, ca: 66.0, g: 14.0, u: [['colher de sopa', 20]] },
    { n: 'Quinoa cozida', c: 'Cereais', k: 120, p: 4.4, ca: 21.3, g: 1.9, u: [['colher de sopa', 25]] },
    { n: 'Polenta', c: 'Cereais', k: 103, p: 1.5, ca: 22.0, g: 1.0, u: [['pedaço', 100]] },
    { n: 'Tapioca (goma hidratada)', c: 'Cereais', k: 240, p: 0.1, ca: 59.0, g: 0.1, u: [['unidade', 60]] },

    // ─── Pães e padaria ────────────────────────────────────────────────────
    { n: 'Pão francês', c: 'Pães', k: 300, p: 8.0, ca: 58.6, g: 3.1, u: [['unidade', 50], ['metade', 25]] },
    { n: 'Pão de forma branco', c: 'Pães', k: 253, p: 7.5, ca: 49.0, g: 3.0, u: [['fatia', 25]] },
    { n: 'Pão de forma integral', c: 'Pães', k: 253, p: 9.4, ca: 49.9, g: 3.0, u: [['fatia', 25]] },
    { n: 'Pão de queijo', c: 'Pães', k: 363, p: 5.0, ca: 38.0, g: 21.0, u: [['unidade', 30]] },
    { n: 'Torrada', c: 'Pães', k: 377, p: 11.0, ca: 71.0, g: 5.0, u: [['unidade', 8]] },
    { n: 'Bolo simples', c: 'Pães', k: 340, p: 5.0, ca: 55.0, g: 11.0, u: [['fatia', 60]] },
    { n: 'Biscoito cream cracker', c: 'Pães', k: 432, p: 9.9, ca: 68.7, g: 14.4, u: [['unidade', 6]] },
    { n: 'Biscoito recheado', c: 'Pães', k: 472, p: 5.5, ca: 71.0, g: 19.0, u: [['unidade', 12], ['pacote', 130]] },
    { n: 'Croissant', c: 'Pães', k: 406, p: 8.2, ca: 45.8, g: 21.0, u: [['unidade', 60]] },

    // ─── Carnes e ovos ─────────────────────────────────────────────────────
    { n: 'Peito de frango grelhado', c: 'Carnes', k: 159, p: 32.0, ca: 0, g: 2.5, u: [['filé', 120], ['filé pequeno', 80]] },
    { n: 'Peito de frango cozido', c: 'Carnes', k: 163, p: 31.5, ca: 0, g: 3.2, u: [['filé', 120]] },
    { n: 'Coxa de frango assada (sem pele)', c: 'Carnes', k: 167, p: 26.9, ca: 0, g: 6.1, u: [['unidade', 65]] },
    { n: 'Frango à passarinho frito', c: 'Carnes', k: 265, p: 24.0, ca: 3.0, g: 17.0, u: [['porção', 150]] },
    { n: 'Patinho grelhado', c: 'Carnes', k: 219, p: 35.9, ca: 0, g: 7.3, u: [['bife', 100]] },
    { n: 'Alcatra grelhada', c: 'Carnes', k: 241, p: 32.0, ca: 0, g: 12.0, u: [['bife', 100]] },
    { n: 'Contrafilé grelhado', c: 'Carnes', k: 278, p: 32.0, ca: 0, g: 16.0, u: [['bife', 120]] },
    { n: 'Picanha assada', c: 'Carnes', k: 302, p: 26.0, ca: 0, g: 22.0, u: [['fatia', 60]] },
    { n: 'Carne moída refogada', c: 'Carnes', k: 212, p: 26.7, ca: 0, g: 11.2, u: [['colher de sopa', 25], ['concha', 90]] },
    { n: 'Costela bovina assada', c: 'Carnes', k: 373, p: 24.0, ca: 0, g: 30.5, u: [['pedaço', 120]] },
    { n: 'Lombo suíno assado', c: 'Carnes', k: 210, p: 35.7, ca: 0, g: 6.4, u: [['fatia', 80]] },
    { n: 'Bisteca suína grelhada', c: 'Carnes', k: 301, p: 27.0, ca: 0, g: 21.0, u: [['unidade', 120]] },
    { n: 'Bacon frito', c: 'Carnes', k: 541, p: 37.0, ca: 0, g: 43.0, u: [['fatia', 10]] },
    { n: 'Linguiça calabresa', c: 'Carnes', k: 296, p: 22.0, ca: 1.0, g: 22.5, u: [['gomo', 50]] },
    { n: 'Salsicha', c: 'Carnes', k: 257, p: 12.0, ca: 4.0, g: 21.0, u: [['unidade', 50]] },
    { n: 'Hambúrguer bovino grelhado', c: 'Carnes', k: 250, p: 20.0, ca: 3.0, g: 17.0, u: [['unidade', 80]] },
    { n: 'Presunto', c: 'Carnes', k: 138, p: 15.0, ca: 2.0, g: 7.5, u: [['fatia', 15]] },
    { n: 'Peito de peru defumado', c: 'Carnes', k: 105, p: 17.0, ca: 3.0, g: 2.5, u: [['fatia', 15]] },
    { n: 'Ovo cozido', c: 'Carnes', k: 146, p: 13.3, ca: 0.6, g: 9.5, u: [['unidade', 50]] },
    { n: 'Ovo frito', c: 'Carnes', k: 240, p: 15.6, ca: 1.2, g: 18.6, u: [['unidade', 50]] },
    { n: 'Ovo mexido', c: 'Carnes', k: 196, p: 13.6, ca: 1.4, g: 14.9, u: [['porção', 100]] },
    { n: 'Clara de ovo', c: 'Carnes', k: 52, p: 11.0, ca: 0.7, g: 0.2, u: [['unidade', 33]] },

    // ─── Peixes e frutos do mar ────────────────────────────────────────────
    { n: 'Tilápia grelhada', c: 'Peixes', k: 128, p: 26.0, ca: 0, g: 2.6, u: [['filé', 120]] },
    { n: 'Salmão grelhado', c: 'Peixes', k: 208, p: 22.5, ca: 0, g: 12.5, u: [['posta', 130]] },
    { n: 'Atum em lata (em água)', c: 'Peixes', k: 116, p: 26.0, ca: 0, g: 1.0, u: [['lata', 120]] },
    { n: 'Sardinha em lata (em óleo)', c: 'Peixes', k: 208, p: 24.6, ca: 0, g: 11.5, u: [['lata', 84]] },
    { n: 'Camarão cozido', c: 'Peixes', k: 99, p: 20.9, ca: 0.2, g: 1.0, u: [['porção', 100]] },
    { n: 'Merluza cozida', c: 'Peixes', k: 91, p: 20.0, ca: 0, g: 1.0, u: [['filé', 120]] },
    { n: 'Bacalhau cozido', c: 'Peixes', k: 130, p: 28.0, ca: 0, g: 1.1, u: [['posta', 120]] },

    // ─── Laticínios ────────────────────────────────────────────────────────
    { n: 'Leite integral', c: 'Laticínios', k: 61, p: 3.2, ca: 4.7, g: 3.3, ml: true, u: [['copo', 200], ['xícara', 150]] },
    { n: 'Leite desnatado', c: 'Laticínios', k: 35, p: 3.4, ca: 4.9, g: 0.2, ml: true, u: [['copo', 200], ['xícara', 150]] },
    { n: 'Iogurte natural integral', c: 'Laticínios', k: 61, p: 3.5, ca: 4.7, g: 3.3, u: [['pote', 170]] },
    { n: 'Iogurte natural desnatado', c: 'Laticínios', k: 41, p: 4.0, ca: 5.0, g: 0.2, u: [['pote', 170]] },
    { n: 'Iogurte grego', c: 'Laticínios', k: 97, p: 9.0, ca: 4.0, g: 5.0, u: [['pote', 100]] },
    { n: 'Queijo mussarela', c: 'Laticínios', k: 330, p: 25.0, ca: 3.0, g: 25.0, u: [['fatia', 20]] },
    { n: 'Queijo prato', c: 'Laticínios', k: 360, p: 23.0, ca: 2.0, g: 29.0, u: [['fatia', 20]] },
    { n: 'Queijo minas frescal', c: 'Laticínios', k: 264, p: 17.4, ca: 3.2, g: 20.2, u: [['fatia', 30]] },
    { n: 'Requeijão cremoso', c: 'Laticínios', k: 257, p: 9.0, ca: 3.0, g: 23.0, u: [['colher de sopa', 20]] },
    { n: 'Cream cheese', c: 'Laticínios', k: 296, p: 6.0, ca: 4.0, g: 28.0, u: [['colher de sopa', 20]] },
    { n: 'Ricota', c: 'Laticínios', k: 140, p: 12.6, ca: 3.8, g: 8.1, u: [['fatia', 30]] },
    { n: 'Queijo parmesão ralado', c: 'Laticínios', k: 453, p: 35.6, ca: 1.7, g: 33.5, u: [['colher de sopa', 10]] },
    { n: 'Manteiga', c: 'Laticínios', k: 726, p: 0.4, ca: 0.1, g: 82.4, u: [['ponta de faca', 5], ['colher de chá', 8]] },
    { n: 'Margarina', c: 'Laticínios', k: 596, p: 0, ca: 0, g: 67.0, u: [['ponta de faca', 5], ['colher de chá', 8]] },
    { n: 'Leite condensado', c: 'Laticínios', k: 313, p: 7.6, ca: 57.0, g: 6.7, u: [['colher de sopa', 20], ['lata', 395]] },
    { n: 'Creme de leite', c: 'Laticínios', k: 195, p: 2.2, ca: 4.0, g: 19.0, u: [['colher de sopa', 15], ['caixa', 200]] },
    { n: 'Achocolatado em pó', c: 'Laticínios', k: 383, p: 4.0, ca: 84.0, g: 2.5, u: [['colher de sopa', 15]] },

    // ─── Leguminosas ───────────────────────────────────────────────────────
    { n: 'Feijão carioca cozido', c: 'Leguminosas', k: 76, p: 4.8, ca: 13.6, g: 0.5, u: [['concha', 80], ['colher de sopa', 25]] },
    { n: 'Feijão preto cozido', c: 'Leguminosas', k: 77, p: 4.5, ca: 14.0, g: 0.5, u: [['concha', 80], ['colher de sopa', 25]] },
    { n: 'Lentilha cozida', c: 'Leguminosas', k: 93, p: 6.3, ca: 16.3, g: 0.5, u: [['concha', 80]] },
    { n: 'Grão-de-bico cozido', c: 'Leguminosas', k: 164, p: 8.9, ca: 27.4, g: 2.6, u: [['concha', 80]] },
    { n: 'Soja cozida', c: 'Leguminosas', k: 151, p: 12.5, ca: 9.9, g: 6.8, u: [['concha', 80]] },
    { n: 'Ervilha cozida', c: 'Leguminosas', k: 84, p: 5.4, ca: 15.6, g: 0.4, u: [['colher de sopa', 25]] },

    // ─── Frutas ────────────────────────────────────────────────────────────
    { n: 'Banana prata', c: 'Frutas', k: 98, p: 1.3, ca: 26.0, g: 0.1, u: [['unidade', 70]] },
    { n: 'Banana nanica', c: 'Frutas', k: 92, p: 1.4, ca: 23.8, g: 0.1, u: [['unidade', 100]] },
    { n: 'Maçã', c: 'Frutas', k: 56, p: 0.3, ca: 15.2, g: 0.4, u: [['unidade', 130]] },
    { n: 'Laranja', c: 'Frutas', k: 45, p: 1.0, ca: 11.5, g: 0.1, u: [['unidade', 180]] },
    { n: 'Mamão papaia', c: 'Frutas', k: 40, p: 0.5, ca: 10.4, g: 0.1, u: [['metade', 150], ['fatia', 100]] },
    { n: 'Melancia', c: 'Frutas', k: 33, p: 0.9, ca: 8.1, g: 0, u: [['fatia', 200]] },
    { n: 'Melão', c: 'Frutas', k: 29, p: 0.7, ca: 7.5, g: 0, u: [['fatia', 150]] },
    { n: 'Abacaxi', c: 'Frutas', k: 48, p: 0.9, ca: 12.3, g: 0.1, u: [['fatia', 80]] },
    { n: 'Manga', c: 'Frutas', k: 64, p: 0.4, ca: 16.7, g: 0.2, u: [['unidade', 200]] },
    { n: 'Uva', c: 'Frutas', k: 53, p: 0.7, ca: 13.6, g: 0.2, u: [['cacho pequeno', 100], ['unidade', 8]] },
    { n: 'Morango', c: 'Frutas', k: 30, p: 0.9, ca: 6.8, g: 0.3, u: [['unidade', 12]] },
    { n: 'Abacate', c: 'Frutas', k: 96, p: 1.2, ca: 6.0, g: 8.4, u: [['metade', 100], ['colher de sopa', 25]] },
    { n: 'Pera', c: 'Frutas', k: 53, p: 0.6, ca: 14.0, g: 0.1, u: [['unidade', 130]] },
    { n: 'Goiaba', c: 'Frutas', k: 54, p: 1.1, ca: 13.0, g: 0.4, u: [['unidade', 130]] },
    { n: 'Kiwi', c: 'Frutas', k: 51, p: 1.3, ca: 11.5, g: 0.6, u: [['unidade', 75]] },
    { n: 'Açaí polpa (sem açúcar)', c: 'Frutas', k: 58, p: 0.8, ca: 6.2, g: 3.9, u: [['porção', 100]] },
    { n: 'Coco fresco', c: 'Frutas', k: 406, p: 3.7, ca: 10.4, g: 42.0, u: [['pedaço', 30]] },
    { n: 'Tangerina', c: 'Frutas', k: 58, p: 0.8, ca: 13.0, g: 0.1, u: [['unidade', 120]] },
    { n: 'Ameixa', c: 'Frutas', k: 53, p: 0.8, ca: 13.9, g: 0.1, u: [['unidade', 60]] },
    { n: 'Suco de laranja natural', c: 'Frutas', k: 37, p: 0.7, ca: 8.7, g: 0.1, ml: true, u: [['copo', 200]] },

    // ─── Verduras e legumes ────────────────────────────────────────────────
    { n: 'Alface', c: 'Verduras', k: 15, p: 1.3, ca: 2.4, g: 0.2, u: [['folha', 10], ['prato', 60]] },
    { n: 'Tomate', c: 'Verduras', k: 15, p: 1.1, ca: 3.1, g: 0.2, u: [['unidade', 90], ['fatia', 20]] },
    { n: 'Cenoura crua', c: 'Verduras', k: 34, p: 1.3, ca: 7.7, g: 0.2, u: [['unidade', 80], ['colher de sopa', 20]] },
    { n: 'Brócolis cozido', c: 'Verduras', k: 25, p: 2.1, ca: 4.4, g: 0.5, u: [['porção', 80]] },
    { n: 'Couve refogada', c: 'Verduras', k: 90, p: 1.7, ca: 4.5, g: 7.7, u: [['porção', 60]] },
    { n: 'Abobrinha cozida', c: 'Verduras', k: 19, p: 1.1, ca: 2.9, g: 0.2, u: [['porção', 80]] },
    { n: 'Berinjela cozida', c: 'Verduras', k: 19, p: 0.7, ca: 4.4, g: 0.1, u: [['porção', 80]] },
    { n: 'Chuchu cozido', c: 'Verduras', k: 19, p: 0.4, ca: 4.8, g: 0.1, u: [['porção', 80]] },
    { n: 'Pepino', c: 'Verduras', k: 10, p: 0.9, ca: 2.0, g: 0, u: [['unidade', 130], ['fatia', 10]] },
    { n: 'Cebola', c: 'Verduras', k: 39, p: 1.7, ca: 8.9, g: 0.1, u: [['unidade', 80]] },
    { n: 'Beterraba cozida', c: 'Verduras', k: 32, p: 1.3, ca: 7.2, g: 0.1, u: [['porção', 80]] },
    { n: 'Repolho', c: 'Verduras', k: 25, p: 1.9, ca: 5.8, g: 0.1, u: [['porção', 60]] },
    { n: 'Espinafre refogado', c: 'Verduras', k: 30, p: 3.0, ca: 4.0, g: 0.5, u: [['porção', 60]] },
    { n: 'Abóbora cozida', c: 'Verduras', k: 48, p: 1.0, ca: 12.0, g: 0.1, u: [['porção', 80]] },
    { n: 'Pimentão', c: 'Verduras', k: 21, p: 1.1, ca: 4.9, g: 0.2, u: [['unidade', 100]] },
    { n: 'Rúcula', c: 'Verduras', k: 25, p: 1.9, ca: 4.3, g: 0.3, u: [['prato', 50]] },

    // ─── Oleaginosas, óleos e sementes ─────────────────────────────────────
    { n: 'Castanha de caju', c: 'Oleaginosas', k: 570, p: 18.5, ca: 29.1, g: 46.3, u: [['unidade', 5], ['punhado', 30]] },
    { n: 'Castanha-do-pará', c: 'Oleaginosas', k: 643, p: 14.5, ca: 15.1, g: 63.5, u: [['unidade', 5]] },
    { n: 'Amendoim torrado', c: 'Oleaginosas', k: 544, p: 27.2, ca: 20.3, g: 43.9, u: [['punhado', 30]] },
    { n: 'Amêndoas', c: 'Oleaginosas', k: 581, p: 21.6, ca: 19.5, g: 47.3, u: [['unidade', 1.2], ['punhado', 30]] },
    { n: 'Nozes', c: 'Oleaginosas', k: 620, p: 14.0, ca: 18.4, g: 59.4, u: [['unidade', 5]] },
    { n: 'Pasta de amendoim', c: 'Oleaginosas', k: 588, p: 25.0, ca: 20.0, g: 50.0, u: [['colher de sopa', 15]] },
    { n: 'Azeite de oliva', c: 'Oleaginosas', k: 884, p: 0, ca: 0, g: 100.0, ml: true, u: [['colher de sopa', 13], ['fio', 5]] },
    { n: 'Óleo de soja', c: 'Oleaginosas', k: 884, p: 0, ca: 0, g: 100.0, ml: true, u: [['colher de sopa', 13]] },
    { n: 'Chia', c: 'Oleaginosas', k: 486, p: 16.5, ca: 42.1, g: 30.7, u: [['colher de sopa', 12]] },
    { n: 'Linhaça', c: 'Oleaginosas', k: 495, p: 14.1, ca: 43.3, g: 32.3, u: [['colher de sopa', 10]] },

    // ─── Bebidas ───────────────────────────────────────────────────────────
    { n: 'Água', c: 'Bebidas', k: 0, p: 0, ca: 0, g: 0, ml: true, u: [['copo', 200], ['garrafa', 500]] },
    { n: 'Café sem açúcar', c: 'Bebidas', k: 2, p: 0.1, ca: 0.3, g: 0, ml: true, u: [['xícara', 50], ['caneca', 200]] },
    { n: 'Café com leite', c: 'Bebidas', k: 40, p: 2.0, ca: 3.5, g: 2.0, ml: true, u: [['xícara', 200]] },
    { n: 'Refrigerante cola', c: 'Bebidas', k: 42, p: 0, ca: 10.6, g: 0, ml: true, u: [['lata', 350], ['copo', 250]] },
    { n: 'Refrigerante zero', c: 'Bebidas', k: 0.3, p: 0, ca: 0.1, g: 0, ml: true, u: [['lata', 350], ['copo', 250]] },
    { n: 'Cerveja', c: 'Bebidas', k: 43, p: 0.5, ca: 3.6, g: 0, alc: 3.9, ml: true, u: [['lata', 350], ['long neck', 355]] },
    { n: 'Suco de caixinha', c: 'Bebidas', k: 46, p: 0.2, ca: 11.5, g: 0, ml: true, u: [['copo', 200], ['caixinha', 200]] },
    { n: 'Chá sem açúcar', c: 'Bebidas', k: 1, p: 0, ca: 0.2, g: 0, ml: true, u: [['xícara', 200]] },
    { n: 'Vinho tinto', c: 'Bebidas', k: 83, p: 0.1, ca: 2.6, g: 0, alc: 10.3, ml: true, u: [['taça', 150]] },
    { n: 'Água de coco', c: 'Bebidas', k: 22, p: 0.3, ca: 5.3, g: 0, ml: true, u: [['copo', 200], ['caixinha', 200]] },

    // ─── Doces e lanches ───────────────────────────────────────────────────
    { n: 'Chocolate ao leite', c: 'Doces', k: 540, p: 7.0, ca: 59.0, g: 30.0, u: [['barra', 25], ['quadrado', 6]] },
    { n: 'Chocolate 70%', c: 'Doces', k: 570, p: 8.0, ca: 45.0, g: 40.0, u: [['quadrado', 10]] },
    { n: 'Sorvete de creme', c: 'Doces', k: 207, p: 3.5, ca: 23.0, g: 11.0, u: [['bola', 60]] },
    { n: 'Brigadeiro', c: 'Doces', k: 390, p: 4.0, ca: 55.0, g: 17.0, u: [['unidade', 20]] },
    { n: 'Pudim de leite', c: 'Doces', k: 235, p: 6.0, ca: 37.0, g: 7.0, u: [['fatia', 100]] },
    { n: 'Açúcar refinado', c: 'Doces', k: 387, p: 0, ca: 99.9, g: 0, u: [['colher de chá', 5], ['colher de sopa', 12]] },
    { n: 'Mel', c: 'Doces', k: 309, p: 0.4, ca: 84.0, g: 0, u: [['colher de sopa', 20]] },
    { n: 'Pizza mussarela', c: 'Doces', k: 266, p: 11.0, ca: 30.0, g: 11.0, u: [['fatia', 100]] },
    { n: 'Coxinha', c: 'Doces', k: 300, p: 8.0, ca: 30.0, g: 16.0, u: [['unidade', 80]] },
    { n: 'Pastel de carne frito', c: 'Doces', k: 330, p: 9.0, ca: 30.0, g: 19.0, u: [['unidade', 80]] },
    { n: 'X-burger', c: 'Doces', k: 270, p: 13.0, ca: 25.0, g: 13.0, u: [['unidade', 180]] },
    { n: 'Batata chips', c: 'Doces', k: 545, p: 5.6, ca: 51.0, g: 35.0, u: [['pacote', 50]] },
    { n: 'Salgadinho de milho', c: 'Doces', k: 500, p: 5.0, ca: 60.0, g: 26.0, u: [['pacote', 50]] },

    // ─── Suplementos ───────────────────────────────────────────────────────
    { n: 'Whey protein concentrado', c: 'Suplementos', k: 380, p: 75.0, ca: 8.0, g: 5.0, u: [['scoop', 30]] },
    { n: 'Whey protein isolado', c: 'Suplementos', k: 370, p: 88.0, ca: 3.0, g: 1.0, u: [['scoop', 30]] },
    { n: 'Albumina', c: 'Suplementos', k: 375, p: 82.0, ca: 4.0, g: 0.5, u: [['colher de sopa', 15]] },
    { n: 'Barra de proteína', c: 'Suplementos', k: 350, p: 30.0, ca: 35.0, g: 9.0, u: [['unidade', 50]] },
    { n: 'Maltodextrina', c: 'Suplementos', k: 380, p: 0, ca: 95.0, g: 0, u: [['scoop', 30]] },
    { n: 'Creatina', c: 'Suplementos', k: 0, p: 0, ca: 0, g: 0, u: [['colher medida', 5]] },

    // ─── Preparações prontas ───────────────────────────────────────────────
    { n: 'Prato feito (arroz, feijão, bife, salada)', c: 'Preparações', k: 130, p: 8.0, ca: 15.0, g: 4.0, u: [['prato', 450]] },
    { n: 'Strogonoff de frango', c: 'Preparações', k: 165, p: 12.0, ca: 6.0, g: 10.0, u: [['concha', 120]] },
    { n: 'Lasanha', c: 'Preparações', k: 180, p: 9.0, ca: 17.0, g: 8.0, u: [['pedaço', 200]] },
    { n: 'Feijoada', c: 'Preparações', k: 180, p: 12.0, ca: 10.0, g: 10.0, u: [['concha', 150]] },
    { n: 'Sopa de legumes', c: 'Preparações', k: 45, p: 2.0, ca: 7.0, g: 1.0, u: [['prato', 300]] },
    { n: 'Salada de folhas com azeite', c: 'Preparações', k: 45, p: 1.2, ca: 3.0, g: 3.5, u: [['prato', 100]] },
    { n: 'Omelete de queijo', c: 'Preparações', k: 220, p: 15.0, ca: 2.0, g: 17.0, u: [['unidade', 120]] },
    { n: 'Panqueca de carne', c: 'Preparações', k: 200, p: 10.0, ca: 20.0, g: 9.0, u: [['unidade', 100]] },
    { n: 'Escondidinho de carne', c: 'Preparações', k: 160, p: 9.0, ca: 15.0, g: 7.0, u: [['porção', 250]] },
    { n: 'Vitamina de banana com leite', c: 'Preparações', k: 85, p: 3.0, ca: 14.0, g: 2.0, ml: true, u: [['copo', 300]] },
    { n: 'Sanduíche natural', c: 'Preparações', k: 200, p: 10.0, ca: 24.0, g: 7.0, u: [['unidade', 150]] }
  ];
});
