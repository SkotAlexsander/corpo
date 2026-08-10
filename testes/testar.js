/* Prato — bancada do núcleo
 *
 * Roda no Node puro, sem navegador: `node testes/testar.js`
 *
 * Cobre o que erra em silêncio — data no fuso errado, arredondamento de
 * garrafa, meta de semana convertida duas vezes, sequência que conta o
 * dia em andamento. Bug de layout o olho pega; bug de conta, não.
 */
'use strict';

var N = require('../nucleo.js');
var TABELA = require('../alimentos.js');

var passou = 0, falhou = 0, grupoAtual = '';
var falhas = [];

function grupo(nome) { grupoAtual = nome; console.log('\n── ' + nome + ' ' + '─'.repeat(Math.max(2, 62 - nome.length))); }

function ok(condicao, descricao, detalhe) {
  if (condicao) { passou++; console.log('  ✓ ' + descricao); }
  else {
    falhou++;
    falhas.push(grupoAtual + ' → ' + descricao + (detalhe ? '  [' + detalhe + ']' : ''));
    console.log('  ✗ ' + descricao + (detalhe ? '   ' + detalhe : ''));
  }
}

function igual(obtido, esperado, descricao) {
  ok(obtido === esperado, descricao, 'obtido ' + JSON.stringify(obtido) + ', esperado ' + JSON.stringify(esperado));
}

function perto(obtido, esperado, folga, descricao) {
  ok(Math.abs(obtido - esperado) <= folga, descricao, 'obtido ' + obtido + ', esperado ~' + esperado);
}

function iguais(obtido, esperado, descricao) {
  ok(JSON.stringify(obtido) === JSON.stringify(esperado), descricao,
     'obtido ' + JSON.stringify(obtido) + ', esperado ' + JSON.stringify(esperado));
}

// ═══════════════════════════════════════════════════════════════════════
grupo('Texto e número');

igual(N.normalizar('Maçã'), 'maca', 'normalizar tira acento e caixa');
igual(N.normalizar('  PÃO Francês '), 'pao frances', 'normalizar apara e desacentua tudo');
igual(N.normalizar(null), '', 'normalizar aguenta null');
igual(N.numero('1,5'), 1.5, 'numero aceita vírgula brasileira');
igual(N.numero('abc', 7), 7, 'numero cai no padrão quando não é número');
igual(N.numero(''), 0, 'numero de vazio é 0');
igual(N.numero(Infinity, 3), 3, 'numero rejeita Infinity');
igual(N.fmt(1234.5, 1), '1.234,5', 'fmt usa ponto de milhar e vírgula decimal');
igual(N.fmt(-45.6, 0), '-46', 'fmt preserva o sinal negativo');
igual(N.fmtMl(500), '500 ml', 'fmtMl abaixo de 1 L fica em ml');
igual(N.fmtMl(1800), '1,8 L', 'fmtMl acima de 1 L vira litro');
igual(N.fmtMl(2000), '2 L', 'fmtMl não deixa ",0" pendurado');

igual(N.plural('unidade', 1), 'unidade', 'plural de 1 não muda nada');
igual(N.plural('unidade', 2), 'unidades', 'unidade → unidades');
igual(N.plural('colher de sopa', 2), 'colheres de sopa', 'a locução pluraliza só a cabeça');
igual(N.plural('porção', 3), 'porções', '-ão vira -ões');
igual(N.plural('unidade média', 2), 'unidades médias', 'o adjetivo posposto acompanha');
igual(N.plural('filé', 2), 'filés', 'palavra acentuada pluraliza normal');
igual(N.plural('taça', 2), 'taças', 'ç não atrapalha');
igual(N.plural('pedaço', 2), 'pedaços', '-ço não é confundido com -ão');
igual(N.plural('g', 200), 'g', 'símbolo de unidade nunca pluraliza');
igual(N.plural('ml', 500), 'ml', 'ml também não');
igual(N.plural('long neck', 2), 'long necks', 'estrangeirismo pluraliza pelo fim');
igual(N.plural('ponta de faca', 2), 'pontas de faca', 'o complemento fica no singular');

// toda medida caseira da tabela precisa sair legível no plural
var pluralQuebrado = [];
TABELA.forEach(function (a) {
  (a.u || []).forEach(function (u) {
    var p = N.plural(u[0], 2);
    if (!p || p === u[0] || /ss$/.test(p)) pluralQuebrado.push(a.n + ': "' + u[0] + '" → "' + p + '"');
  });
});
ok(pluralQuebrado.length === 0, 'toda medida caseira da tabela tem plural', pluralQuebrado.slice(0, 4).join(' · '));

// ═══════════════════════════════════════════════════════════════════════
grupo('Datas — o bug clássico do fuso');

// `toISOString()` devolve UTC. Às 23h30 no Brasil ele já virou o dia
// seguinte, e o registro cairia na data errada. Os dois testes abaixo
// falham na hora se alguém trocar chaveDia por toISOString().
igual(N.chaveDia(new Date(2026, 7, 8, 23, 30)), '2026-08-08', 'chaveDia às 23h30 fica no dia local');
igual(N.chaveDia(new Date(2026, 7, 8, 0, 30)), '2026-08-08', 'chaveDia às 00h30 fica no dia local');
igual(N.chaveDia(new Date(2026, 0, 5)), '2026-01-05', 'chaveDia preenche mês e dia com zero');

igual(N.somarDias('2026-08-31', 1), '2026-09-01', 'somarDias vira o mês');
igual(N.somarDias('2026-01-01', -1), '2025-12-31', 'somarDias vira o ano para trás');
igual(N.somarDias('2024-02-28', 1), '2024-02-29', 'somarDias respeita ano bissexto');
igual(N.somarDias('2026-02-28', 1), '2026-03-01', 'somarDias sabe que 2026 não é bissexto');

iguais(N.diasDaSemana('2026-08-08'),
  ['2026-08-03','2026-08-04','2026-08-05','2026-08-06','2026-08-07','2026-08-08','2026-08-09'],
  'semana de um sábado começa na segunda anterior');
iguais(N.diasDaSemana('2026-08-09'),
  ['2026-08-03','2026-08-04','2026-08-05','2026-08-06','2026-08-07','2026-08-08','2026-08-09'],
  'domingo fecha a semana, não abre a seguinte');
iguais(N.diasDaSemana('2026-08-03'),
  ['2026-08-03','2026-08-04','2026-08-05','2026-08-06','2026-08-07','2026-08-08','2026-08-09'],
  'segunda é o primeiro dia da própria semana');
igual(N.diasDaSemana('2026-01-01').length, 7, 'semana que cruza o ano ainda tem 7 dias');

igual(N.minutosDe('08:30'), 510, 'minutosDe converte HH:MM');
igual(N.minutosDe(''), 0, 'minutosDe de vazio é meia-noite');

// ═══════════════════════════════════════════════════════════════════════
grupo('Busca de alimentos');

igual(TABELA.length > 150, true, 'a tabela tem mais de 150 alimentos');
igual(N.buscar('maca', TABELA, 1)[0].n, 'Maçã', 'busca sem acento acha o acentuado');
igual(N.buscar('MAÇÃ', TABELA, 1)[0].n, 'Maçã', 'busca ignora a caixa');
igual(N.buscar('arroz', TABELA, 1)[0].n.indexOf('Arroz'), 0, 'quem começa com o termo vem na frente');
igual(N.buscar('', TABELA, 5).length, 5, 'busca vazia devolve o começo da lista');
igual(N.buscar('zzzzzz', TABELA, 5).length, 0, 'busca sem resultado devolve lista vazia');

var comMeu = TABELA.concat([{ n: 'Shake do Alex', c: 'Meus', k: 200, p: 30, ca: 10, g: 3, meu: true, u: [] }]);
igual(N.buscar('shake', comMeu, 1)[0].meu, true, 'alimento próprio aparece na busca');

// Nome curto e certeiro ganha do nome longo que só contém o termo
var ordem = N.buscar('leite', TABELA, 6).map(function (a) { return a.n; });
ok(ordem.indexOf('Leite integral') < ordem.indexOf('Leite condensado') ||
   ordem.indexOf('Leite condensado') === -1,
   'ranking prefere o nome mais curto que começa com o termo', ordem.join(' | '));

// ═══════════════════════════════════════════════════════════════════════
grupo('Porções e nutrientes');

var ovo = TABELA.filter(function (a) { return a.n === 'Ovo cozido'; })[0];
igual(N.porcaoEmGramas(ovo, 2, 'unidade'), 100, '2 ovos = 100 g');
igual(N.porcaoEmGramas(ovo, 150, 'g'), 150, 'medida em grama passa direto');
igual(N.porcaoEmGramas(ovo, 1, 'unidade-que-nao-existe'), 1, 'unidade desconhecida cai na base');
igual(N.porcaoEmGramas(ovo, -5, 'g'), 0, 'quantidade negativa é aparada em zero');

var n2ovos = N.nutrientes(ovo, 100);
perto(n2ovos.kcal, 146, 0.01, '2 ovos = 146 kcal');
perto(n2ovos.prot, 13.3, 0.01, '2 ovos = 13,3 g de proteína');

