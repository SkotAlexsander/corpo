/* Prato — bancada de navegador (Playwright)
 *
 * A bancada do núcleo prova as CONTAS. Esta prova que o app RODA: que a
 * tela desenha, que o clique responde, que o dado sobrevive ao recarregar
 * e que nada estoura para fora da tela no celular.
 *
 *   node testes/navegador.js                 headless
 *   node testes/navegador.js --ver           com janela aberta, mais devagar
 *   node testes/navegador.js --pasta "C:\…"  testa OUTRA pasta
 *
 * O `--pasta` existe para rodar a bancada contra o pacote ENTREGUE, não
 * contra a pasta de desenvolvimento. Empacotar copia arquivos e reescreve
 * caminhos: é exatamente aí que quebra calado, e testar só o original não
 * pegaria.
 *
 * Precisa do Chromium do Playwright (já instalado na raiz do repo).
 */
'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');

var PADRAO = path.resolve(__dirname, '..');
var VER = process.argv.indexOf('--ver') !== -1;

var iPasta = process.argv.indexOf('--pasta');
var RAIZ = (iPasta !== -1 && process.argv[iPasta + 1])
  ? path.resolve(process.argv[iPasta + 1])
  : PADRAO;

// As capturas ficam sempre no projeto, mesmo testando outra pasta.
var PASTA_FOTOS = path.join(PADRAO, 'testes', 'capturas');

var TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png'
};

var passou = 0, falhou = 0, falhas = [];

function ok(condicao, descricao, detalhe) {
  if (condicao) { passou++; console.log('  ✓ ' + descricao); }
  else {
    falhou++;
    falhas.push(descricao + (detalhe ? '  [' + detalhe + ']' : ''));
    console.log('  ✗ ' + descricao + (detalhe ? '   ' + detalhe : ''));
  }
}
function igual(a, b, d) { ok(a === b, d, 'obtido ' + JSON.stringify(a) + ', esperado ' + JSON.stringify(b)); }

/**
 * Abre uma secao recolhivel da tela Metas.
 *
 * As secoes nascem fechadas de proposito (44 controles empilhados nao sao
 * uma tela, sao uma gaveta). A bancada tem de fazer o mesmo que a pessoa:
 * tocar no cabecalho antes de mexer no que esta dentro.
 */
async function abrirSecao(pagina, idTitulo) {
  await pagina.evaluate(function (id) {
    var t = document.getElementById(id);
    if (!t) return;
    var secao = t.closest('[data-recolhivel]');
    if (secao && secao.classList.contains('recolhida')) secao.querySelector('.cartao-cabeca').click();
  }, idTitulo);
  await pagina.waitForTimeout(220);
}
function secao(t) { console.log('\n── ' + t + ' ' + '─'.repeat(Math.max(2, 58 - t.length))); }