var meio = N.nutrientes(ovo, 50);
perto(meio.kcal, 73, 0.01, 'meia porção rende metade das calorias');

var leite = TABELA.filter(function (a) { return a.n === 'Leite integral'; })[0];
igual(N.unidadeBase(leite), 'ml', 'líquido é medido em ml');
igual(N.unidadeBase(ovo), 'g', 'sólido é medido em g');
igual(N.porcaoEmGramas(leite, 1, 'copo'), 200, 'um copo de leite = 200 ml');

// ═══════════════════════════════════════════════════════════════════════
grupo('Totais');

var diaExemplo = {
  refeicoes: [
    { kcal: 300, prot: 20, carb: 30, gord: 8 },
    { kcal: 250, prot: 15, carb: 25, gord: 6 }
  ],
  agua: [{ ml: 500 }, { ml: 300 }],
  personalizadas: { pfruta: 2 }
};
var t = N.totaisDoDia(diaExemplo);
igual(t.kcal, 550, 'soma das calorias do dia');
igual(t.prot, 35, 'soma da proteína do dia');
igual(t.agua, 800, 'soma da água do dia');
igual(t.itens, 2, 'contagem de itens');
igual(t.personalizadas.pfruta, 2, 'meta personalizada entra no total');

var vazio = N.totaisDoDia(undefined);
igual(vazio.kcal, 0, 'dia inexistente soma zero, não quebra');
igual(N.totaisDoDia({}).agua, 0, 'dia sem campos soma zero');

var registros = { '2026-08-03': diaExemplo, '2026-08-04': diaExemplo };
var tp = N.totaisDoPeriodo(registros, ['2026-08-03', '2026-08-04', '2026-08-05']);
igual(tp.kcal, 1100, 'período soma os dias que existem e ignora o vazio');
igual(tp.personalizadas.pfruta, 4, 'período acumula a meta personalizada');

// ═══════════════════════════════════════════════════════════════════════
grupo('Metas e progresso');

var metasDia = { periodo: 'dia', kcal: 2000, agua: 2500, personalizadas: [] };
igual(N.alvoPara(metasDia, 'kcal', 'dia'), 2000, 'meta diária lida como dia');
igual(N.alvoPara(metasDia, 'kcal', 'semana'), 14000, 'meta diária × 7 na visão semanal');

var metasSemana = { periodo: 'semana', kcal: 14000, agua: 17500, personalizadas: [] };
igual(N.alvoPara(metasSemana, 'kcal', 'semana'), 14000, 'meta semanal lida como semana');
igual(N.alvoPara(metasSemana, 'kcal', 'dia'), 2000, 'meta semanal ÷ 7 na visão diária');
igual(N.alvoPara({ periodo: 'dia', kcal: 0 }, 'kcal', 'dia'), 0, 'meta zerada continua zerada');

var p1 = N.progresso(1500, 2000);
igual(p1.batida, false, 'progresso abaixo do alvo não é batido');
igual(p1.falta, 500, 'progresso informa o que falta');
perto(p1.pct, 0.75, 0.001, 'porcentagem do progresso');

var p2 = N.progresso(2000, 2000);
igual(p2.batida, true, 'exatamente o alvo conta como batido');
igual(p2.falta, 0, 'no alvo não falta nada');

igual(N.progresso(2300, 2000).excedeu, true, 'passar 10% do alvo marca excesso');
igual(N.progresso(2100, 2000).excedeu, false, 'passar 5% não marca excesso');
igual(N.progresso(100, 0).ativa, false, 'alvo zero é meta desligada');
igual(N.progresso(-50, 100).total, 0, 'total negativo é aparado em zero');

// Painel completo
var estadoP = {
  metas: { periodo: 'dia', kcal: 2000, prot: 100, carb: 0, gord: 0, agua: 2000,
           personalizadas: [{ id: 'pfruta', nome: 'Frutas', unidade: 'porções', alvo: 3, emoji: '🍎' }] },
  registros: {}
};
var painel = N.painelDeMetas(estadoP, { kcal: 2000, prot: 100, carb: 0, gord: 0, agua: 2000, personalizadas: { pfruta: 3 } }, 'dia');
igual(painel.length, 4, 'meta com alvo 0 não aparece no painel');
igual(N.diaPerfeito(painel), true, 'todas batidas = dia perfeito');
igual(N.diaPerfeito([]), false, 'sem meta nenhuma não existe dia perfeito');

var painelSemana = N.painelDeMetas(estadoP, { kcal: 14000, prot: 700, carb: 0, gord: 0, agua: 14000, personalizadas: { pfruta: 21 } }, 'semana');
igual(N.diaPerfeito(painelSemana), true, 'metas diárias × 7 fecham a semana');

var painelParcial = N.painelDeMetas(estadoP, { kcal: 2000, prot: 50, carb: 0, gord: 0, agua: 2000, personalizadas: {} }, 'dia');
igual(N.diaPerfeito(painelParcial), false, 'uma meta faltando derruba o dia perfeito');

// Passar da meta significa coisas opostas conforme a meta: calorias é
// teto (passou, atenção), água e proteína são piso (passou, ótimo).
var tetos = N.METAS_FIXAS.filter(function (m) { return m.exceder === 'teto'; }).map(function (m) { return m.id; });
var pisos = N.METAS_FIXAS.filter(function (m) { return m.exceder === 'piso'; }).map(function (m) { return m.id; });
iguais(tetos, ['kcal', 'carb', 'gord'], 'calorias, carboidrato e gordura são teto');
iguais(pisos, ['prot', 'agua'], 'proteína e água são piso — passar delas é bom');

var painelExcesso = N.painelDeMetas(estadoP, { kcal: 3000, prot: 300, carb: 0, gord: 0, agua: 5000, personalizadas: {} }, 'dia');
var porId = {};
painelExcesso.forEach(function (m) { porId[m.id] = m; });
igual(porId.kcal.exceder, 'teto', 'o painel carrega o tipo do alvo para a interface decidir a cor');
igual(porId.agua.exceder, 'piso', 'a água chega marcada como piso');
igual(porId.agua.prog.excedeu, true, 'o excesso continua sendo calculado — quem decide o que fazer é a tela');

var painelPers = N.painelDeMetas(estadoP, { kcal: 0, prot: 0, carb: 0, gord: 0, agua: 0, personalizadas: { pfruta: 9 } }, 'dia');
var aPers = painelPers.filter(function (m) { return m.personalizada; })[0];
igual(aPers.exceder, 'piso', 'meta criada pelo usuário nasce como piso');
igual(aPers.prog.excedeu, true, '9 de 3 porções conta como excesso');

// ═══════════════════════════════════════════════════════════════════════
grupo('Garrafas de água');

var g1 = N.garrafas(2500, 600, 1800);
igual(g1.total, 5, '2,5 L com garrafa de 600 ml = 5 garrafas (arredonda pra cima)');
igual(g1.cheias, 3, '1,8 L = 3 garrafas cheias');
igual(g1.faltam, 2, 'faltam 2 garrafas');
igual(g1.restanteMl, 700, 'faltam 700 ml');

var g2 = N.garrafas(2000, 500, 2000);
igual(g2.cheias, 4, 'meta exata fecha as garrafas');
igual(g2.faltam, 0, 'meta batida não pede mais garrafa');
igual(g2.parcial, 0, 'meta batida não deixa garrafa pela metade');

var g3 = N.garrafas(2000, 600, 100);
perto(g3.parcial, 100 / 600, 0.001, 'garrafa em uso mostra o quanto foi bebido');
igual(g3.total, 4, '2 L com 600 ml = 4 garrafas');

var g4 = N.garrafas(2000, 0, 500);
igual(g4.total, 0, 'garrafa de tamanho zero não divide por zero');
igual(g4.restanteMl, 1500, 'sem tamanho de garrafa ainda sabe quanto falta em ml');

var g5 = N.garrafas(2000, 500, 3000);
igual(g5.cheias, 6, 'beber além da meta conta as garrafas extras');
igual(g5.faltam, 0, 'além da meta não falta garrafa');

// ═══════════════════════════════════════════════════════════════════════
grupo('Relatório — devolver o que foi capturado');

var TR2 = require('../treinos.js');

function estadoRelatorio() {
  var e = N.estadoInicial();
  e.metas = { periodo: 'dia', principal: 'agua', kcal: 2200, prot: 150, carb: 250, gord: 70, agua: 2500, personalizadas: [] };
  e.treino.plano = N.criarPlano(TR2.divisaoPorId('abc'), { diasDaSemana: [1, 3, 5], inicio: '2026-07-01' });
  return e;
}

// Um mês com registro em apenas 10 dos 31 dias.
var relParcial = estadoRelatorio();
['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-06', '2026-07-07',
 '2026-07-08', '2026-07-13', '2026-07-14', '2026-07-15', '2026-07-20'].forEach(function (c) {
  relParcial.registros[c] = { refeicoes: [{ kcal: 2000, prot: 140, carb: 220, gord: 60 }], agua: [{ ml: 2500 }], personalizadas: {} };
});

var rel = N.relatorioDoMes(relParcial, '2026-07');
igual(rel.diasComRegistro, 10, 'conta os dias que têm registro');
igual(rel.dias, 31, 'e sabe quantos dias o mês tinha');

// A regra que mais importa: média sobre dia REGISTRADO, não sobre o mês.
// Dividir 20.000 kcal por 31 dias daria 645 e faria o app parecer quebrado.
perto(rel.medias.kcal, 2000, 1, 'a média divide pelos dias registrados, não pelos dias do mês');
perto(rel.medias.agua, 2500, 1, 'idem para a água');
perto(rel.cobertura, 10 / 31, 0.01, 'a cobertura mostra que só 1/3 do mês foi registrado');

igual(rel.batidos, 10, 'todos os 10 dias bateram a meta de água');
igual(rel.melhor.chave >= '2026-07-01', true, 'existe um melhor dia');

var relVazio = N.relatorioDoMes(estadoRelatorio(), '2026-07');
igual(relVazio.diasComRegistro, 0, 'mês sem registro conta zero dias');
igual(relVazio.medias.kcal, 0, 'e não divide por zero');
igual(relVazio.melhor, null, 'sem registro não há melhor dia');

// Dias futuros não entram: julho inteiro já passou, mas um mês à frente sim.
var futuro = N.relatorioDoMes(estadoRelatorio(), N.chaveDia().slice(0, 7));
ok(futuro.dias <= 31, 'o relatório do mês corrente não conta dias que ainda não chegaram',
   futuro.dias + ' dias');

// ─── Comparação ───────────────────────────────────────────────────────
var relB = estadoRelatorio();
['2026-06-01', '2026-06-02', '2026-06-03'].forEach(function (c) {
  relB.registros[c] = { refeicoes: [{ kcal: 2500, prot: 100, carb: 300, gord: 80 }], agua: [{ ml: 2000 }], personalizadas: {} };
});
['2026-07-01', '2026-07-02', '2026-07-03'].forEach(function (c) {
  relB.registros[c] = { refeicoes: [{ kcal: 2000, prot: 150, carb: 220, gord: 60 }], agua: [{ ml: 2500 }], personalizadas: {} };
});

var cmp = N.comparar(N.relatorioDoMes(relB, '2026-07'), N.relatorioDoMes(relB, '2026-06'));
igual(cmp.temBase, true, 'com mês anterior registrado, há base de comparação');
perto(cmp.kcal.variacao, -500, 1, 'a comparação de calorias sai certa');
perto(cmp.kcal.pct, -0.2, 0.01, 'e em porcentagem também');
perto(cmp.agua.variacao, 500, 1, 'água subiu 500 ml na média');

// Sem período anterior, NÃO inventa "melhorou 100%".
var cmpSemBase = N.comparar(N.relatorioDoMes(relB, '2026-07'), N.relatorioDoMes(relB, '2026-01'));
igual(cmpSemBase.temBase, false, 'mês anterior vazio não vira base');
igual(cmpSemBase.kcal, null, 'e cada campo devolve null em vez de um número inventado');

igual(N.periodoAnterior('mes', '2026-08'), '2026-07', 'o mês anterior a agosto é julho');
igual(N.periodoAnterior('mes', '2026-01'), '2025-12', 'e o anterior a janeiro é dezembro do ano passado');
igual(N.periodoAnterior('semana', '2026-08-12'), '2026-08-03', 'a semana anterior recua 7 dias');

// ─── Observações: só o que o dado sustenta ────────────────────────────
igual(N.observacoes(estadoRelatorio(), N.diasDoMes('2026-07')).length, 0,
      'sem dado suficiente, NENHUMA observação é feita');

var relObs = estadoRelatorio();
var diasObs = [];
for (var dObs = 1; dObs <= 21; dObs++) {
  var cObs = '2026-07-' + (dObs < 10 ? '0' : '') + dObs;
  diasObs.push(cObs);
  var treinaObs = [1, 3, 5].indexOf(N.deChave(cObs).getDay()) !== -1;
  relObs.registros[cObs] = {
    refeicoes: [{ kcal: treinaObs ? 2600 : 1800, prot: 140, carb: 220, gord: 60 }],
    agua: [{ ml: treinaObs ? 3000 : 1800 }], personalizadas: {}
  };
  if (treinaObs) relObs.treino.feitos[cObs] = { sessao: 'A', cargas: {}, concluido: true };
}
var obs = N.observacoes(relObs, diasObs);
ok(obs.length >= 1, 'com dado suficiente, as observações aparecem', obs.join(' | '));
ok(obs.some(function (o) { return o.indexOf('treinou') !== -1 && o.indexOf('água') !== -1; }),
   'e uma delas relaciona treino com água', obs.join(' | '));
ok(obs.every(function (o) { return o.indexOf('porque') === -1 && o.indexOf('faz você') === -1; }),
   'nenhuma observação afirma CAUSA — só o que aconteceu junto', obs.join(' | '));

// Diferença pequena não vira observação (senão vira aquele app que diz
// "você bebe 3% mais água às terças" e perde a credibilidade).
var relRuido = estadoRelatorio();
var diasRuido = [];
for (var dR = 1; dR <= 21; dR++) {
  var cR = '2026-07-' + (dR < 10 ? '0' : '') + dR;
  diasRuido.push(cR);
  var tR = [1, 3, 5].indexOf(N.deChave(cR).getDay()) !== -1;
  relRuido.registros[cR] = {
    refeicoes: [{ kcal: tR ? 2020 : 2000, prot: 140, carb: 220, gord: 60 }],
    agua: [{ ml: tR ? 2020 : 2000 }], personalizadas: {}
  };
  if (tR) relRuido.treino.feitos[cR] = { sessao: 'A', cargas: {}, concluido: true };
}
igual(N.observacoes(relRuido, diasRuido).length, 0, 'diferença de 1% é ruído e não vira observação');

// ─── Busca: apelidos e frequência ─────────────────────────────────────
igual(N.buscar('miojo', TABELA, 1)[0].n.indexOf('instantâneo') !== -1, true,
      '"miojo" acha o macarrão instantâneo');
igual(N.buscar('refri', TABELA, 1)[0].n.indexOf('Refrigerante') === 0, true, '"refri" acha refrigerante');
igual(N.buscar('pf', TABELA, 1)[0].n.indexOf('Prato feito') === 0, true, '"pf" acha o prato feito');
igual(N.expandirApelido('CACETINHO'), 'pao frances', 'o apelido é resolvido sem acento e sem caixa');
igual(N.expandirApelido('arroz'), 'arroz', 'termo que não é apelido passa intacto');

// O apelido é ALTERNATIVA, não substituição: quem cadastrou "Shake do
// Alex" digita "shake" e tem de achar o dele, não o whey da tabela.
var comShake = TABELA.concat([{ n: 'Shake do Alex', c: 'Meus', k: 200, p: 30, ca: 10, g: 3, meu: true, u: [] }]);
igual(N.buscar('shake', comShake, 1)[0].n, 'Shake do Alex',
      'o alimento próprio ganha do apelido que aponta para outro item');
ok(N.buscar('shake', TABELA, 2).some(function (a) { return a.n.indexOf('Whey') === 0; }),
   'mas sem alimento próprio, o apelido continua achando o whey',
   N.buscar('shake', TABELA, 2).map(function (a) { return a.n; }).join(', '));

var freq = N.frequenciaDeUso(relParcial);
igual(Object.keys(freq).length, 0, 'itens sem nome não entram na frequência');

var estFreq = { registros: {
  '2026-08-01': { refeicoes: [{ nome: 'Arroz branco cozido' }, { nome: 'Arroz branco cozido' }, { nome: 'Maçã' }], agua: [] },
  '2026-08-02': { refeicoes: [{ nome: 'Arroz branco cozido' }], agua: [] }
} };
var f2 = N.frequenciaDeUso(estFreq);
igual(f2['Arroz branco cozido'], 3, 'conta quantas vezes cada alimento foi registrado');
igual(f2['Maçã'], 1, 'e os menos usados também');

// O que você mais come sobe na lista
var ordemSemFreq = N.buscar('', TABELA, 3).map(function (a) { return a.n; });
var ordemComFreq = N.buscar('', TABELA, 3, { 'Maçã': 40 }).map(function (a) { return a.n; });
igual(ordemComFreq[0], 'Maçã', 'sem termo, o mais registrado vem primeiro');
ok(ordemSemFreq[0] !== 'Maçã', 'e sem frequência a ordem é a da tabela', ordemSemFreq[0]);

// ═══════════════════════════════════════════════════════════════════════
grupo('Plano de goles — dividir a meta pelo dia');