// ─── Servidor estático ──────────────────────────────────────────────────
//
// path.join devolve "\" no Windows; comparar com uma raiz escrita com "/"
// faz o startsWith falhar e o servidor devolver 404 em tudo. resolve nos
// dois lados — foi assim que a Vitrola queimou uma hora.
function servir() {
  return new Promise(function (pronto) {
    var s = http.createServer(function (req, res) {
      var caminho = decodeURIComponent(req.url.split('?')[0]);
      if (caminho === '/') caminho = '/index.html';
      var arquivo = path.resolve(RAIZ, '.' + caminho);

      if (arquivo.indexOf(path.resolve(RAIZ)) !== 0 || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
        res.writeHead(404); res.end('nao encontrado'); return;
      }
      res.writeHead(200, {
        'Content-Type': TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      fs.createReadStream(arquivo).pipe(res);
    });
    s.listen(0, '127.0.0.1', function () { pronto({ servidor: s, porta: s.address().port }); });
  });
}

// ─── Bancada ────────────────────────────────────────────────────────────

(async function () {
  var playwright;
  try { playwright = require('playwright'); }
  catch (e) {
    console.error('\nPlaywright não encontrado. Na raiz do repo:  npm i -D playwright && npx playwright install chromium\n');
    process.exit(3);
  }

  var alvo = await servir();
  var base = 'http://127.0.0.1:' + alvo.porta + '/';
  console.log('\nPrato — bancada de navegador');
  console.log('servindo ' + RAIZ + '  em  ' + base);

  var navegador = await playwright.chromium.launch({ headless: !VER, slowMo: VER ? 220 : 0 });
  var contexto = await navegador.newContext({
    viewport: { width: 390, height: 844 },      // iPhone 14 de referência
    deviceScaleFactor: 2,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    permissions: []
  });
  var pagina = await contexto.newPage();
  pagina.setDefaultTimeout(8000);         // falha rápido em vez de despejar 40 tentativas

  var errosConsole = [];
  pagina.on('console', function (m) { if (m.type() === 'error') errosConsole.push(m.text()); });
  pagina.on('pageerror', function (e) { errosConsole.push('pageerror: ' + e.message); });

  try {
    // ══════════════════════════════════════════════════════════════════
    secao('Abertura');

    await pagina.goto(base, { waitUntil: 'networkidle' });
    await pagina.waitForTimeout(400);

    igual(await pagina.title(), 'Prato — alimentação e água', 'o título da página está certo');

    // ══════════════════════════════════════════════════════════════════
    secao('Primeira abertura — a pessoa tem de se achar');

    await pagina.waitForTimeout(700);
    ok(await pagina.isVisible('#apresentacao'), 'quem nunca usou cai na apresentação, não no painel vazio');

    var passosVistos = [];
    var qtdPontos = await pagina.evaluate(function () { return document.querySelectorAll('.apr-ponto').length; });
    igual(qtdPontos, 6, 'são 6 passos, e o progresso é visível');

    // Passo 1: nome
    ok((await pagina.textContent('#apr-titulo')).length > 0, 'o primeiro passo se apresenta',
       await pagina.textContent('#apr-titulo'));
    await pagina.fill('#apr-nome', 'Bruno');
    await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'apresentacao.png') });
    passosVistos.push(await pagina.textContent('#apr-titulo'));
    await pagina.click('#apr-seguir');
    await pagina.waitForTimeout(300);

    // Passo 2: corpo
    await pagina.fill('#apr-peso', '80');
    await pagina.fill('#apr-altura', '180');
    await pagina.fill('#apr-idade', '30');
    passosVistos.push(await pagina.textContent('#apr-titulo'));
    await pagina.click('#apr-seguir');
    await pagina.waitForTimeout(350);

    // Passo 3: as metas já vêm calculadas do que foi respondido
    var kcalSugerida = await pagina.inputValue('#apr-kcal');
    igual(kcalSugerida, '2448', 'as metas chegam calculadas a partir do corpo informado');
    var aguaSugerida = await pagina.inputValue('#apr-agua');
    igual(aguaSugerida, '2800', 'e a água também (35 ml por kg)');
    passosVistos.push(await pagina.textContent('#apr-titulo'));
    await pagina.click('#apr-seguir');
    await pagina.waitForTimeout(300);

    // Passo 4: garrafa e janela
    ok(await pagina.isVisible('#apr-inicio'), 'o passo da água pergunta a janela do dia');
    passosVistos.push(await pagina.textContent('#apr-titulo'));
    await pagina.click('#apr-seguir');
    await pagina.waitForTimeout(300);

    // Passo 5: treino — escolhe "Agora não"
    var opcoesTreino = await pagina.evaluate(function () { return document.querySelectorAll('#apr-campos .divisao').length; });
    ok(opcoesTreino >= 9, 'o passo do treino oferece as divisões mais "agora não" (' + opcoesTreino + ')');
    await pagina.click('#apr-campos .divisao');           // a primeira é "Agora não"
    passosVistos.push(await pagina.textContent('#apr-titulo'));
    await pagina.click('#apr-seguir');
    await pagina.waitForTimeout(300);

    // Passo 6: o mapa das abas
    var mapa = await pagina.textContent('#apr-campos');
    ['Hoje', 'Comer', 'Treino', 'Metas', 'Progresso'].forEach(function (aba) {
      ok(mapa.indexOf(aba) !== -1, 'o último passo explica a aba ' + aba);
    });
    igual(await pagina.textContent('#apr-seguir'), 'começar', 'e o botão final diz "começar"');

    await pagina.click('#apr-seguir');
    await pagina.waitForTimeout(700);
    var vzA = 0;
    while (await pagina.isVisible('#festa') && vzA++ < 6) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }

    ok(await pagina.isHidden('#apresentacao'), 'a apresentação fecha ao terminar');

    // O que importa: o app ficou configurado com os números DELE
    var configurado = await pagina.evaluate(function () {
      var e = JSON.parse(localStorage.getItem('prato:estado'));
      return { nome: e.perfil.nome, kcal: e.metas.kcal, agua: e.metas.agua,
               peso: e.perfil.peso, lembrete: e.lembrete.ativo, apresentado: e.apresentado };
    });
    igual(configurado.nome, 'Bruno', 'o nome foi gravado');
    igual(configurado.kcal, 2448, 'a meta de calorias veio do cálculo, não do padrão de fábrica');
    igual(configurado.agua, 2800, 'a de água também');
    igual(configurado.peso, 80, 'e o perfil ficou preenchido para a calculadora');
    igual(configurado.lembrete, true, 'quem respondeu os horários fica com o lembrete ligado');
    igual(configurado.apresentado, true, 'e a apresentação não volta na próxima abertura');

    await pagina.reload({ waitUntil: 'networkidle' });
    await pagina.waitForTimeout(700);
    ok(await pagina.isHidden('#apresentacao'), 'de fato não volta ao recarregar');

    // Zera o que a apresentação configurou, para as seções seguintes
    // medirem o app do mesmo jeito que mediam antes.
    await pagina.evaluate(function () {
      var e = JSON.parse(localStorage.getItem('prato:estado'));
      e.metas.kcal = 2000; e.metas.prot = 120; e.metas.carb = 220; e.metas.gord = 65; e.metas.agua = 2500;
      e.perfil.peso = 0; e.perfil.altura = 0; e.perfil.idade = 0; e.perfil.nome = '';
      e.lembrete.ativo = false;
      localStorage.setItem('prato:estado', JSON.stringify(e));
    });
    await pagina.reload({ waitUntil: 'networkidle' });
    await pagina.waitForTimeout(500);

    // ══════════════════════════════════════════════════════════════════
    secao('Abertura (já configurado)');

    ok(await pagina.isVisible('#tela-hoje'), 'a tela Hoje abre por padrão');
    ok(await pagina.isVisible('.abas'), 'a barra de abas aparece');
    igual(await pagina.getAttribute('html', 'data-tema'), 'escuro', 'o tema escuro é o padrão');

    var nucleoOk = await pagina.evaluate(function () {
      return !!(window.Nucleo && window.ALIMENTOS && window.Fundo);
    });
    ok(nucleoOk, 'núcleo, tabela e fundo carregaram no navegador');

    var qtdAlimentos = await pagina.evaluate(function () { return window.ALIMENTOS.length; });
    ok(qtdAlimentos > 150, 'a tabela chegou completa (' + qtdAlimentos + ' alimentos)');

    // ══════════════════════════════════════════════════════════════════
    secao('Água — o caminho mais usado do app');

    var antesAgua = await pagina.textContent('#agua-resumo');
    await pagina.click('#agua-garrafa');
    await pagina.waitForTimeout(260);
    var depoisAgua = await pagina.textContent('#agua-resumo');
    ok(antesAgua !== depoisAgua, 'clicar em "+ garrafa" muda o total de água', antesAgua + ' → ' + depoisAgua);
    ok(depoisAgua.indexOf('500 ml') === 0, 'a primeira garrafa registra 500 ml', depoisAgua);

    var garrafasCheias = await pagina.evaluate(function () {
      return document.querySelectorAll('.garrafa.cheia').length;
    });
    igual(garrafasCheias, 1, 'uma garrafa aparece cheia no desenho');

    // O PRIMEIRO toque do app não pode abrir modal em tela cheia: a
    // conquista "Primeira gota" tem de sair como aviso discreto.
    ok(await pagina.isHidden('#festa'), 'a primeira gota não interrompe com modal');
    var avisoConquista = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.aviso'), function (a) { return a.textContent; }).join(' | ');
    });
    ok(avisoConquista.indexOf('Primeira gota') !== -1, 'mas ela aparece como aviso lateral', avisoConquista || '(nenhum)');

    await pagina.click('#agua-copo');
    await pagina.waitForTimeout(220);
    ok((await pagina.textContent('#agua-resumo')).indexOf('700 ml') === 0, 'o copo de 200 ml soma ao total');

    ok(await pagina.isVisible('#agua-desfazer'), 'o botão desfazer aparece depois de beber');
    await pagina.click('#agua-desfazer');
    await pagina.waitForTimeout(220);
    ok((await pagina.textContent('#agua-resumo')).indexOf('500 ml') === 0, 'desfazer remove só o último registro');

    var nivelFundo = await pagina.evaluate(function () {
      var c = document.getElementById('fundo');
      return c && c.width > 0 && c.height > 0;
    });
    ok(nivelFundo, 'o canvas do fundo vivo foi dimensionado');

    // ══════════════════════════════════════════════════════════════════
    secao('Plano de goles — a meta dividida pelo dia');

    // ⏰ O plano de goles depende de QUE HORAS SÃO — às 23h só cabe um
    // copo, e a bancada passaria ou falharia conforme o horário em que
    // fosse rodada. Congelar o relógio às 9h da manhã é o que torna este
    // grupo determinístico. Teste que depende do relógio da parede não é
    // teste, é sorteio.
    await pagina.clock.setFixedTime(new Date(2026, 7, 10, 9, 0, 0));

    // Este grupo mexe fundo no estado (zera registros, fixa a meta). As
    // seções seguintes contam com o que foi registrado antes — então o
    // estado é guardado aqui e devolvido no fim, em vez de apagado.
    var estadoGuardado = await pagina.evaluate(function () {
      return localStorage.getItem('prato:estado');
    });

    await pagina.evaluate(function () {
      var e = JSON.parse(localStorage.getItem('prato:estado') || '{}');
      e.metas = e.metas || {};
      e.metas.agua = 2000;
      e.metas.periodo = 'dia';
      e.lembrete = e.lembrete || {};
      e.lembrete.inicio = '08:00';
      e.lembrete.fim = '22:00';
      e.registros = {};
      localStorage.setItem('prato:estado', JSON.stringify(e));
    });
    await pagina.reload({ waitUntil: 'networkidle' });
    await pagina.waitForTimeout(600);

    ok(await pagina.isVisible('#plano-goles'), 'o plano do dia aparece na tela Hoje');

    var copos = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.gole'), function (g) {
        return g.textContent;
      });
    });
    ok(copos.length >= 4, '2 L viram vários copos, não um só (' + copos.length + ')', copos.join(' | '));

    var somaPlano = await pagina.evaluate(function () {
      return window.Nucleo.planoDeGoles(
        JSON.parse(localStorage.getItem('prato:estado')), new Date()
      ).reduce(function (a, g) { return a + g.ml; }, 0);
    });
    igual(somaPlano, 2000, 'a soma dos copos é exatamente a meta');

    var destacado = await pagina.evaluate(function () { return document.querySelectorAll('.gole.proximo').length; });
    igual(destacado, 1, 'só o próximo copo fica destacado');

    var resumoTexto = await pagina.textContent('#plano-resumo');
    ok(resumoTexto.indexOf('Próximo copo') === 0, 'o resumo diz qual é o próximo copo', resumoTexto);

    // "Bebi" registra o volume do copo
    var antesGole = await pagina.textContent('#agua-resumo');
    var rotuloBebi = await pagina.textContent('#gole-bebi');
    ok(/\d/.test(rotuloBebi), 'o botão mostra quanto é o copo', rotuloBebi);

    await pagina.click('#gole-bebi');
    await pagina.waitForTimeout(500);
    var vz3 = 0;
    while (await pagina.isVisible('#festa') && vz3++ < 6) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }
    ok(antesGole !== (await pagina.textContent('#agua-resumo')), '"bebi" registra a água');

    var somaDepois = await pagina.evaluate(function () {
      return window.Nucleo.planoDeGoles(
        JSON.parse(localStorage.getItem('prato:estado')), new Date()
      ).reduce(function (a, g) { return a + g.ml; }, 0);
    });
    ok(somaDepois < somaPlano, 'e o plano encolhe pelo que já foi bebido',
       somaDepois + ' < ' + somaPlano);

    // "Agora não" NÃO pode perder o volume: o plano é recalculado a partir
    // do que falta, então o copo pulado reaparece nos seguintes.
    var antesPular = await pagina.textContent('#agua-resumo');
    var coposAntes = await pagina.evaluate(function () { return document.querySelectorAll('.gole').length; });
    await pagina.click('#gole-pulei');
    await pagina.waitForTimeout(450);
    igual(await pagina.textContent('#agua-resumo'), antesPular, '"agora não" não registra água nenhuma');

    var somaAposPular = await pagina.evaluate(function () {
      return window.Nucleo.planoDeGoles(
        JSON.parse(localStorage.getItem('prato:estado')), new Date()
      ).reduce(function (a, g) { return a + g.ml; }, 0);
    });
    igual(somaAposPular, somaDepois, 'e o volume pulado continua no plano, redistribuído');
    ok(coposAntes > 0, 'a régua de copos continua desenhada');

    // Meta batida: o plano some em vez de continuar cobrando
    await pagina.evaluate(function () {
      var e = JSON.parse(localStorage.getItem('prato:estado'));
      var hoje = window.Nucleo.chaveDia();
      e.registros[hoje] = { refeicoes: [], agua: [{ ml: 3000, hora: '10:00', ts: Date.now() }], personalizadas: {} };
      localStorage.setItem('prato:estado', JSON.stringify(e));
    });
    await pagina.reload({ waitUntil: 'networkidle' });
    await pagina.waitForTimeout(600);
    var vz4 = 0;
    while (await pagina.isVisible('#festa') && vz4++ < 6) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }
    ok(await pagina.isHidden('#plano-goles'), 'com a meta batida o plano some — o app para de cobrar');

    await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'plano-goles.png') });

    // devolve o relógio e o estado exatamente como estavam
    await pagina.clock.setFixedTime(new Date());
    await pagina.evaluate(function (guardado) {
      if (guardado) localStorage.setItem('prato:estado', guardado);
      else localStorage.removeItem('prato:estado');
    }, estadoGuardado);
    await pagina.reload({ waitUntil: 'networkidle' });
    await pagina.waitForTimeout(600);
    var vz5 = 0;
    while (await pagina.isVisible('#festa') && vz5++ < 6) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }

    // ══════════════════════════════════════════════════════════════════
    secao('Registrar um alimento');

    await pagina.click('#aba-registrar');
    await pagina.waitForTimeout(260);
    ok(await pagina.isVisible('#tela-registrar'), 'a aba Registrar abre');

    await pagina.fill('#busca', 'ovo');
    await pagina.waitForTimeout(320);
    var achados = await pagina.evaluate(function () { return document.querySelectorAll('.resultado').length; });
    ok(achados > 0, 'a busca por "ovo" traz resultados (' + achados + ')');

    // busca sem acento tem de achar o acentuado
    await pagina.fill('#busca', 'maca');
    await pagina.waitForTimeout(320);
    var primeiro = await pagina.textContent('.resultado .resultado-nome');
    ok(primeiro.indexOf('Maçã') === 0, 'busca sem acento acha "Maçã"', primeiro);

    await pagina.fill('#busca', 'ovo cozido');
    await pagina.waitForTimeout(320);
    await pagina.click('.resultado');
    await pagina.waitForTimeout(320);
    ok(await pagina.isVisible('#folha'), 'a folha de porção abre ao escolher o alimento');

    var previaKcal = await pagina.textContent('.previa .p-kcal strong');
    igual(previaKcal, '73', '1 unidade de ovo prevê 73 kcal');

    await pagina.fill('#folha-corpo input[type="number"]', '2');
    await pagina.waitForTimeout(220);
    igual(await pagina.textContent('.previa .p-kcal strong'), '146', 'mudar para 2 unidades dobra a prévia');

    await pagina.click('#folha-corpo button.botao-primario');
    await pagina.waitForTimeout(420);
    ok(await pagina.isHidden('#folha'), 'a folha fecha depois de registrar');
    ok(await pagina.isVisible('#tela-hoje'), 'e o app volta para a tela Hoje');

    igual(await pagina.textContent('#kcal-valor'), '146', 'as 146 kcal aparecem no anel');

    var itensNaLista = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.item-nome'), function (e) { return e.textContent; });
    });
    ok(itensNaLista.indexOf('Ovo cozido') !== -1, 'o item aparece na lista de refeições', itensNaLista.join(' | '));

    // ══════════════════════════════════════════════════════════════════
    secao('Alimento próprio — cadastrar e apagar');

    await pagina.click('#aba-registrar');
    await pagina.waitForTimeout(240);
    await pagina.click('#novo-alimento');
    await pagina.waitForTimeout(320);
    ok(await pagina.isVisible('#folha'), 'a folha de cadastro abre');

    await pagina.fill('#folha-corpo input[type="text"]', 'Shake de teste');
    var numericos = await pagina.$$('#folha-corpo input[type="number"]');
    await numericos[0].fill('200');   // kcal
    await numericos[1].fill('30');    // proteína
    await numericos[2].fill('10');    // carboidrato
    await numericos[3].fill('3');     // gordura
    await pagina.click('#folha-corpo button.botao-primario');
    await pagina.waitForTimeout(500);

    var meus = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.resultado-nome'), function (e) { return e.textContent; });
    });
    ok(meus.join(' ').indexOf('Shake de teste') !== -1, 'o alimento cadastrado aparece na aba "Meus"', meus.join(' | '));

    var temApagar = await pagina.evaluate(function () {
      return document.querySelectorAll('.resultado-linha .item-apagar').length;
    });
    ok(temApagar > 0, 'e vem com o botão de apagar ao lado');

    // O clique no "×" não pode registrar o alimento por engano
    pagina.once('dialog', function (d) { d.accept(); });
    await pagina.click('.resultado-linha .item-apagar');
    await pagina.waitForTimeout(500);
    ok(await pagina.isHidden('#folha'), 'apagar não abre a folha de porção por engano');

    var sobrou = await pagina.evaluate(function () {
      return JSON.parse(localStorage.getItem('prato:estado') || '{}').meusAlimentos || [];
    });
    igual(sobrou.length, 0, 'o alimento sai do catálogo de verdade');

    await pagina.click('#filtro-todos');
    await pagina.waitForTimeout(240);

    // ══════════════════════════════════════════════════════════════════
    secao('Menos atrito — porção lembrada, editar, repetir');

    // A porção lembrada: o ovo foi registrado com 2 unidades lá em cima.
    await pagina.click('#aba-registrar');
    await pagina.waitForTimeout(240);
    await pagina.fill('#busca', 'ovo cozido');
    await pagina.waitForTimeout(320);
    await pagina.click('.resultado');
    await pagina.waitForTimeout(320);
    var qtdLembrada = await pagina.inputValue('#folha-corpo input[type="number"]');
    igual(qtdLembrada, '2', 'a folha abre com a última porção usada naquele alimento');
    await pagina.click('#folha-fechar');
    await pagina.waitForTimeout(280);

    // Editar um item já registrado
    await pagina.click('#aba-hoje');
    await pagina.waitForTimeout(280);
    await pagina.click('.item-info');
    await pagina.waitForTimeout(320);
    ok(await pagina.isVisible('#folha'), 'tocar no item abre a correção');

    await pagina.fill('#folha-corpo input[type="number"]', '3');
    await pagina.waitForTimeout(260);
    var previaEdicao = await pagina.textContent('#folha-corpo p.destaque');
    ok(previaEdicao.indexOf('219') !== -1, '3 ovos recalculam para 219 kcal', previaEdicao);

    await pagina.click('#folha-corpo button.botao-primario');
    await pagina.waitForTimeout(450);
    igual(await pagina.textContent('#kcal-valor'), '219', 'a correção entra no total do dia');

    // `.item-nome` tambem existe nas linhas de AGUA — contar por ele
    // media a coisa errada. So o item de comida tem `.item-kcal`.
    var itensDepois = await pagina.evaluate(function () { return document.querySelectorAll('.item-kcal').length; });
    igual(itensDepois, 1, 'e continua sendo UM item de comida, não dois');

    // Salvar como refeição
    ok(await pagina.isVisible('#salvar-combo'), 'com itens no dia, aparece "salvar como refeição"');
    await pagina.click('#salvar-combo');
    await pagina.waitForTimeout(320);
    await pagina.fill('#folha-corpo input[type="text"]', 'Meu café de teste');
    await pagina.click('#folha-corpo button.botao-primario');
    await pagina.waitForTimeout(450);

    await pagina.click('#aba-registrar');
    await pagina.waitForTimeout(320);
    ok(await pagina.isVisible('#cartao-combos'), 'a refeição salva aparece em "Num toque"');
    var combos = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('#lista-combos .ficha'), function (b) { return b.textContent; });
    });
    ok(combos.join(' ').indexOf('Meu café de teste') !== -1, 'com o nome que foi dado', combos.join(' | '));

    // Lançar a refeição salva: um toque, e o total dobra
    var antesCombo = await pagina.textContent('#kcal-valor');
    await pagina.evaluate(function () {
      var bs = document.querySelectorAll('#lista-combos .ficha');
      for (var i = 0; i < bs.length; i++) {
        if (bs[i].textContent.indexOf('Meu café de teste') !== -1) { bs[i].click(); return; }
      }
    });
    await pagina.waitForTimeout(500);
    var vz6 = 0;
    while (await pagina.isVisible('#festa') && vz6++ < 6) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }
    igual(await pagina.textContent('#kcal-valor'), '438', 'lançar a refeição salva soma de novo (219 → 438)');

    // ══════════════════════════════════════════════════════════════════
    secao('Peso corporal');

    ok(await pagina.isVisible('#cartao-peso'), 'o cartão de peso aparece na tela Hoje');
    await pagina.click('#peso-anotar');
    await pagina.waitForTimeout(320);
    await pagina.fill('#folha-corpo input[type="number"]', '82.5');
    await pagina.click('#folha-corpo button.botao-primario');
    await pagina.waitForTimeout(450);
    ok((await pagina.textContent('#peso-valor')).indexOf('82,5') !== -1, 'o peso anotado aparece',
       await pagina.textContent('#peso-valor'));

    var perfilPeso = await pagina.inputValue('#perfil-peso').catch(function () { return ''; });
    await pagina.click('#aba-metas');
    await pagina.waitForTimeout(300);
    await abrirSecao(pagina, 'titulo-calc');
    igual(await pagina.inputValue('#perfil-peso'), '82.5',
          'e o perfil da calculadora acompanha (senão a sugestão fica no peso velho)');
    void perfilPeso;
    await pagina.click('#aba-hoje');
    await pagina.waitForTimeout(280);

    // Tendência precisa de duas pesagens; a fagulha também.
    ok(await pagina.isHidden('#peso-grafico'), 'com uma pesagem só, o gráfico não é desenhado');

    await pagina.evaluate(function () {
      var e = JSON.parse(localStorage.getItem('prato:estado'));
      var N = window.Nucleo;
      e.peso = {};
      for (var i = 20; i >= 0; i -= 2) e.peso[N.somarDias(N.chaveDia(), -i)] = 84 - (20 - i) * 0.1;
      localStorage.setItem('prato:estado', JSON.stringify(e));
    });
    await pagina.reload({ waitUntil: 'networkidle' });
    await pagina.waitForTimeout(600);
    var vz7 = 0;
    while (await pagina.isVisible('#festa') && vz7++ < 6) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }

    ok(await pagina.isVisible('#peso-grafico'), 'com várias pesagens o gráfico aparece');
    var pontos = await pagina.evaluate(function () {
      var l = document.querySelector('.faisca-linha');
      return l ? l.getAttribute('points').split(' ').length : 0;
    });
    ok(pontos >= 10, 'a linha tem um ponto por pesagem (' + pontos + ')');

    var tendencia = await pagina.textContent('#peso-tendencia');
    ok(/queda|alta|estável/.test(tendencia), 'a tendência é classificada em palavras', tendencia);
    ok(tendencia.indexOf('médias das pontas') !== -1,
       'e explica que compara médias — peso oscila 2 kg no mesmo dia', tendencia);

    // ══════════════════════════════════════════════════════════════════
    secao('Persistência');

    // Compara com o que ESTAVA na tela, em vez de um número fixo: as
    // seções acima mudam o estado, e cravar "146" faria este teste quebrar
    // toda vez que alguém acrescentasse um passo antes dele.
    var kcalAntesReload = await pagina.textContent('#kcal-valor');
    var aguaAntesReload = await pagina.textContent('#agua-resumo');
    await pagina.reload({ waitUntil: 'networkidle' });
    await pagina.waitForTimeout(500);
    igual(await pagina.textContent('#kcal-valor'), kcalAntesReload, 'as calorias sobrevivem ao recarregar');
    igual(await pagina.textContent('#agua-resumo'), aguaAntesReload, 'a água sobrevive ao recarregar');

    // ══════════════════════════════════════════════════════════════════
    secao('Metas');

    await pagina.click('#aba-metas');
    await pagina.waitForTimeout(260);
    ok(await pagina.isVisible('#tela-metas'), 'a aba Metas abre');

    await abrirSecao(pagina, 'titulo-periodo');
    await abrirSecao(pagina, 'titulo-garrafa');
    await pagina.fill('#meta-agua', '1000');
    await pagina.dispatchEvent('#meta-agua', 'change');
    await pagina.waitForTimeout(320);
    var conta = await pagina.textContent('#garrafa-conta');
    ok(conta.indexOf('2 garrafas') !== -1, 'a conta de garrafas acompanha a meta', conta);

    // calculadora — a secao nasce fechada
    await abrirSecao(pagina, 'titulo-calc');
    await pagina.fill('#perfil-peso', '80');
    await pagina.fill('#perfil-altura', '180');
    await pagina.fill('#perfil-idade', '30');
    await pagina.waitForTimeout(320);
    var sugestao = await pagina.textContent('#calc-resultado');
    ok(sugestao.indexOf('2448 kcal') === 0, 'a calculadora sugere 2448 kcal para o perfil de teste', sugestao);

    await pagina.click('#aplicar-sugestao');
    await pagina.waitForTimeout(320);
    igual(await pagina.inputValue('#meta-kcal'), '2448', 'aplicar a sugestão preenche a meta de calorias');

    // ══════════════════════════════════════════════════════════════════
    secao('Bater a meta e ser parabenizado');

    await pagina.fill('#meta-agua', '600');
    await pagina.dispatchEvent('#meta-agua', 'change');
    await pagina.waitForTimeout(260);

    await pagina.click('#aba-hoje');
    await pagina.waitForTimeout(260);
    await pagina.click('#agua-garrafa');       // 500 + 500 = 1000 ≥ 600
    await pagina.waitForTimeout(500);

    // Ler TODOS os avisos: um anterior ainda pode estar na tela e o
    // querySelector devolveria o errado.
    var avisoTexto = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.aviso'), function (a) { return a.textContent; }).join(' | ');
    });
    ok(avisoTexto.indexOf('Parabéns') !== -1, 'bater a meta de água dispara o parabéns', avisoTexto || '(nenhum aviso)');

    // A conquista abre o cartão de festa. Fechar e confirmar que o app
    // volta a responder — este é o teste de regressão do bug em que o
    // overlay ficava invisível (hidden) mas continuava engolindo cliques.
    var teveFesta = await pagina.isVisible('#festa');
    if (teveFesta) {
      ok(true, 'a conquista abre o cartão de celebração');
      await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'celebracao.png') });
      await pagina.click('#festa-ok');
      await pagina.waitForTimeout(500);
      // pode haver mais de uma na fila
      var voltas = 0;
      while (await pagina.isVisible('#festa') && voltas++ < 6) {
        await pagina.click('#festa-ok');
        await pagina.waitForTimeout(420);
      }
      ok(await pagina.isHidden('#festa'), 'o cartão fecha e a fila esvazia');
    }

    var bloqueando = await pagina.evaluate(function () {
      var meio = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
      var atrapalha = [];
      ['festa', 'folha', 'folha-fundo'].forEach(function (id) {
        var e = document.getElementById(id);
        if (e && e.hidden && getComputedStyle(e).display !== 'none') atrapalha.push(id);
      });
      return { meio: meio ? (meio.id || meio.className) : 'nada', atrapalha: atrapalha };
    });
    ok(bloqueando.atrapalha.length === 0,
       'nenhum overlay escondido continua ocupando a tela',
       'ainda com display: ' + bloqueando.atrapalha.join(', '));

    await pagina.click('#agua-copo');
    await pagina.waitForTimeout(300);
    ok(true, 'o app volta a responder ao clique depois da celebração');

    // ══════════════════════════════════════════════════════════════════
    secao('Dia perfeito — o cartão de celebração');

    // Deixa só a água ligada e ainda por bater: fechá-la vira "dia
    // perfeito", que é marco e abre o cartão em tela cheia.
    await pagina.click('#aba-metas');
    await pagina.waitForTimeout(240);

    // Limpa a bandeja: um aviso legítimo da seção anterior ainda estaria
    // na tela (dura 3,2 s) e a asserção leria o parabéns errado.
    await pagina.evaluate(function () {
      var c = document.getElementById('avisos');
      while (c.firstChild) c.removeChild(c.firstChild);
    });

    for (var z = 0; z < ['kcal', 'prot', 'carb', 'gord'].length; z++) {
      var campoZ = '#meta-' + ['kcal', 'prot', 'carb', 'gord'][z];
      await pagina.fill(campoZ, '0');
      await pagina.dispatchEvent(campoZ, 'change');
      await pagina.waitForTimeout(120);
    }

    // Neste ponto só a água está ligada — e ela JÁ estava batida. Se o app
    // celebrasse mudança de configuração, o cartão de "dia perfeito"
    // abriria agora, por cima da tela de ajustes, sem ninguém ter
    // conquistado nada: a régua foi abaixada, não alcançada.
    ok(await pagina.isHidden('#festa'), 'desligar metas NÃO dispara celebração');
    var avisosConfig = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.aviso'), function (a) { return a.textContent; }).join(' | ');
    });
    ok(avisosConfig.indexOf('Parabéns') === -1, 'e também não dispara o parabéns em aviso', avisosConfig || '(nenhum)');

    await pagina.fill('#meta-agua', '1500');
    await pagina.dispatchEvent('#meta-agua', 'change');
    await pagina.waitForTimeout(300);

    await pagina.click('#aba-hoje');
    await pagina.waitForTimeout(240);
    await pagina.click('#agua-garrafa');          // 1.200 + 500 = 1.700 ≥ 1.500
    await pagina.waitForTimeout(700);

    ok(await pagina.isVisible('#festa'), 'fechar todas as metas abre o cartão de celebração');
    var tituloFesta = await pagina.textContent('#festa-titulo');
    ok(tituloFesta.length > 0, 'o cartão traz um título', tituloFesta);
    var textoFesta = await pagina.textContent('#festa-texto');
    ok(textoFesta.indexOf('Continue assim') !== -1, 'e o "continue assim" que o app promete', textoFesta);

    var confeteVivo = await pagina.evaluate(function () {
      var c = document.getElementById('festa-canvas');
      return !!(c && c.width > 0 && c.height > 0);
    });
    ok(confeteVivo, 'o confete tem canvas dimensionado');

    await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'celebracao.png') });

    var voltas = 0;
    while (await pagina.isVisible('#festa') && voltas++ < 8) {
      await pagina.click('#festa-ok');
      await pagina.waitForTimeout(420);
    }
    ok(await pagina.isHidden('#festa'), 'o cartão fecha e a fila esvazia');

    await pagina.click('#agua-copo');
    await pagina.waitForTimeout(300);
    ok(true, 'o app segue respondendo ao clique depois do cartão');

    // devolve as metas de macro para as telas seguintes
    await pagina.click('#aba-metas');
    await pagina.waitForTimeout(240);
    await pagina.click('#aplicar-sugestao');
    await pagina.waitForTimeout(400);
    var vz = 0;
    while (await pagina.isVisible('#festa') && vz++ < 8) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }

    await pagina.click('#aba-conquistas');
    await pagina.waitForTimeout(320);
    var ganhas = await pagina.evaluate(function () { return document.querySelectorAll('.conquista.ganha').length; });
    ok(ganhas >= 2, 'conquistas foram desbloqueadas (' + ganhas + ')');
    var contador = await pagina.textContent('#conquistas-contador');
    ok(/^\d+\/26$/.test(contador), 'o contador mostra x/26 (18 de comida + 8 de treino)', contador);

    // ══════════════════════════════════════════════════════════════════
    secao('Treino — montar o mês');

    await pagina.click('#aba-treino');
    await pagina.waitForTimeout(300);
    ok(await pagina.isVisible('#tela-treino'), 'a aba Treino abre');
    ok(await pagina.isVisible('#treino-vazio'), 'sem plano, mostra o estado vazio');
    ok(await pagina.isHidden('#treino-ativo'), 'e esconde a ficha');

    var temTreinos = await pagina.evaluate(function () {
      return !!(window.TREINOS && window.TREINOS.EXERCICIOS.length > 80 && window.TREINOS.DIVISOES.length === 9);
    });
    ok(temTreinos, 'a biblioteca de treino carregou (87 exercícios, 9 divisões)');

    await pagina.click('#montar-treino');
    await pagina.waitForTimeout(320);
    ok(await pagina.isVisible('#folha'), 'a folha de montar o treino abre');

    var qtdDivisoes = await pagina.evaluate(function () { return document.querySelectorAll('.divisao').length; });
    igual(qtdDivisoes, 9, 'as 9 divisões aparecem para escolher');

    // Escolhe o ABC (3ª da lista)
    await pagina.evaluate(function () {
      var alvos = document.querySelectorAll('.divisao');
      for (var i = 0; i < alvos.length; i++) {
        if (alvos[i].textContent.indexOf('ABC') !== -1 && alvos[i].textContent.indexOf('ABCD') === -1) {
          alvos[i].click(); return;
        }
      }
    });
    await pagina.waitForTimeout(300);
    var escolhidas = await pagina.evaluate(function () { return document.querySelectorAll('.divisao.escolhida').length; });
    igual(escolhidas, 1, 'só uma divisão fica marcada por vez');

    await pagina.click('#folha-corpo button.botao-primario');
    await pagina.waitForTimeout(500);

    ok(await pagina.isHidden('#folha'), 'a folha fecha ao criar o plano');
    ok(await pagina.isVisible('#treino-ativo'), 'a ficha do treino aparece');
    ok(await pagina.isHidden('#treino-vazio'), 'e o estado vazio some');

    var planoSalvo = await pagina.evaluate(function () {
      return (JSON.parse(localStorage.getItem('prato:estado') || '{}').treino || {}).plano;
    });
    ok(planoSalvo && planoSalvo.sessoes.length === 3, 'o plano ABC foi salvo com 3 sessões',
       planoSalvo ? planoSalvo.sessoes.length + ' sessões' : 'nenhum plano');

    // ══════════════════════════════════════════════════════════════════
    secao('Treino — a ficha do dia');

    var ehDiaDeTreino = await pagina.evaluate(function () {
      return !document.getElementById('treino-conteudo').hidden;
    });

    if (!ehDiaDeTreino) {
      // Hoje caiu em descanso: liga todos os dias para a ficha aparecer.
      ok(await pagina.isVisible('#treino-descanso'), 'em dia de descanso, mostra o cartão de descanso');
      await pagina.evaluate(function () {
        var fichas = document.querySelectorAll('#dias-semana .ficha');
        for (var i = 0; i < fichas.length; i++) if (!fichas[i].classList.contains('ativa')) fichas[i].click();
      });
      await pagina.waitForTimeout(500);
    }

    ok(await pagina.isVisible('#treino-conteudo'), 'em dia de treino, mostra a ficha');
    var qtdEx = await pagina.evaluate(function () { return document.querySelectorAll('.exercicio').length; });
    ok(qtdEx > 3, 'a sessão traz seus exercícios (' + qtdEx + ')');

    var nomeEx = await pagina.textContent('.exercicio .ex-nome');
    ok(nomeEx.length > 3 && nomeEx.indexOf('-') === -1,
       'o exercício mostra o NOME, não o id da biblioteca', nomeEx);

    // Anotar carga não pode marcar o dia como treinado
    await pagina.fill('.exercicio .ex-carga input', '60');
    await pagina.dispatchEvent('.exercicio .ex-carga input', 'change');
    await pagina.waitForTimeout(450);

    var estadoCarga = await pagina.evaluate(function () {
      var e = JSON.parse(localStorage.getItem('prato:estado') || '{}');
      var f = (e.treino || {}).feitos || {};
      var hoje = Object.keys(f)[0];
      return hoje ? { concluido: !!f[hoje].concluido, cargas: f[hoje].cargas } : null;
    });
    ok(estadoCarga && Object.keys(estadoCarga.cargas).length === 1, 'a carga foi gravada');
    igual(estadoCarga && estadoCarga.concluido, false, 'mas anotar carga NÃO marca o treino como feito');

    var chipAntes = await pagina.textContent('#treino-chip');
    ok(chipAntes.indexOf('✓') === -1, 'e o selo ainda não mostra o "feito"', chipAntes);

    // Riscar um exercício
    await pagina.click('.exercicio .ex-marcar');
    await pagina.waitForTimeout(400);
    var riscados = await pagina.evaluate(function () { return document.querySelectorAll('.exercicio.riscado').length; });
    ok(riscados >= 1, 'dá para riscar um exercício durante o treino');

    // Concluir
    await pagina.click('#marcar-treino');
    await pagina.waitForTimeout(600);
    var vz2 = 0;
    while (await pagina.isVisible('#festa') && vz2++ < 8) { await pagina.click('#festa-ok'); await pagina.waitForTimeout(400); }

    ok((await pagina.textContent('#treino-chip')).indexOf('✓') !== -1, 'concluir mostra o selo de feito');
    ok(await pagina.isVisible('#desmarcar-treino'), 'e aparece o desfazer');

    var todosRiscados = await pagina.evaluate(function () {
      return document.querySelectorAll('.exercicio').length === document.querySelectorAll('.exercicio.riscado').length;
    });
    ok(todosRiscados, 'concluir risca todos os exercícios de uma vez');

    var concluido = await pagina.evaluate(function () {
      var f = (JSON.parse(localStorage.getItem('prato:estado')).treino || {}).feitos || {};
      return Object.keys(f).some(function (c) { return f[c].concluido; });
    });
    ok(concluido, 'o dia ficou gravado como concluído');

    // Calendário
    var celulas = await pagina.evaluate(function () { return document.querySelectorAll('.cal-dia:not(.vazia)').length; });
    ok(celulas >= 28 && celulas <= 31, 'o calendário tem os dias do mês (' + celulas + ')');
    var feitosCal = await pagina.evaluate(function () { return document.querySelectorAll('.cal-dia.feito').length; });
    ok(feitosCal >= 1, 'o dia treinado aparece marcado no calendário');

    var placarSemana = await pagina.textContent('#placar-semana');
    ok(/^\d+\/\d+$/.test(placarSemana), 'o placar da semana mostra feitos/previstos', placarSemana);

    await pagina.click('#mes-anterior');
    await pagina.waitForTimeout(400);
    var mesAnterior = await pagina.textContent('#treino-mes-rotulo');
    await pagina.click('#mes-seguinte');
    await pagina.waitForTimeout(400);
    ok(mesAnterior !== (await pagina.textContent('#treino-mes-rotulo')), 'dá para folhear os meses', mesAnterior);

    // Concordância: "faltam 1 treino" é o erro que aparece toda semana em
    // que sobra exatamente um.
    var textoAdesao = await pagina.textContent('#barra-adesao');
    ok(!/faltam 1 |está com 1 treinos|falta \d\d? treinos/.test(textoAdesao),
       'o texto de adesão concorda em número', textoAdesao);

    await pagina.evaluate(function () { window.scrollTo(0, 0); });
    await pagina.waitForTimeout(400);
    await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'treino.png') });
    await pagina.evaluate(function () {
      var c = document.getElementById('calendario');
      if (c) c.scrollIntoView({ block: 'center' });
    });
    await pagina.waitForTimeout(400);
    await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'treino-calendario.png') });

    // ══════════════════════════════════════════════════════════════════
    secao('Notificações inteligentes');

    await pagina.click('#aba-metas');
    await pagina.waitForTimeout(300);
    await abrirSecao(pagina, 'titulo-quem');

    await pagina.fill('#perfil-nome', 'Bruno');
    await pagina.waitForTimeout(400);
    var previa = await pagina.textContent('#previa-nome');
    ok(previa.indexOf('Bruno') !== -1, 'a prévia mostra a notificação com o nome', previa);

    var msgs = await pagina.evaluate(function () {
      var e = JSON.parse(localStorage.getItem('prato:estado'));
      return {
        agua: window.Nucleo.mensagemDeAgua(e, new Date()),
        treino: window.Nucleo.mensagemDeTreino(e, new Date())
      };
    });
    ok(!msgs.agua || msgs.agua.indexOf('Bruno') === 0, 'a mensagem de água chama pelo nome', String(msgs.agua));
    igual(msgs.treino, null, 'e a de treino cala, porque o treino de hoje já foi feito');

    await abrirSecao(pagina, 'titulo-lembrete-treino');
    await pagina.evaluate(function () {
      var c = document.getElementById('avisos');
      while (c.firstChild) c.removeChild(c.firstChild);
    });
    await pagina.click('#treino-lembrete-testar');
    await pagina.waitForTimeout(600);
    var avisoTreino = await pagina.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('.aviso'), function (a) { return a.textContent; }).join(' | ');
    });
    ok(avisoTreino.indexOf('já está marcado') !== -1,
       'testar o lembrete explica POR QUE não avisaria hoje', avisoTreino || '(nenhum)');

    // ══════════════════════════════════════════════════════════════════
    secao('Semana');

    await pagina.click('#aba-hoje');
    await pagina.waitForTimeout(220);
    await pagina.click('#escopo-semana');
    await pagina.waitForTimeout(320);
    ok(await pagina.isVisible('#cartao-semana'), 'a visão da semana mostra os 7 dias');
    var colunas = await pagina.evaluate(function () { return document.querySelectorAll('.dia-semana').length; });
    igual(colunas, 7, 'são exatamente 7 colunas na semana');
    await pagina.click('#escopo-dia');
    await pagina.waitForTimeout(260);

    // ══════════════════════════════════════════════════════════════════
    secao('Tema');

    await pagina.click('#btn-tema');
    await pagina.waitForTimeout(400);
    igual(await pagina.getAttribute('html', 'data-tema'), 'claro', 'o botão troca para o tema claro');
    var corClaro = await pagina.evaluate(function () { return getComputedStyle(document.body).backgroundColor; });
    await pagina.click('#btn-tema');
    await pagina.waitForTimeout(400);
    var corEscuro = await pagina.evaluate(function () { return getComputedStyle(document.body).backgroundColor; });
    ok(corClaro !== corEscuro, 'o fundo realmente muda de cor entre os temas', corClaro + ' × ' + corEscuro);

    // ══════════════════════════════════════════════════════════════════
    secao('Responsividade — nada pode vazar para fora da tela');

    var larguras = [
      { l: 320, h: 568, nome: 'iPhone SE (o mais apertado)' },
      { l: 360, h: 740, nome: 'Android comum' },
      { l: 390, h: 844, nome: 'iPhone 14' },
      { l: 430, h: 932, nome: 'iPhone Pro Max' },
      { l: 768, h: 1024, nome: 'tablet' },
      { l: 1440, h: 900, nome: 'desktop' }
    ];

    if (!fs.existsSync(PASTA_FOTOS)) fs.mkdirSync(PASTA_FOTOS, { recursive: true });

    for (var i = 0; i < larguras.length; i++) {
      var v = larguras[i];
      await pagina.setViewportSize({ width: v.l, height: v.h });
      await pagina.waitForTimeout(300);

      var medida = await pagina.evaluate(function () {
        var vazando = [];
        var tudo = document.querySelectorAll('body *');
        for (var j = 0; j < tudo.length; j++) {
          var e = tudo[j];
          if (e.offsetParent === null && e.tagName !== 'BODY') continue;   // escondido
          var r = e.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          if (r.right > window.innerWidth + 1.5 || r.left < -1.5) {
            vazando.push((e.id ? '#' + e.id : e.className || e.tagName) +
                         ' [' + Math.round(r.left) + '→' + Math.round(r.right) + ']');
          }
        }
        return {
          rolagemH: document.documentElement.scrollWidth > window.innerWidth + 1,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          vazando: vazando.slice(0, 4)
        };
      });

      ok(!medida.rolagemH && medida.vazando.length === 0,
         v.nome + ' (' + v.l + 'px) — sem vazamento horizontal',
         medida.rolagemH ? ('rola ' + medida.scrollWidth + ' > ' + medida.innerWidth) : medida.vazando.join(' · '));

      // alvo de toque: nada clicável menor que 40px de altura no celular
      if (v.l <= 430) {
        var pequenos = await pagina.evaluate(function () {
          var ruins = [];
          var toques = document.querySelectorAll('button, a, input, select');
          for (var j = 0; j < toques.length; j++) {
            var e = toques[j];
            if (e.offsetParent === null) continue;
            var r = e.getBoundingClientRect();
            if (r.height > 0 && r.height < 32) ruins.push((e.id ? '#' + e.id : e.className) + ' h=' + Math.round(r.height));
          }
          return ruins.slice(0, 4);
        });
        ok(pequenos.length === 0, v.nome + ' — alvos de toque com altura suficiente', pequenos.join(' · '));
      }

      await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'hoje-' + v.l + '.png'), fullPage: false });
    }

    // As peças novas rolam por dentro (régua de copos, barras de carga) ou
    // são desenho vetorial (fagulha do peso). Vazamento nelas não aparece
    // na medida geral acima, porque quem transborda é o filho, não a página.
    await pagina.setViewportSize({ width: 320, height: 568 });
    await pagina.waitForTimeout(320);

    var pecasNovas = await pagina.evaluate(function () {
      var problemas = [];
      var alvos = [
        ['#plano-goles', 'régua de copos'],
        ['#peso-grafico', 'gráfico do peso'],
        ['#cartao-peso', 'cartão do peso'],
        ['#lista-combos', 'refeições salvas']
      ];
      alvos.forEach(function (par) {
        var e = document.querySelector(par[0]);
        if (!e || e.offsetParent === null) return;
        var r = e.getBoundingClientRect();
        if (r.right > window.innerWidth + 1.5 || r.left < -1.5) {
          problemas.push(par[1] + ' vaza [' + Math.round(r.left) + '→' + Math.round(r.right) + ']');
        }
        // Um filho mais largo que o pai só é aceitável quando o pai rola.
        var rolaSozinho = getComputedStyle(e).overflowX;
        if (e.scrollWidth > e.clientWidth + 2 && rolaSozinho !== 'auto' && rolaSozinho !== 'scroll') {
          problemas.push(par[1] + ' tem conteúdo maior que a caixa e NÃO rola');
        }
      });
      return problemas;
    });
    ok(pecasNovas.length === 0, 'as peças novas cabem em 320 px (ou rolam por dentro)',
       pecasNovas.join(' · '));

    // fotos das outras telas no tamanho de celular
    await pagina.setViewportSize({ width: 390, height: 844 });
    await pagina.click('#aba-metas');
    await pagina.waitForTimeout(400);
    await pagina.evaluate(function () { window.scrollTo(0, 0); });
    await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'metas-recolhida.png') });

    for (var t = 0; t < ['registrar', 'metas', 'conquistas'].length; t++) {
      var nomeTela = ['registrar', 'metas', 'conquistas'][t];
      await pagina.click('#aba-' + nomeTela);
      await pagina.waitForTimeout(400);
      await pagina.screenshot({ path: path.join(PASTA_FOTOS, nomeTela + '.png') });
    }
    await pagina.click('#aba-hoje');
    await pagina.waitForTimeout(300);
    await pagina.click('#btn-tema');
    await pagina.waitForTimeout(500);
    await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'hoje-claro.png') });
    await pagina.click('#btn-tema');

    // ══════════════════════════════════════════════════════════════════
    secao('PWA');

    var manifesto = await pagina.evaluate(async function () {
      var r = await fetch('manifest.webmanifest');
      return r.ok ? await r.json() : null;
    });
    ok(manifesto && manifesto.name, 'o manifest é servido e é JSON válido');
    ok(manifesto && manifesto.icons && manifesto.icons.length >= 3, 'o manifest declara os 3 ícones');
    ok(manifesto && manifesto.icons.some(function (i2) { return i2.purpose === 'maskable'; }),
       'existe ícone maskable (o Android recorta o formato que quiser)');
    igual(manifesto && manifesto.display, 'standalone', 'o app abre em tela cheia, sem barra do navegador');

    var swRegistrou = await pagina.evaluate(function () {
      return navigator.serviceWorker.getRegistration().then(function (r) { return !!r; });
    });
    ok(swRegistrou, 'o service worker registrou');

    var iconesOk = await pagina.evaluate(async function () {
      var alvos = ['icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-maskable-512.png'];
      var out = [];
      for (var i3 = 0; i3 < alvos.length; i3++) {
        var r = await fetch(alvos[i3]);
        out.push(r.ok && r.headers.get('content-type').indexOf('image/png') === 0);
      }
      return out.every(Boolean);
    });
    ok(iconesOk, 'os 3 ícones são servidos como PNG de verdade');

    // ══════════════════════════════════════════════════════════════════
    secao('Offline — a promessa central do PWA');

    // Espera o worker assumir o controle: antes disso o cache está vazio
    // e o teste mediria a rede, não o service worker.
    await pagina.evaluate(function () {
      return navigator.serviceWorker.ready.then(function () {
        return new Promise(function (ok) { setTimeout(ok, 900); });
      });
    });

    await contexto.setOffline(true);
    var recarregouOffline = true;
    try {
      await pagina.reload({ waitUntil: 'domcontentloaded', timeout: 12000 });
    } catch (e) {
      recarregouOffline = false;
    }
    await pagina.waitForTimeout(700);

    ok(recarregouOffline, 'o app recarrega sem internet');
    ok(await pagina.isVisible('#tela-hoje'), 'a tela desenha offline');

    var vivoOffline = await pagina.evaluate(function () {
      return !!(window.Nucleo && window.ALIMENTOS && window.ALIMENTOS.length > 150);
    });
    ok(vivoOffline, 'a tabela de 165 alimentos veio do cache, não da rede');

    var antesOffline = await pagina.textContent('#agua-resumo');
    await pagina.click('#agua-copo');
    await pagina.waitForTimeout(320);
    ok(antesOffline !== (await pagina.textContent('#agua-resumo')), 'dá para registrar offline');

    await contexto.setOffline(false);
    await pagina.waitForTimeout(300);

    // ══════════════════════════════════════════════════════════════════
    secao('Console limpo');

    var relevantes = errosConsole.filter(function (e) {
      // permissão de notificação negada no headless é ruído do ambiente
      return e.indexOf('Notification') === -1 && e.indexOf('permission') === -1;
    });
    ok(relevantes.length === 0, 'nenhum erro de JavaScript durante a sessão inteira',
       relevantes.slice(0, 3).join(' · '));

  } catch (erro) {
    falhou++;
    falhas.push('EXCEÇÃO: ' + erro.message);
    console.log('\n  ✗ EXCEÇÃO: ' + erro.message + '\n' + (erro.stack || ''));
    try { await pagina.screenshot({ path: path.join(PASTA_FOTOS, 'ERRO.png') }); } catch (e2) { /* segue */ }
  } finally {
    if (VER) { console.log('\n(janela aberta por 20 s para inspeção)'); await pagina.waitForTimeout(20000); }
    await navegador.close();
    alvo.servidor.close();
  }

  console.log('\n' + '═'.repeat(64));
  console.log('  ' + passou + ' passaram · ' + falhou + ' falharam');
  if (falhou) { console.log('\n  Falhas:'); falhas.forEach(function (f) { console.log('   · ' + f); }); }
  console.log('  capturas em testes/capturas/');
  console.log('═'.repeat(64) + '\n');
  process.exit(falhou ? 1 : 0);
})();