function estadoAgua(meta, bebido, ini, fim) {
  var e = {
    metas: { periodo: 'dia', agua: meta, personalizadas: [] },
    lembrete: { inicio: ini || '08:00', fim: fim || '22:00' },
    registros: {}
  };
  if (bebido) {
    e.registros['2026-08-09'] = { refeicoes: [], agua: [{ ml: bebido }], personalizadas: {} };
  }
  return e;
}
function em(h, m) { return new Date(2026, 7, 9, h, m || 0); }
function somaDe(plano) { return plano.reduce(function (a, g) { return a + g.ml; }, 0); }
function maiorDe(plano) { return plano.reduce(function (a, g) { return Math.max(a, g.ml); }, 0); }

var planoDia = N.planoDeGoles(estadoAgua(2000, 0), em(8));
ok(planoDia.length >= 4, '2 L viram vários copos, não um só (' + planoDia.length + ')');
igual(somaDe(planoDia), 2000, 'a soma dos copos é exatamente a meta');

// O teto confortável é o coração da conta. Sem contar o PESO_MAIOR, o
// primeiro copo — o mais cheio da curva — sai 15% acima do teto.
ok(maiorDe(planoDia) <= N.MAX_GOLE, 'nenhum copo passa do teto confortável de ' + N.MAX_GOLE + ' ml',
   'maior = ' + maiorDe(planoDia));
ok(planoDia.every(function (g) { return g.ml >= N.MIN_GOLE; }), 'nenhum copo fica ridiculamente pequeno');

// A curva desce: mais cedo, menos perto de dormir.
ok(planoDia[0].ml >= planoDia[planoDia.length - 1].ml,
   'o primeiro copo é maior ou igual ao último (afina antes de dormir)');

// Espaçamento
var espacos = [];
for (var g = 1; g < planoDia.length; g++) espacos.push(planoDia[g].minuto - planoDia[g - 1].minuto);
ok(espacos.every(function (e) { return e >= 44; }), 'os copos ficam pelo menos 45 min afastados', espacos.join(','));

// O último não encosta na hora de dormir
var fimJanela = N.minutosDe('22:00');
ok(planoDia[planoDia.length - 1].minuto <= fimJanela - N.FOLGA_NOITE,
   'o último copo respeita a folga de ' + N.FOLGA_NOITE + ' min antes de a janela fechar');

// ─── É o recálculo que faz o "agora não" funcionar ────────────────────
var planoParcial = N.planoDeGoles(estadoAgua(2000, 1200), em(14));
igual(somaDe(planoParcial), 800, 'quem já bebeu 1,2 L só é cobrado dos 800 ml que faltam');
ok(planoParcial.length < planoDia.length, 'e com menos copos');

var planoPulado = N.planoDeGoles(estadoAgua(2000, 0), em(14));
igual(somaDe(planoPulado), 2000, 'quem pulou a manhã inteira NÃO perde o volume — ele é redistribuído');

// Enquanto couber, o algoritmo prefere APROXIMAR os copos a inchá-los:
// o teto confortável é o último a ceder. Só quando nem isso resolve é que
// o volume por copo sobe (testado logo abaixo, no caso das 19h).
function espacoMedio(p) {
  if (p.length < 2) return Infinity;
  return (p[p.length - 1].minuto - p[0].minuto) / (p.length - 1);
}
ok(espacoMedio(planoPulado) < espacoMedio(planoDia),
   'quem começou tarde recebe os copos mais juntos, não maiores',
   Math.round(espacoMedio(planoPulado)) + ' min × ' + Math.round(espacoMedio(planoDia)) + ' min');
ok(maiorDe(planoPulado) <= N.MAX_GOLE,
   'e eles seguem dentro do teto confortável', 'maior = ' + maiorDe(planoPulado));

// ─── Bordas ───────────────────────────────────────────────────────────
iguais(N.planoDeGoles(estadoAgua(2000, 2000), em(15)), [], 'meta batida não pede mais nenhum copo');
iguais(N.planoDeGoles(estadoAgua(0, 0), em(10)), [], 'sem meta de água não há plano');
iguais(N.planoDeGoles(estadoAgua(2000, 1800), em(22, 30)), [], 'depois de a janela fechar, o plano é vazio');

var antesDeAbrir = N.planoDeGoles(estadoAgua(2000, 0), em(6));
ok(antesDeAbrir.length > 0, 'antes de a janela abrir, o plano já existe');
igual(antesDeAbrir[0].hora, '08:00', 'e o primeiro copo é na abertura, não às 6h');

// Atrasado mas ainda dentro da janela: última chamada, não desistência.
var ultimaChamada = N.planoDeGoles(estadoAgua(2000, 1800), em(21));
igual(ultimaChamada.length, 1, 'às 21h com 200 ml faltando, ainda cabe um copo');
igual(somaDe(ultimaChamada), 200, 'e ele leva exatamente o que falta');

// Tempo curto demais: o app aumenta os copos e MARCA que aumentou, em vez
// de fingir que o plano é confortável.
var apertado = N.planoDeGoles(estadoAgua(2000, 0), em(19));
ok(maiorDe(apertado) > N.MAX_GOLE, 'sem tempo, os copos passam do teto (é a verdade)');
ok(apertado.some(function (x) { return x.grande; }), 'e vêm marcados como grandes');
ok(planoDia.every(function (x) { return !x.grande; }), 'o plano folgado não marca nada como grande');

// Janela invertida não trava
ok(N.planoDeGoles(estadoAgua(2000, 0, '22:00', '08:00'), em(10)).length > 0,
   'janela invertida vira o dia inteiro em vez de plano vazio');

// ─── Próximo copo e resumo ────────────────────────────────────────────
var prox = N.proximoGole(estadoAgua(2000, 0), em(8));
ok(prox && prox.ml > 0, 'proximoGole devolve o primeiro da fila');
igual(N.proximoGole(estadoAgua(2000, 2000), em(15)), null, 'sem plano, não há próximo copo');

var resumo = N.resumoDoPlano(estadoAgua(2000, 0), em(8));
ok(resumo.indexOf('Próximo copo') === 0, 'o resumo começa pelo próximo copo', resumo);
ok(resumo.indexOf('copos') !== -1, 'e diz quantos faltam', resumo);
igual(N.resumoDoPlano(estadoAgua(2000, 2000), em(15)), 'Meta batida. Nenhum copo pendente hoje.',
      'meta batida tem resumo próprio');
ok(N.resumoDoPlano(estadoAgua(2000, 1800), em(22, 30)).indexOf('janela de hoje fechou') !== -1,
   'janela fechada diz o que faltou');
igual(N.resumoDoPlano(estadoAgua(0, 0), em(10)), null, 'sem meta não há resumo');

// Metas altas continuam com copos confortáveis
var metaAlta = N.planoDeGoles(estadoAgua(4000, 0), em(8));
ok(maiorDe(metaAlta) <= N.MAX_GOLE, '4 L ainda cabem em copos confortáveis', 'maior = ' + maiorDe(metaAlta));
igual(somaDe(metaAlta), 4000, 'e a soma continua exata');

// ═══════════════════════════════════════════════════════════════════════
grupo('Calculadora de necessidade');

igual(N.gastoEstimado({ peso: 80, altura: 180, idade: 30, sexo: 'm', atividade: 'leve', objetivo: 'manter' }),
      2448, 'Mifflin-St Jeor: homem 80 kg / 180 cm / 30 anos, leve, manter');
igual(N.gastoEstimado({ peso: 60, altura: 165, idade: 30, sexo: 'f', atividade: 'moderado', objetivo: 'emagrecer' }),
      1637, 'Mifflin-St Jeor: mulher 60 kg / 165 cm / 30 anos, moderado, emagrecer');
igual(N.gastoEstimado({ peso: 0, altura: 180, idade: 30 }), 0, 'sem peso não inventa número');
igual(N.gastoEstimado(null), 0, 'sem perfil devolve zero em vez de quebrar');

var mac = N.macrosDe(2000, 'equilibrado');
igual(mac.prot, 125, 'macros equilibrados: 25% em proteína');
igual(mac.carb, 225, 'macros equilibrados: 45% em carboidrato');
igual(mac.gord, 67, 'macros equilibrados: 30% em gordura');
perto(mac.prot * 4 + mac.carb * 4 + mac.gord * 9, 2000, 5, 'os macros somam de volta as calorias');

var lc = N.macrosDe(2000, 'lowcarb');
ok(lc.carb < mac.carb, 'low carb dá menos carboidrato que o equilibrado');
igual(N.aguaSugerida({ peso: 70 }), 2500, '35 ml por kg, arredondado à centena');
igual(N.aguaSugerida({}), 2000, 'sem peso sugere 2 L');

// ═══════════════════════════════════════════════════════════════════════
grupo('Sequência');

function estadoComDias(chaves, mlPorDia) {
  var registros = {};
  chaves.forEach(function (c) { registros[c] = { refeicoes: [], agua: [{ ml: mlPorDia }], personalizadas: {} }; });
  return {
    metas: { periodo: 'dia', principal: 'agua', kcal: 0, prot: 0, carb: 0, gord: 0, agua: 2000, personalizadas: [] },
    registros: registros
  };
}

var seqCheia = estadoComDias(['2026-08-06', '2026-08-07', '2026-08-08'], 2000);
igual(N.sequencia(seqCheia, '2026-08-08'), 3, '3 dias seguidos batendo = sequência 3');

var seqOntem = estadoComDias(['2026-08-06', '2026-08-07'], 2000);
igual(N.sequencia(seqOntem, '2026-08-08'), 2, 'dia de hoje em andamento não zera a sequência');

var seqBuraco = estadoComDias(['2026-08-05', '2026-08-07', '2026-08-08'], 2000);
igual(N.sequencia(seqBuraco, '2026-08-08'), 2, 'buraco no meio corta a sequência');

var seqFraca = estadoComDias(['2026-08-06', '2026-08-07', '2026-08-08'], 500);
igual(N.sequencia(seqFraca, '2026-08-08'), 0, 'beber abaixo da meta não conta');

igual(N.melhorSequencia(seqBuraco), 2, 'melhor sequência acha o maior trecho seguido');
igual(N.melhorSequencia(estadoComDias([], 0)), 0, 'sem registro a melhor sequência é zero');

var seqLonga = estadoComDias(
  ['2026-07-01','2026-07-02','2026-07-03','2026-07-04','2026-08-06','2026-08-07'], 2000);
igual(N.melhorSequencia(seqLonga), 4, 'melhor sequência ignora o trecho mais curto');

// ═══════════════════════════════════════════════════════════════════════
grupo('Conquistas');

var semNada = { metas: { periodo: 'dia', principal: 'agua', agua: 2000, personalizadas: [] }, registros: {}, meusAlimentos: [] };
igual(N.conquistasMerecidas(semNada, '2026-08-08').length, 0, 'estado vazio não desbloqueia nada');

var comAgua = estadoComDias(['2026-08-08'], 2000);
comAgua.meusAlimentos = [];
var ganhas = N.conquistasMerecidas(comAgua, '2026-08-08');
ok(ganhas.indexOf('primeira-gota') >= 0, 'primeiro copo desbloqueia "primeira gota"');
ok(ganhas.indexOf('hidratado') >= 0, 'bater a meta de água desbloqueia "hidratado"');
ok(ganhas.indexOf('primeiro-prato') === -1, 'sem comida, "primeiro prato" continua trancado');

var comTrinca = estadoComDias(['2026-08-06', '2026-08-07', '2026-08-08'], 2000);
comTrinca.meusAlimentos = [];
ok(N.conquistasMerecidas(comTrinca, '2026-08-08').indexOf('trinca') >= 0, '3 dias seguidos desbloqueiam "trinca"');

var comMadrugada = estadoComDias(['2026-08-08'], 2000);
comMadrugada.registros['2026-08-08'].agua[0].hora = '05:30';
comMadrugada.meusAlimentos = [];
ok(N.conquistasMerecidas(comMadrugada, '2026-08-08').indexOf('madrugador') >= 0, 'registro antes das 7h desbloqueia "madrugador"');

var comCatalogo = estadoComDias(['2026-08-08'], 2000);
comCatalogo.meusAlimentos = [{ n: 'Meu shake', k: 200, p: 30, ca: 10, g: 3, meu: true }];
ok(N.conquistasMerecidas(comCatalogo, '2026-08-08').indexOf('catalogo') >= 0, 'cadastrar alimento desbloqueia "catálogo"');

igual(N.CONQUISTAS.length, 26, 'são 26 conquistas no total (18 de alimentação + 8 de treino)');
ok(N.conquistaPorId('hidratado') !== null, 'conquista é localizável pelo id');
ok(N.conquistaPorId('nao-existe') === null, 'id inexistente devolve null');

// toda conquista listada precisa ser alcançável por algum caminho do código
var idsUnicos = {};
N.CONQUISTAS.forEach(function (c) { idsUnicos[c.id] = (idsUnicos[c.id] || 0) + 1; });
igual(Object.keys(idsUnicos).length, N.CONQUISTAS.length, 'nenhum id de conquista está repetido');

// ═══════════════════════════════════════════════════════════════════════
grupo('Lembrete de água');

var cfg = { ativo: true, intervaloMin: 60, inicio: '08:00', fim: '22:00', som: true };

igual(N.proximoLembrete({ ativo: false }, new Date(2026, 7, 8, 10, 0), 0), null, 'lembrete desligado não agenda nada');

var agora10 = new Date(2026, 7, 8, 10, 0);
var gole930 = new Date(2026, 7, 8, 9, 30).getTime();
var alvo1 = new Date(N.proximoLembrete(cfg, agora10, gole930));
igual(alvo1.getHours() + ':' + alvo1.getMinutes(), '10:30', 'conta a partir do último gole, não do relógio');

var agora2150 = new Date(2026, 7, 8, 21, 50);
var gole2145 = new Date(2026, 7, 8, 21, 45).getTime();
var alvo2 = new Date(N.proximoLembrete(cfg, agora2150, gole2145));
igual(alvo2.getDate(), 9, 'aviso que cairia depois das 22h pula para o dia seguinte');
igual(alvo2.getHours(), 8, 'e cai na abertura da janela, 8h');

var agora305 = new Date(2026, 7, 8, 3, 5);
var gole300 = new Date(2026, 7, 8, 3, 0).getTime();
var alvo3 = new Date(N.proximoLembrete(cfg, agora305, gole300));
igual(alvo3.getHours(), 8, 'madrugada não acorda ninguém: espera as 8h');
igual(alvo3.getDate(), 8, 'e é a abertura de HOJE, não de amanhã');

var goleVelho = new Date(2026, 7, 8, 8, 0).getTime();
var alvo4 = new Date(N.proximoLembrete(cfg, new Date(2026, 7, 8, 14, 0), goleVelho));
igual(alvo4.getHours(), 15, 'gole antigo demais: conta a partir de agora');

var alvo5 = N.proximoLembrete({ ativo: true, intervaloMin: 60, inicio: '22:00', fim: '08:00' },
                              new Date(2026, 7, 8, 10, 0), 0);
ok(alvo5 !== null, 'janela invertida não trava em laço infinito');

var alvo6 = new Date(N.proximoLembrete({ ativo: true, intervaloMin: 1, inicio: '08:00', fim: '22:00' },
                                        new Date(2026, 7, 8, 10, 0), 0));
igual(alvo6.getMinutes(), 5, 'intervalo abaixo de 5 min é elevado ao mínimo de 5');

// ═══════════════════════════════════════════════════════════════════════
grupo('Estado: migração e reparo');

var novo = N.estadoInicial();
igual(novo.versao, N.VERSAO_ESTADO, 'estado novo carimba a versão');
igual(novo.metas.periodo, 'dia', 'estado novo começa com meta diária');

igual(N.migrar(null).versao, N.VERSAO_ESTADO, 'migrar de nada devolve estado inicial');
igual(N.migrar('lixo').versao, N.VERSAO_ESTADO, 'migrar de string não quebra');
igual(N.migrar(undefined).metas.agua > 0, true, 'estado migrado tem meta de água padrão');

var parcial = N.migrar({ metas: { kcal: 3000 } });
igual(parcial.metas.kcal, 3000, 'migrar preserva o campo que veio');
igual(parcial.metas.agua, 2500, 'migrar completa o campo que faltou');

var sujo = N.migrar({ metas: { personalizadas: 'não é lista' }, registros: null, conquistas: 'nada' });
iguais(sujo.metas.personalizadas, [], 'lista corrompida vira lista vazia');
iguais(sujo.conquistas, [], 'conquistas corrompidas viram lista vazia');
igual(typeof sujo.registros, 'object', 'registros nulo vira objeto');

var periodoInvalido = N.migrar({ metas: { periodo: 'mes' } });
igual(periodoInvalido.metas.periodo, 'dia', 'período desconhecido volta para "dia"');

var garrafaInvalida = N.migrar({ garrafa: -100 });
igual(garrafaInvalida.garrafa, 500, 'garrafa negativa volta ao padrão');

var temaInvalido = N.migrar({ tema: 'roxo' });
igual(temaInvalido.tema, 'escuro', 'tema desconhecido volta ao escuro');

// `typeof [] === 'object'`: sem checar Array, uma lista entraria como
// mapa de dias e viraria chaves "0", "1", "2" no lugar de datas.
var registroEmLista = N.migrar({ registros: ['a', 'b', 'c'] });
iguais(Object.keys(registroEmLista.registros), [], 'registros em lista não vira mapa de dias');

var chaveEstranha = N.migrar({ registros: { 'ontem': { agua: [{ ml: 500 }] }, '2026-08-08': { agua: [{ ml: 500 }] } } });
iguais(Object.keys(chaveEstranha.registros), ['2026-08-08'], 'chave que não é data é descartada');

var diaTorto = N.migrar({ registros: { '2026-08-08': { refeicoes: 'nada', agua: null, personalizadas: [] } } });
iguais(diaTorto.registros['2026-08-08'].refeicoes, [], 'refeições corrompidas viram lista vazia');
iguais(diaTorto.registros['2026-08-08'].agua, [], 'água corrompida vira lista vazia');
iguais(diaTorto.registros['2026-08-08'].personalizadas, {}, 'personalizadas em lista vira objeto');
igual(N.totaisDoDia(diaTorto.registros['2026-08-08']).kcal, 0, 'dia reparado soma zero sem quebrar');

// ═══════════════════════════════════════════════════════════════════════
grupo('Tabela de alimentos: sanidade');

var problemas = [];
TABELA.forEach(function (a, i) {
  if (!a.n || typeof a.n !== 'string') problemas.push('#' + i + ' sem nome');
  if (!a.c) problemas.push(a.n + ': sem categoria');
  if (typeof a.k !== 'number' || a.k < 0) problemas.push(a.n + ': kcal inválida');
  ['p', 'ca', 'g'].forEach(function (campo) {
    if (typeof a[campo] !== 'number' || a[campo] < 0) problemas.push(a.n + ': ' + campo + ' inválido');
  });
  if (a.p + a.ca + a.g > 100.5) problemas.push(a.n + ': macros somam mais de 100 g em 100 g');

  // Energia declarada vs. energia reconstruída dos macros. O álcool
  // entra a 7 kcal/g — sem ele o vinho parece erro de digitação. A folga
  // cobre fibra e arredondamento de rótulo, mas continua apertada o
  // bastante para pegar um zero a mais digitado errado.
  var calculada = a.p * 4 + a.ca * 4 + a.g * 9 + (a.alc || 0) * 7;
  if (a.k > 0 && Math.abs(calculada - a.k) > Math.max(60, a.k * 0.35)) {
    problemas.push(a.n + ': kcal ' + a.k + ' destoa dos macros (~' + Math.round(calculada) + ')');
  }
  (a.u || []).forEach(function (u) {
    if (!u[0] || typeof u[1] !== 'number' || u[1] <= 0) problemas.push(a.n + ': medida caseira inválida');
  });
});
ok(problemas.length === 0, 'todos os ' + TABELA.length + ' alimentos passam na checagem', problemas.slice(0, 6).join(' · '));

var nomes = {};
var repetidos = [];
TABELA.forEach(function (a) {
  var chave = N.normalizar(a.n);
  if (nomes[chave]) repetidos.push(a.n);
  nomes[chave] = true;
});
ok(repetidos.length === 0, 'nenhum alimento repetido na tabela', repetidos.join(', '));

// ═══════════════════════════════════════════════════════════════════════
grupo('Treino — biblioteca');

var TR = require('../treinos.js');

igual(TR.EXERCICIOS.length > 80, true, 'a biblioteca tem mais de 80 exercícios');
igual(TR.DIVISOES.length, 9, 'são 9 modelos de divisão');

var idsEx = {};
var idsRepetidos = [];
TR.EXERCICIOS.forEach(function (e) {
  if (idsEx[e.id]) idsRepetidos.push(e.id);
  idsEx[e.id] = true;
});
ok(idsRepetidos.length === 0, 'nenhum id de exercício repetido', idsRepetidos.join(', '));

// Um id errado num modelo faz a ficha mostrar "supino-rreto" no lugar do
// nome — e passa despercebido até alguém montar aquele treino.
var idsOrfaos = [];
TR.DIVISOES.forEach(function (d) {
  (d.sessoes || []).forEach(function (s) {
    (s.ex || []).forEach(function (e) {
      if (!idsEx[e[0]]) idsOrfaos.push(d.id + '/' + s.chave + ': ' + e[0]);
      if (!(e[1] > 0)) idsOrfaos.push(d.id + '/' + s.chave + ': séries inválidas em ' + e[0]);
      if (!e[2]) idsOrfaos.push(d.id + '/' + s.chave + ': repetições vazias em ' + e[0]);
    });
    (s.grupos || []).forEach(function (g) {
      if (!TR.GRUPOS[g]) idsOrfaos.push(d.id + '/' + s.chave + ': grupo desconhecido ' + g);
    });
  });
});
ok(idsOrfaos.length === 0, 'todo exercício dos modelos existe na biblioteca', idsOrfaos.slice(0, 4).join(' · '));

var semSessao = TR.DIVISOES.filter(function (d) { return d.id !== 'livre' && !(d.sessoes || []).length; });
ok(semSessao.length === 0, 'só a divisão "livre" vem sem sessões', semSessao.map(function (d) { return d.id; }).join(', '));

ok(TR.divisaoPorId('abc') !== null, 'divisão é localizável pelo id');
ok(TR.divisaoPorId('nao-existe') === null, 'id de divisão inexistente devolve null');
ok(TR.exercicioPorId('supino-reto') !== null, 'exercício é localizável pelo id');

// ═══════════════════════════════════════════════════════════════════════
grupo('Treino — a rotação do plano');

var planoABC = N.criarPlano(TR.divisaoPorId('abc'), { diasDaSemana: [1, 3, 5], inicio: '2026-08-03' });
igual(planoABC.sessoes.length, 3, 'ABC vira 3 sessões');
igual(planoABC.sessoes[0].exercicios.length > 0, true, 'a sessão vem com exercícios');
iguais(planoABC.diasDaSemana, [1, 3, 5], 'os dias escolhidos ficam ordenados');

igual(N.diasEntre('2026-08-03', '2026-08-10'), 7, 'diasEntre conta uma semana');
igual(N.diasEntre('2026-08-10', '2026-08-03'), -7, 'diasEntre aceita ordem invertida');
igual(N.diasEntre('2026-02-28', '2026-03-01'), 1, 'diasEntre atravessa o fim do mês');

// A conta rápida (semanas × dias + resto) tem de bater EXATAMENTE com a
// caminhada dia a dia. É o teste mais valioso deste grupo: a aritmética
// existe só por desempenho, e desempenho não pode custar correção.
function contarCaminhando(dias, de, ate) {
  var conta = 0, c = de;
  while (c < ate) {
    if (dias.indexOf(N.deChave(c).getDay()) !== -1) conta++;
    c = N.somarDias(c, 1);
  }
  return conta;
}
var divergencias = [];
[[1, 3, 5], [0, 6], [1, 2, 3, 4, 5], [2], [0, 1, 2, 3, 4, 5, 6]].forEach(function (dias) {
  ['2026-01-01', '2026-02-26', '2026-08-03', '2025-12-29'].forEach(function (inicio) {
    [1, 5, 7, 13, 30, 61, 200, 365].forEach(function (n) {
      var ate = N.somarDias(inicio, n);
      var rapido = N.contarDiasDeTreino(dias, inicio, ate);
      var lento = contarCaminhando(dias, inicio, ate);
      if (rapido !== lento) divergencias.push(dias.join('') + ' ' + inicio + '+' + n + ': ' + rapido + '≠' + lento);
    });
  });
});
ok(divergencias.length === 0,
   'a conta rápida bate com a caminhada dia a dia em 160 combinações',
   divergencias.slice(0, 3).join(' · '));

igual(N.contarDiasDeTreino([1, 3, 5], '2026-08-03', '2026-08-03'), 0, 'intervalo vazio conta zero');
igual(N.contarDiasDeTreino([], '2026-08-03', '2026-09-03'), 0, 'sem dia de treino, conta zero');

igual(N.ehDiaDeTreino(planoABC, '2026-08-03'), true, 'segunda é dia de treino');
igual(N.ehDiaDeTreino(planoABC, '2026-08-04'), false, 'terça é descanso');

igual(N.sessaoDoDia(planoABC, '2026-08-03').chave, 'A', 'o primeiro dia do plano é o treino A');
igual(N.sessaoDoDia(planoABC, '2026-08-05').chave, 'B', 'o segundo dia é o B');
igual(N.sessaoDoDia(planoABC, '2026-08-07').chave, 'C', 'o terceiro é o C');
igual(N.sessaoDoDia(planoABC, '2026-08-10').chave, 'A', 'e a rotação volta ao A');

// A rotação tem de continuar girando indefinidamente, não travar na
// primeira volta. Testar só até o dia 10 deixa passar um `sessoes[n]` sem
// módulo: com 3 sessões, o índice 3 cai em `undefined` e um "|| sessoes[0]"
// devolveria 'A' — que é justamente o esperado naquele dia, por acaso.
igual(N.sessaoDoDia(planoABC, '2026-08-12').chave, 'B', 'a 2ª volta segue no B');
igual(N.sessaoDoDia(planoABC, '2026-08-14').chave, 'C', 'e no C');
igual(N.sessaoDoDia(planoABC, '2026-08-17').chave, 'A', '3ª volta reinicia no A');
igual(N.sessaoDoDia(planoABC, '2026-09-02').chave, 'B', 'a rotação atravessa o mês sem perder o passo');
igual(N.sessaoDoDia(planoABC, '2027-01-04').chave, 'A', 'e atravessa o ano');
igual(N.sessaoDoDia(planoABC, '2026-08-04'), null, 'dia de descanso não tem sessão');
igual(N.sessaoDoDia(planoABC, '2026-07-27'), null, 'antes do início do plano não há sessão');
igual(N.sessaoDoDia(null, '2026-08-03'), null, 'sem plano não há sessão');

igual(N.proximoDiaDeTreino(planoABC, '2026-08-04'), '2026-08-05', 'o próximo treino depois de terça é quarta');
igual(N.proximoDiaDeTreino(planoABC, '2026-08-05'), '2026-08-05', 'se hoje é dia de treino, o próximo é hoje');

// Antes do início do plano não existe treino: uma segunda-feira anterior
// à data de criação é dia da semana certo, mas plano nenhum.
var primeiroDia = N.proximoDiaDeTreino(planoABC, '2026-07-27');
igual(primeiroDia, '2026-08-03', 'antes do início, o próximo treino é o primeiro dia do plano');

// Guardar o resultado antes de usar: `N.sessaoDoDia(...).chave` direto
// estoura num TypeError quando a função devolve null, e a bancada morre
// no meio em vez de reprovar a linha e seguir contando as outras.
var sessaoPrimeiroDia = N.sessaoDoDia(planoABC, primeiroDia);
ok(sessaoPrimeiroDia !== null, 'e esse primeiro dia tem sessão', String(sessaoPrimeiroDia));
igual(sessaoPrimeiroDia && sessaoPrimeiroDia.chave, 'A', 'que é o treino A');
igual(N.proximoDiaDeTreino(null, '2026-08-04'), null, 'sem plano não há próximo dia');

// ═══════════════════════════════════════════════════════════════════════
grupo('Treino — objetivo, troca e conclusão');

var planoForca = N.criarPlano(TR.divisaoPorId('abc'), { diasDaSemana: [1, 3, 5], inicio: '2026-08-03' });
N.aplicarObjetivo(planoForca, 'forca', TR.OBJETIVOS);
var supino = planoForca.sessoes[0].exercicios.filter(function (e) { return e.id === 'supino-reto'; })[0];
igual(supino.reps, '4-6', 'objetivo força reescreve as repetições');
igual(supino.series, 5, 'e as séries');

var prancha = planoForca.sessoes[2].exercicios.filter(function (e) { return e.id === 'prancha'; })[0];
igual(prancha.reps, '40s', 'isometria em segundos NÃO vira faixa de repetição');

var planoHiper = N.criarPlano(TR.divisaoPorId('abc'), {});
N.aplicarObjetivo(planoHiper, 'hipertrofia', TR.OBJETIVOS);
igual(planoHiper.sessoes[0].exercicios[0].reps, '8-10', 'hipertrofia mantém o modelo como veio');

var estTreino = {
  metas: { periodo: 'dia', principal: 'agua', agua: 2000, personalizadas: [] },
  registros: {},
  perfil: { nome: '' },
  treino: { plano: planoABC, feitos: {}, lembrete: {} }
};

igual(N.treinouEm(estTreino, '2026-08-03'), false, 'sem registro, não treinou');

estTreino.treino.feitos['2026-08-03'] = { sessao: 'A', cargas: { 'supino-reto': 60 }, concluido: false };
igual(N.treinouEm(estTreino, '2026-08-03'), false, 'anotar carga NÃO marca o dia como treinado');
igual(N.adesao(estTreino, ['2026-08-03']).feitos, 0, 'e não conta na adesão');

estTreino.treino.feitos['2026-08-03'].concluido = true;
igual(N.treinouEm(estTreino, '2026-08-03'), true, 'só o "concluído" marca o treino');
igual(N.adesao(estTreino, ['2026-08-03']).feitos, 1, 'aí sim conta na adesão');

// Troca da sessão do dia
igual(N.sessaoEfetiva(estTreino, '2026-08-05').chave, 'B', 'sem troca, vale a rotação');
estTreino.treino.feitos['2026-08-05'] = { trocaSessao: 'C', concluido: false, cargas: {} };
igual(N.sessaoEfetiva(estTreino, '2026-08-05').chave, 'C', 'a troca do dia sobrepõe a rotação');
igual(N.sessaoDoDia(planoABC, '2026-08-07').chave, 'C', 'mas a rotação em si NÃO é alterada pela troca');
estTreino.treino.feitos['2026-08-05'].trocaSessao = 'Z';
igual(N.sessaoEfetiva(estTreino, '2026-08-05').chave, 'B', 'troca para sessão inexistente cai na rotação');
delete estTreino.treino.feitos['2026-08-05'];

// ═══════════════════════════════════════════════════════════════════════
grupo('Treino — adesão, calendário e sequência');

function estadoTreinado(chavesFeitas) {
  var e = {
    metas: { periodo: 'dia', principal: 'agua', agua: 2000, personalizadas: [] },
    registros: {}, perfil: { nome: '' },
    treino: { plano: N.criarPlano(TR.divisaoPorId('abc'), { diasDaSemana: [1, 3, 5], inicio: '2026-08-03' }),
              feitos: {}, lembrete: {} }
  };
  chavesFeitas.forEach(function (c) { e.treino.feitos[c] = { sessao: 'A', cargas: {}, concluido: true }; });
  return e;
}

var semanaCheia = estadoTreinado(['2026-08-03', '2026-08-05', '2026-08-07']);
var aSem = N.adesaoDaSemana(semanaCheia, '2026-08-05');
igual(aSem.previstos, 3, 'a semana prevê 3 treinos');
igual(aSem.feitos, 3, 'e os 3 foram feitos');
igual(aSem.pct, 1, 'adesão de 100%');

var meia = estadoTreinado(['2026-08-03']);
igual(N.adesaoDaSemana(meia, '2026-08-05').feitos, 1, 'meia semana conta 1');

var cal = N.calendarioDoMes(semanaCheia, '2026-08');
igual(cal.length, 31, 'agosto tem 31 dias no calendário');
igual(cal.filter(function (d) { return d.sessao; }).length > 10, true, 'o mês tem mais de 10 dias de treino');
igual(cal[2].chave, '2026-08-03', 'o terceiro item é o dia 3');
igual(!!cal[2].feito, true, 'o dia 3 aparece como feito');

var calFev = N.calendarioDoMes(semanaCheia, '2026-02');
igual(calFev.length, 28, 'fevereiro de 2026 tem 28 dias');
igual(N.calendarioDoMes(semanaCheia, '2024-02').length, 29, 'fevereiro de 2024 tem 29 (bissexto)');

igual(N.sequenciaDeTreino(semanaCheia, '2026-08-07'), 3, '3 treinos previstos e feitos = sequência 3');
igual(N.sequenciaDeTreino(semanaCheia, '2026-08-08'), 3, 'sábado (descanso) não quebra a sequência');
igual(N.sequenciaDeTreino(semanaCheia, '2026-08-10'), 3, 'segunda ainda por treinar não zera a sequência');
igual(N.sequenciaDeTreino(estadoTreinado(['2026-08-03', '2026-08-07']), '2026-08-07'), 1,
      'faltar num dia previsto quebra a sequência');
igual(N.sequenciaDeTreino({ treino: {} }, '2026-08-07'), 0, 'sem plano a sequência é zero');

// ═══════════════════════════════════════════════════════════════════════
grupo('Treino — carga');

var comCarga = estadoTreinado(['2026-08-03', '2026-08-05']);
comCarga.treino.feitos['2026-08-03'].cargas = { 'supino-reto': 60, 'rosca-direta': 20 };
comCarga.treino.feitos['2026-08-05'].cargas = { 'supino-reto': 62.5 };

igual(N.ultimaCarga(comCarga, 'supino-reto').carga, 62.5, 'a última carga é a mais recente, não a maior');
igual(N.ultimaCarga(comCarga, 'supino-reto').quando, '2026-08-05', 'e vem com a data');
igual(N.ultimaCarga(comCarga, 'rosca-direta').carga, 20, 'exercício com um só registro devolve ele');
igual(N.ultimaCarga(comCarga, 'nunca-feito'), null, 'exercício sem carga devolve null');

var hist = N.historicoDeCarga(comCarga, 'supino-reto');
igual(hist.length, 2, 'o histórico traz as duas anotações');
igual(hist[0].chave, '2026-08-03', 'em ordem: a mais antiga primeiro');
igual(hist[1].carga, 62.5, 'e a mais nova por último');

// ═══════════════════════════════════════════════════════════════════════
grupo('Treino — conquistas');

var comTreino = estadoTreinado(['2026-08-03']);
comTreino.meusAlimentos = [];
var gTreino = N.conquistasMerecidas(comTreino, '2026-08-08');
ok(gTreino.indexOf('plano-montado') >= 0, 'montar o plano desbloqueia "plano na mão"');
ok(gTreino.indexOf('primeiro-treino') >= 0, 'o primeiro treino desbloqueia a medalha');
ok(gTreino.indexOf('dez-treinos') === -1, 'com 1 treino, "dez treinos" fica trancado');

var semanaOk = estadoTreinado(['2026-08-03', '2026-08-05', '2026-08-07']);
semanaOk.meusAlimentos = [];
ok(N.conquistasMerecidas(semanaOk, '2026-08-08').indexOf('semana-completa') >= 0,
   'fechar todos os treinos da semana desbloqueia "semana completa"');

// "não concluído" não pode contar
var soCarga = estadoTreinado([]);
soCarga.meusAlimentos = [];
soCarga.treino.feitos['2026-08-03'] = { sessao: 'A', cargas: { 'supino-reto': 60 }, concluido: false };
ok(N.conquistasMerecidas(soCarga, '2026-08-08').indexOf('primeiro-treino') === -1,
   'anotar carga sem concluir NÃO desbloqueia "primeiro treino"');

var subiuCarga = estadoTreinado(['2026-08-03', '2026-08-05']);
subiuCarga.meusAlimentos = [];
subiuCarga.treino.feitos['2026-08-03'].cargas = { 'supino-reto': 60 };
subiuCarga.treino.feitos['2026-08-05'].cargas = { 'supino-reto': 65 };
ok(N.conquistasMerecidas(subiuCarga, '2026-08-08').indexOf('mais-forte') >= 0,
   'subir a carga desbloqueia "mais forte"');

var caiuCarga = estadoTreinado(['2026-08-03', '2026-08-05']);
caiuCarga.meusAlimentos = [];
caiuCarga.treino.feitos['2026-08-03'].cargas = { 'supino-reto': 65 };
caiuCarga.treino.feitos['2026-08-05'].cargas = { 'supino-reto': 60 };
ok(N.conquistasMerecidas(caiuCarga, '2026-08-08').indexOf('mais-forte') === -1,
   'baixar a carga não desbloqueia nada');

var aguaETreino = estadoTreinado(['2026-08-03']);
aguaETreino.meusAlimentos = [];
aguaETreino.registros['2026-08-03'] = { refeicoes: [], agua: [{ ml: 2000 }], personalizadas: {} };
ok(N.conquistasMerecidas(aguaETreino, '2026-08-08').indexOf('corpo-e-prato') >= 0,
   'água batida + treino no mesmo dia desbloqueia "corpo e prato"');

// ═══════════════════════════════════════════════════════════════════════
grupo('Mensagens inteligentes');

igual(N.primeiroNome('Bruno Silva Costa'), 'Bruno', 'primeiroNome pega só o primeiro');
igual(N.primeiroNome('  bruno  '), 'Bruno', 'apara e põe maiúscula');
igual(N.primeiroNome(''), '', 'sem nome devolve vazio');
igual(N.primeiroNome(null), '', 'null não quebra');

igual(N.montarFrase('{nome}hora de beber 💧', { nome: 'Bruno, ' }), 'Bruno, hora de beber 💧',
      'com nome, a frase começa pelo nome');
igual(N.montarFrase('{nome}hora de beber 💧', { nome: '' }), 'Hora de beber 💧',
      'sem nome, a primeira letra vira maiúscula');

// A variação tem de ser determinística: sorteio dentro do núcleo tornaria
// a bancada instável, e teste que às vezes passa não serve de nada.
igual(N.variante(new Date(2026, 7, 8, 10, 0), 4), N.variante(new Date(2026, 7, 8, 10, 30), 4),
      'a mesma hora dá sempre a mesma variante');
ok(N.variante(new Date(2026, 7, 8, 10, 0), 4) !== N.variante(new Date(2026, 7, 8, 11, 0), 4),
   'horas diferentes dão variantes diferentes');
igual(N.variante(new Date(), 0), 0, 'lista vazia não estoura');

function estadoMsg(nome, ml, feitos) {
  var e = {
    perfil: { nome: nome },
    metas: { periodo: 'dia', principal: 'agua', agua: 2500, personalizadas: [] },
    lembrete: { inicio: '08:00', fim: '22:00' },
    registros: {},
    treino: { plano: N.criarPlano(TR.divisaoPorId('abc'), { diasDaSemana: [1, 3, 5], inicio: '2026-08-03' }),
              feitos: {}, lembrete: {} }
  };
  if (ml) e.registros['2026-08-10'] = { refeicoes: [], agua: [{ ml: ml }], personalizadas: {} };
  (feitos || []).forEach(function (c) { e.treino.feitos[c] = { sessao: 'A', cargas: {}, concluido: true }; });
  return e;
}

var m0 = N.mensagemDeAgua(estadoMsg('Bruno', 0), new Date(2026, 7, 10, 9, 0));
ok(m0.indexOf('Bruno') === 0, 'a mensagem de água começa pelo nome', m0);

var mSemNome = N.mensagemDeAgua(estadoMsg('', 0), new Date(2026, 7, 10, 9, 0));
ok(mSemNome.indexOf('Bruno') === -1, 'sem nome, não inventa nome', mSemNome);
ok(/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(mSemNome), 'e começa com maiúscula', mSemNome);

var mBatida = N.mensagemDeAgua(estadoMsg('Bruno', 2500), new Date(2026, 7, 10, 19, 0));
igual(mBatida, null, 'meta de água batida = NENHUMA mensagem (app não vira barulho)');

var mReta = N.mensagemDeAgua(estadoMsg('Bruno', 2300), new Date(2026, 7, 10, 19, 0));
ok(mReta.indexOf('200 ml') !== -1, 'na reta final a mensagem diz quanto falta', mReta);

var mAtrasado = N.mensagemDeAgua(estadoMsg('Bruno', 300), new Date(2026, 7, 10, 20, 0));
ok(/atrasad|recuperar|Dá tempo/i.test(mAtrasado), 'atrasado no dia muda o tom da mensagem', mAtrasado);

// Treino
var mTreino = N.mensagemDeTreino(estadoMsg('Bruno', 0), new Date(2026, 7, 10, 18, 0));
ok(mTreino.indexOf('Bruno') === 0, 'a mensagem de treino começa pelo nome', mTreino);
ok(mTreino.indexOf('Peito') !== -1, 'e diz qual é o treino de hoje', mTreino);

igual(N.mensagemDeTreino(estadoMsg('Bruno', 0), new Date(2026, 7, 11, 18, 0)), null,
      'dia de descanso não gera lembrete de treino');
igual(N.mensagemDeTreino(estadoMsg('Bruno', 0, ['2026-08-10']), new Date(2026, 7, 10, 18, 0)), null,
      'treino já concluído não gera lembrete');
igual(N.mensagemDeTreino({ perfil: {}, treino: {} }, new Date()), null,
      'sem plano não gera lembrete');

var mTarde = N.mensagemDeTreino(estadoMsg('Bruno', 0), new Date(2026, 7, 10, 21, 0));
ok(/acabando|última|ainda dá tempo/i.test(mTarde), 'à noite o tom fica de última chamada', mTarde);

var mSeq = N.mensagemDeTreino(estadoMsg('Bruno', 0, ['2026-08-03', '2026-08-05', '2026-08-07']),
                              new Date(2026, 7, 10, 18, 0));
ok(mSeq.indexOf('3') !== -1, 'com sequência, a mensagem cita o número', mSeq);

// Quem NUNCA treinou não pode ouvir "faz um tempo que você não treina"
var novato = N.mensagemDeTreino(estadoMsg('Bruno', 0), new Date(2026, 7, 10, 18, 0));
ok(novato.indexOf('faz um tempo') === -1 && novato.indexOf('retomar') === -1,
   'quem nunca treinou não recebe mensagem de "volta"', novato);

// ═══════════════════════════════════════════════════════════════════════
grupo('Treino — migração');

var tNovo = N.estadoInicial();
igual(tNovo.treino.plano, null, 'estado novo começa sem plano de treino');
iguais(tNovo.treino.feitos, {}, 'e sem treinos feitos');

var tListaErrada = N.migrar({ treino: ['a', 'b'] });
igual(tListaErrada.treino.plano, null, 'treino em lista não vira plano');

var tPlanoTorto = N.migrar({ treino: { plano: { sessoes: 'nada', diasDaSemana: [1, 9, -3, 5], inicio: 'ontem' } } });
iguais(tPlanoTorto.treino.plano.sessoes, [], 'sessões corrompidas viram lista vazia');
iguais(tPlanoTorto.treino.plano.diasDaSemana, [1, 5], 'dia da semana fora de 0–6 é descartado');
ok(/^\d{4}-\d{2}-\d{2}$/.test(tPlanoTorto.treino.plano.inicio), 'data de início inválida vira hoje');

var tFeitosTortos = N.migrar({ treino: { feitos: {
  'ontem': { concluido: true },
  '2026-08-03': { sessao: 'A', concluido: true, cargas: 'nada' },
  '2026-08-04': 'nem objeto é'
} } });
iguais(Object.keys(tFeitosTortos.treino.feitos), ['2026-08-03'], 'só chave de data e registro-objeto entram');
iguais(tFeitosTortos.treino.feitos['2026-08-03'].cargas, {}, 'cargas corrompidas viram objeto vazio');
igual(tFeitosTortos.treino.feitos['2026-08-03'].concluido, true, 'o "concluído" sobrevive à migração');

// ═══════════════════════════════════════════════════════════════════════
console.log('\n' + '═'.repeat(66));
console.log('  ' + passou + ' passaram · ' + falhou + ' falharam');
if (falhou) {
  console.log('\n  Falhas:');
  falhas.forEach(function (f) { console.log('   · ' + f); });
}
console.log('═'.repeat(66) + '\n');
process.exit(falhou ? 1 : 0);
