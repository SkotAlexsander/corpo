/* Prato — aplicação
 *
 * Camada de interface: estado, telas, eventos. Nenhuma conta acontece
 * aqui — quem calcula é o `nucleo.js`. Se você precisou somar alguma
 * coisa neste arquivo, provavelmente a função devia estar lá.
 *
 * Regra que vale para o arquivo inteiro: nome digitado pelo usuário
 * entra por `textContent`, nunca por `innerHTML`.
 */
(function () {
  'use strict';

  var N = window.Nucleo;
  var TABELA = window.ALIMENTOS || [];
  var T = window.TREINOS || { GRUPOS: {}, EXERCICIOS: [], DIVISOES: [], OBJETIVOS: {},
                              exercicioPorId: function () { return null; },
                              divisaoPorId: function () { return null; } };
  var CHAVE_DISCO = 'prato:estado';

  var NOME_DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

  var REFEICOES = [
    { id: 'cafe',         nome: 'Café da manhã',    emoji: '☕', ate: 10 },
    { id: 'lanche-manha', nome: 'Lanche da manhã',  emoji: '🍎', ate: 12 },
    { id: 'almoco',       nome: 'Almoço',           emoji: '🍽️', ate: 15 },
    { id: 'lanche-tarde', nome: 'Lanche da tarde',  emoji: '🥪', ate: 18 },
    { id: 'jantar',       nome: 'Jantar',           emoji: '🌙', ate: 22 },
    { id: 'ceia',         nome: 'Ceia',             emoji: '🌛', ate: 24 }
  ];

  var PRESETS_GARRAFA = [350, 500, 600, 750, 1000, 1500];

  // ══════════════════════════════════════════════════════════════════════
  //  Estado
  // ══════════════════════════════════════════════════════════════════════

  var estado = carregar();
  var dataAtual = N.chaveDia();
  var escopo = 'dia';
  var filaFesta = [];
  var festaAberta = false;
  var ultimoDesfazer = null;
  var relogioLembrete = 0;

  function carregar() {
    try {
      var cru = localStorage.getItem(CHAVE_DISCO);
      return N.migrar(cru ? JSON.parse(cru) : null);
    } catch (e) {
      console.warn('Estado ilegível no disco, começando limpo.', e);
      return N.estadoInicial();
    }
  }

  function salvar() {
    try {
      localStorage.setItem(CHAVE_DISCO, JSON.stringify(estado));
      return true;
    } catch (e) {
      avisar('Não consegui salvar — o armazenamento do navegador está cheio.', 'ruim');
      console.error(e);
      return false;
    }
  }

  function registroDe(chave) {
    if (!estado.registros[chave]) {
      estado.registros[chave] = { refeicoes: [], agua: [], personalizadas: {} };
    }
    var r = estado.registros[chave];
    if (!Array.isArray(r.refeicoes)) r.refeicoes = [];
    if (!Array.isArray(r.agua)) r.agua = [];
    if (!r.personalizadas || typeof r.personalizadas !== 'object') r.personalizadas = {};
    return r;
  }

  function novoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /**
   * Joga fora os dias que ficaram sem nada dentro.
   *
   * `registroDe()` cria o dia na primeira leitura, então só folhear o
   * calendário para trás já deixava um registro vazio por dia visitado —
   * o estado crescia para sempre sem o usuário ter registrado nada.
   */
  function podarDiasVazios() {
    var chaves = Object.keys(estado.registros);
    for (var i = 0; i < chaves.length; i++) {
      var d = estado.registros[chaves[i]];
      if (!d) { delete estado.registros[chaves[i]]; continue; }
      var temComida = d.refeicoes && d.refeicoes.length;
      var temAgua = d.agua && d.agua.length;
      var temOutra = d.personalizadas && Object.keys(d.personalizadas).length;
      if (!temComida && !temAgua && !temOutra) delete estado.registros[chaves[i]];
    }
  }

  function agoraHHMM() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Atalhos de DOM
  // ══════════════════════════════════════════════════════════════════════

  function $(id) { return document.getElementById(id); }

  function el(tag, classe, texto) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined && texto !== null) e.textContent = String(texto);
    return e;
  }

  /**
   * Esvazia um nó — defensivo de propósito.
   *
   * Remover um campo que está com o foco dispara `blur`, e `blur` num
   * input alterado dispara `change`. Se o handler de `change` redesenhar a
   * lista, a limpeza acontece DENTRO da limpeza, e o nó que este laço
   * segurava já saiu: `removeChild` estoura com "no longer a child".
   * Conferir o pai antes de remover custa nada e mata a classe inteira.
   */
  function limpar(no) {
    while (no && no.firstChild) {
      var primeiro = no.firstChild;
      if (primeiro.parentNode !== no) break;
      no.removeChild(primeiro);
    }
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Mudança com celebração
  //
  //  Toda alteração passa por aqui: guardamos quais metas já estavam
  //  batidas ANTES, aplicamos a mudança, e comparamos DEPOIS. Assim o
  //  "parabéns" sai no momento em que a meta vira — e recarregar a
  //  página não repete a festa, porque recarregar não é mudança.
  // ══════════════════════════════════════════════════════════════════════

  function fotoDasMetas() {
    var totais = N.totaisDoDia(estado.registros[dataAtual]);
    var painel = N.painelDeMetas(estado, totais, 'dia');
    var mapa = {};
    for (var i = 0; i < painel.length; i++) mapa[painel[i].id] = painel[i].prog.batida;
    mapa.__perfeito = N.diaPerfeito(painel);
    return mapa;
  }

  /**
   * `celebrar: false` para mudanças de CONFIGURAÇÃO.
   *
   * Sem isso, desligar as metas uma a uma na tela de Metas dispara "Dia
   * perfeito" — porque na hora em que a última meta não batida é zerada,
   * todas as restantes estão batidas. Ninguém conquistou nada: a régua
   * foi abaixada. A bancada de navegador travou exatamente aí, com o
   * cartão de parabéns cobrindo a tela de ajustes.
   *
   * A medalha continua sendo registrada em silêncio (senão o estado ficaria
   * inconsistente com o que a tela de Conquistas calcula) — o que não
   * acontece é a festa.
   */
  function comMudanca(acao, opcoes) {
    var celebra = !opcoes || opcoes.celebrar !== false;
    var ehHoje = dataAtual === N.chaveDia();
    var antes = (celebra && ehHoje) ? fotoDasMetas() : null;
    var conquistasAntes = (estado.conquistas || []).slice();

    acao();
    podarDiasVazios();
    salvar();
    desenharTudo();

    if (celebra) {
      if (antes) celebrarMetas(antes, fotoDasMetas());
      celebrarConquistas(conquistasAntes);
    } else {
      estado.conquistas = N.conquistasMerecidas(estado, N.chaveDia());
      salvar();
      desenharConquistas();
    }
    reagendarLembrete();
    reagendarLembreteTreino();
  }

  var SEM_FESTA = { celebrar: false };

  function celebrarMetas(antes, depois) {
    var totais = N.totaisDoDia(estado.registros[dataAtual]);
    var painel = N.painelDeMetas(estado, totais, 'dia');

    for (var i = 0; i < painel.length; i++) {
      var m = painel[i];
      if (depois[m.id] && !antes[m.id]) {
        avisar('Parabéns! Meta de ' + m.nome.toLowerCase() + ' batida ' + m.emoji, 'bom');
      }
    }

    if (depois.__perfeito && !antes.__perfeito) {
      enfileirarFesta({
        emoji: '🏆',
        titulo: 'Dia perfeito!',
        texto: 'Você bateu todas as metas de hoje. Continue assim — é a repetição que constrói o resultado.'
      });
    }
  }

  function celebrarConquistas(antes) {
    var merecidas = N.conquistasMerecidas(estado, N.chaveDia());
    var jaTinha = {};
    for (var i = 0; i < antes.length; i++) jaTinha[antes[i]] = true;

    var novas = [];
    for (var j = 0; j < merecidas.length; j++) {
      if (!jaTinha[merecidas[j]]) novas.push(merecidas[j]);
    }
    if (!novas.length) return;

    estado.conquistas = merecidas;
    salvar();

    for (var k = 0; k < novas.length; k++) {
      var def = N.conquistaPorId(novas[k]);
      if (!def) continue;

      if (def.marco) {
        enfileirarFesta({
          emoji: def.emoji,
          titulo: def.nome,
          texto: def.desc + '. Continue assim!'
        });
      } else {
        // conquista de rotina não interrompe: sai como aviso na lateral
        avisar('🏅 Conquista: ' + def.nome + ' ' + def.emoji, 'bom');
      }
    }
    desenharConquistas();
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Avisos e festa
  // ══════════════════════════════════════════════════════════════════════

  function avisar(texto, tipo) {
    var caixa = $('avisos');
    var a = el('div', 'aviso' + (tipo ? ' ' + tipo : ''), texto);
    caixa.appendChild(a);
    setTimeout(function () {
      a.classList.add('saindo');
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 320);
    }, 3200);
  }

  function enfileirarFesta(dados) {
    filaFesta.push(dados);
    if (!festaAberta) proximaFesta();
  }

  function proximaFesta() {
    if (!filaFesta.length) { festaAberta = false; return; }
    festaAberta = true;
    var d = filaFesta.shift();

    $('festa-emoji').textContent = d.emoji;
    $('festa-titulo').textContent = d.titulo;
    $('festa-texto').textContent = d.texto;

    // Alguns cartões pedem uma ação (liberar bateria, por exemplo), não só
    // um "valeu". O botão extra some quando não há ação.
    var extra = $('festa-acao');
    if (d.acao) {
      extra.hidden = false;
      extra.textContent = d.acao.rotulo;
      extra.onclick = function () { d.acao.fn(); fecharFesta(); };
      $('festa-ok').textContent = 'agora não';
    } else {
      extra.hidden = true;
      extra.onclick = null;
      $('festa-ok').textContent = 'valeu!';
    }

    $('festa').hidden = false;

    if (window.Fundo) {
      window.Fundo.festejar($('festa-canvas'), coresDoTema());
    }
    tocarSino(true);
    $('festa-ok').focus();
  }

  function fecharFesta() {
    $('festa').hidden = true;
    if (window.Fundo) window.Fundo.pararFesta();
    setTimeout(proximaFesta, 220);
  }

  function coresDoTema() {
    var s = getComputedStyle(document.documentElement);
    return ['--agua', '--kcal', '--prot', '--carb', '--gord', '--pers']
      .map(function (t) { return s.getPropertyValue(t).trim(); })
      .filter(Boolean);
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Navegação
  // ══════════════════════════════════════════════════════════════════════

  function irPara(tela) {
    var telas = ['hoje', 'registrar', 'treino', 'metas', 'conquistas'];
    for (var i = 0; i < telas.length; i++) {
      var t = telas[i];
      $('tela-' + t).classList.toggle('ativa', t === tela);
      var aba = $('aba-' + t);
      aba.classList.toggle('ativa', t === tela);
      aba.setAttribute('aria-selected', t === tela ? 'true' : 'false');
    }
    if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    if (tela === 'registrar') setTimeout(function () { $('busca').focus(); }, 60);
    if (tela === 'conquistas') desenharConquistas();
    if (tela === 'metas') desenharMetas();
    if (tela === 'treino') desenharTreino();
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Tela: HOJE
  // ══════════════════════════════════════════════════════════════════════

  function chavesDoEscopo() {
    return escopo === 'semana' ? N.diasDaSemana(dataAtual) : [dataAtual];
  }

  function totaisAtuais() {
    return escopo === 'semana'
      ? N.totaisDoPeriodo(estado.registros, N.diasDaSemana(dataAtual))
      : N.totaisDoDia(estado.registros[dataAtual]);
  }

  function desenharHoje() {
    desenharBarraData();
    var totais = totaisAtuais();
    var painel = N.painelDeMetas(estado, totais, escopo);

    desenharAgua(totais, painel);
    desenharEnergia(totais, painel);
    desenharTreinoDoDia();
    desenharPeso();
    desenharPersonalizadas(painel);
    desenharSemana();
    desenharRefeicoes();
    atualizarChipSequencia();
    atualizarNivelDoFundo(painel);
  }

  function desenharBarraData() {
    var hoje = N.chaveDia();
    var texto;
    if (escopo === 'semana') {
      var dias = N.diasDaSemana(dataAtual);
      texto = N.rotuloDia(dias[0]) + ' — ' + N.rotuloDia(dias[6]);
    } else if (dataAtual === hoje) {
      texto = 'hoje · ' + N.rotuloDia(dataAtual);
    } else if (dataAtual === N.somarDias(hoje, -1)) {
      texto = 'ontem · ' + N.rotuloDia(dataAtual);
    } else {
      texto = N.rotuloDia(dataAtual);
    }
    $('texto-data').textContent = texto;
    $('dia-seguinte').disabled = dataAtual >= hoje;
    $('dia-seguinte').style.opacity = dataAtual >= hoje ? '.35' : '';
  }

  function desenharAgua(totais, painel) {
    var meta = null;
    for (var i = 0; i < painel.length; i++) if (painel[i].id === 'agua') meta = painel[i];

    var caixa = $('garrafas');
    limpar(caixa);

    if (!meta) {
      $('agua-resumo').textContent = N.fmtMl(totais.agua);
      $('agua-detalhe').textContent = 'Sem meta de água definida — ajuste em Metas para ver as garrafas.';
      return;
    }

    var g = N.garrafas(meta.prog.alvo, estado.garrafa, totais.agua);
    $('agua-resumo').textContent = N.fmtMl(totais.agua) + ' de ' + N.fmtMl(meta.prog.alvo);

    // Desenha as garrafas da meta MAIS as que passaram dela. Antes só
    // aparecia uma garrafa extra, independente de quantas tivessem sido
    // bebidas a mais — quem bebeu o dobro via o mesmo desenho de quem
    // passou um gole.
    var comParcial = g.cheias + (g.parcial > 0 ? 1 : 0);
    var mostrar = Math.min(Math.max(g.total, comParcial), 24);

    for (var b = 0; b < mostrar; b++) {
      var gar = el('span', 'garrafa');
      var enche = b < g.cheias ? 1 : (b === g.cheias ? g.parcial : 0);
      gar.style.setProperty('--enche', enche);
      if (enche >= 1) gar.classList.add('cheia');
      if (b >= g.total) gar.classList.add('excedente');
      caixa.appendChild(gar);
    }

    var naoCoube = Math.max(g.total, comParcial) - mostrar;
    if (naoCoube > 0) {
      var resto = el('span', 'detalhe', '+' + naoCoube);
      resto.style.alignSelf = 'center';
      caixa.appendChild(resto);
    }

    var texto;
    if (meta.prog.batida) {
      texto = 'Meta batida! ' + g.cheias + ' de ' + g.total + ' garrafas — e ainda sobrou fôlego.';
    } else {
      texto = g.cheias + ' de ' + g.total + ' garrafas · faltam ' + N.fmtMl(g.restanteMl) +
              ' (' + g.faltam + (g.faltam === 1 ? ' garrafa' : ' garrafas') + ')';
    }
    $('agua-detalhe').textContent = texto;
    $('agua-garrafa').textContent = '+ garrafa (' + N.fmtMl(estado.garrafa) + ')';
    $('agua-desfazer').hidden = !ultimoDesfazer;

    desenharPlanoDeGoles();
  }

  /**
   * A régua de copos que faltam hoje.
   *
   * Sem isto a mecânica só apareceria quando a notificação chegasse — e
   * quem abre o app às 9h não teria como saber que o dia já está dividido.
   */
  function desenharPlanoDeGoles() {
    var caixa = $('plano-goles');

    // O plano é de HOJE. Num dia passado ele não faz sentido, e na visão
    // de semana também não.
    if (escopo === 'semana' || dataAtual !== N.chaveDia()) { caixa.hidden = true; return; }

    var plano = N.planoDeGoles(estado, new Date());
    var resumo = N.resumoDoPlano(estado, new Date());

    // Sem copo pendente não há plano a mostrar. `resumoDoPlano` devolve
    // texto mesmo com a meta batida ("Meta batida…"), e confiar só nele
    // deixava o cartão aberto e vazio: sem copos, sem botões, só a moldura.
    // O que aconteceu com a meta do dia já está dito logo acima, em
    // `#agua-detalhe` — repetir aqui é ocupar espaço sem informar.
    if (!resumo || !plano.length) { caixa.hidden = true; return; }

    caixa.hidden = false;
    $('plano-resumo').textContent = resumo;

    var linha = $('plano-linha');
    limpar(linha);

    plano.slice(0, 12).forEach(function (g, i) {
      var item = el('div', 'gole' + (i === 0 ? ' proximo' : '') + (g.grande ? ' grande' : ''));
      item.appendChild(el('strong', null, N.fmtMl(g.ml)));
      item.appendChild(el('span', null, g.hora));
      item.title = 'Copo de ' + N.fmtMl(g.ml) + ' às ' + g.hora;
      linha.appendChild(item);
    });
    if (plano.length > 12) {
      var mais = el('div', 'gole', '+' + (plano.length - 12));
      linha.appendChild(mais);
    }

    var temCopo = plano.length > 0;
    $('gole-bebi').hidden = !temCopo;
    $('gole-pulei').hidden = !temCopo;
    if (temCopo) $('gole-bebi').textContent = '✓ bebi ' + N.fmtMl(plano[0].ml);
  }

  function desenharEnergia(totais, painel) {
    var kcal = null;
    for (var i = 0; i < painel.length; i++) if (painel[i].id === 'kcal') kcal = painel[i];

    var arco = $('anel-arco');
    var raio = 52;
    var volta = 2 * Math.PI * raio;
    arco.style.strokeDasharray = volta;

    $('kcal-valor').textContent = N.fmt(totais.kcal, 0);

    if (kcal) {
      var pct = Math.min(kcal.prog.pct, 1);
      arco.style.strokeDashoffset = volta * (1 - pct);
      arco.classList.toggle('batida', kcal.prog.batida);
      $('kcal-alvo').textContent = 'de ' + N.fmt(kcal.prog.alvo, 0);
      $('kcal-detalhe').textContent = kcal.prog.batida
        ? 'Meta de calorias atingida — ' + N.fmt(totais.kcal - kcal.prog.alvo, 0) + ' kcal acima do alvo.'
        : 'Faltam ' + N.fmt(kcal.prog.falta, 0) + ' kcal para fechar ' + (escopo === 'semana' ? 'a semana' : 'o dia') + '.';
    } else {
      arco.style.strokeDashoffset = volta;
      arco.classList.remove('batida');
      $('kcal-alvo').textContent = 'kcal';
      $('kcal-detalhe').textContent = 'Sem meta de calorias — só o acompanhamento.';
    }

    var alvoBarras = $('barras-macro');
    limpar(alvoBarras);
    var macros = painel.filter(function (m) { return m.id === 'prot' || m.id === 'carb' || m.id === 'gord'; });

    if (!macros.length) {
      var nota = el('p', 'detalhe', 'Defina proteína, carboidrato e gordura em Metas.');
      alvoBarras.appendChild(nota);
      return;
    }
    for (var j = 0; j < macros.length; j++) alvoBarras.appendChild(linhaDeBarra(macros[j]));
  }

  function linhaDeBarra(m, extras) {
    var linha = el('div', 'barra-linha');

    var topo = el('div', 'barra-topo');
    var nome = el('span', 'barra-nome');
    nome.appendChild(el('span', null, m.emoji));
    nome.appendChild(el('span', null, m.nome));
    topo.appendChild(nome);

    // Casas decimais só quando o número tem casas decimais: "2 porções",
    // não "2,0 porções". Metas personalizadas costumam ser contagem inteira.
    function casas(v) { return (Math.round(v * 10) / 10) % 1 === 0 ? 0 : 1; }

    var num = el('span', 'barra-num');
    num.appendChild(document.createTextNode(N.fmt(m.prog.total, casas(m.prog.total))));
    var sufixo = el('small', null, ' / ' + N.fmt(m.prog.alvo, casas(m.prog.alvo)) +
                                   (m.unidade ? ' ' + m.unidade : ''));
    num.appendChild(sufixo);
    topo.appendChild(num);
    linha.appendChild(topo);

    var trilho = el('div', 'barra-trilho');
    var preenche = el('div', 'barra-preenche');
    preenche.style.setProperty('--cor', 'var(--' + m.cor + ')');
    preenche.style.width = Math.min(m.prog.pct, 1) * 100 + '%';
    if (m.prog.batida) preenche.classList.add('batida');
    // Alerta de excesso só onde o alvo é TETO. Passar da meta de proteína
    // ou de água é o objetivo, não um erro a ser pintado de vermelho.
    if (m.prog.excedeu && m.exceder === 'teto') preenche.classList.add('excedeu');
    trilho.appendChild(preenche);
    linha.appendChild(trilho);

    if (extras) linha.appendChild(extras);
    return linha;
  }

  /** O cartão de treino na tela Hoje — resumo, não ficha. */
  function desenharTreinoDoDia() {
    var cartao = $('cartao-treino-hoje');
    var plano = planoAtual();

    // Na visão de semana o cartão não faz sentido: ele fala de UM dia.
    if (!plano || escopo === 'semana') { cartao.hidden = true; return; }
    cartao.hidden = false;

    var sessao = N.sessaoEfetiva(estado, dataAtual);
    var concluido = N.treinouEm(estado, dataAtual);
    var chip = $('treino-hoje-chip');
    chip.className = 'chip-sessao';

    if (!sessao) {
      chip.classList.add('descanso');
      chip.textContent = 'descanso';
      var prox = N.proximoDiaDeTreino(plano, N.somarDias(dataAtual, 1));
      var sProx = prox ? N.sessaoEfetiva(estado, prox) : null;
      $('treino-hoje-texto').textContent = sProx
        ? 'Dia de descanso. O próximo é ' + N.rotuloDia(prox) + ' — ' + sProx.nome + '.'
        : 'Dia de descanso.';
      $('treino-hoje-feito').hidden = true;
      return;
    }

    var feitos = (sessao.exercicios || []).length;
    var marcados = ((estado.treino.feitos[dataAtual] || {}).exFeitos || []).length;

    if (concluido) {
      chip.classList.add('feito');
      chip.textContent = '✓ feito';
      $('treino-hoje-texto').textContent = sessao.nome + ' — concluído. ' +
        (N.sequenciaDeTreino(estado, N.chaveDia()) > 1
          ? N.sequenciaDeTreino(estado, N.chaveDia()) + ' treinos seguidos 🔥'
          : 'Bom trabalho.');
      $('treino-hoje-feito').hidden = true;
    } else {
      chip.textContent = 'treino ' + sessao.chave;
      $('treino-hoje-texto').textContent = sessao.nome + ' — ' + feitos +
        (feitos === 1 ? ' exercício' : ' exercícios') +
        (marcados ? ', ' + marcados + ' já marcados.' : '.');
      $('treino-hoje-feito').hidden = false;
    }
  }

  function desenharPersonalizadas(painel) {
    var pers = painel.filter(function (m) { return m.personalizada; });
    var cartao = $('cartao-personalizadas');
    var lista = $('lista-personalizadas');
    limpar(lista);

    if (!pers.length) { cartao.hidden = true; return; }
    cartao.hidden = false;

    for (var i = 0; i < pers.length; i++) {
      (function (m) {
        var acoes = el('div', 'acoes-rapidas');
        acoes.style.marginTop = '8px';

        var menos = el('button', 'botao botao-pequeno', '−1');
        menos.type = 'button';
        menos.addEventListener('click', function () { somarPersonalizada(m.id, -1); });

        var mais = el('button', 'botao botao-pequeno botao-primario', '+1');
        mais.type = 'button';
        mais.addEventListener('click', function () { somarPersonalizada(m.id, 1); });

        acoes.appendChild(menos);
        acoes.appendChild(mais);
        lista.appendChild(linhaDeBarra(m, acoes));
      })(pers[i]);
    }
  }

  function somarPersonalizada(id, delta) {
    if (escopo === 'semana') { avisar('Troque para "Dia" para registrar.', 'ruim'); return; }
    comMudanca(function () {
      var r = registroDe(dataAtual);
      var atual = N.numero(r.personalizadas[id], 0);
      r.personalizadas[id] = Math.max(0, atual + delta);
      if (r.personalizadas[id] === 0) delete r.personalizadas[id];
    });
  }

  function desenharSemana() {
    var cartao = $('cartao-semana');
    if (escopo !== 'semana') { cartao.hidden = true; return; }
    cartao.hidden = false;

    var grade = $('grade-semana');
    limpar(grade);

    var dias = N.diasDaSemana(dataAtual);
    var hoje = N.chaveDia();
    var alvoDia = N.alvoPara(estado.metas, estado.metas.principal || 'agua', 'dia');

    for (var i = 0; i < dias.length; i++) {
      var chave = dias[i];
      var t = N.totaisDoDia(estado.registros[chave]);
      var valor = N.numero(t[estado.metas.principal || 'agua'], 0);
      var pct = alvoDia > 0 ? Math.min(valor / alvoDia, 1) : 0;

      var caixa = el('div', 'dia-semana');
      if (chave === hoje) caixa.classList.add('hoje');
      if (chave > hoje) caixa.classList.add('futuro');

      caixa.appendChild(el('span', 'dia-nome', N.rotuloDia(chave).split(',')[0]));

      var copo = el('div', 'dia-copo');
      copo.style.setProperty('--enche', pct);
      if (alvoDia > 0 && valor >= alvoDia) copo.classList.add('batido');
      caixa.appendChild(copo);

      caixa.appendChild(el('span', null, N.deChave(chave).getDate()));
      grade.appendChild(caixa);
    }
  }

  function desenharRefeicoes() {
    var alvo = $('lista-refeicoes');
    limpar(alvo);

    if (escopo === 'semana') {
      $('salvar-combo').hidden = true;
      $('copiar-ontem').hidden = true;
      var totalSemana = N.totaisDoPeriodo(estado.registros, N.diasDaSemana(dataAtual));
      var resumo = el('div', 'vazio');
      resumo.appendChild(el('span', 'vazio-icone', '📅'));
      resumo.appendChild(document.createTextNode(
        totalSemana.itens + (totalSemana.itens === 1 ? ' item registrado' : ' itens registrados') +
        ' nesta semana. Volte para "Dia" para ver e editar cada refeição.'));
      alvo.appendChild(resumo);
      return;
    }

    var reg = estado.registros[dataAtual];
    var itens = (reg && reg.refeicoes) || [];
    $('salvar-combo').hidden = !itens.length;
    $('copiar-ontem').hidden = false;

    if (!itens.length) {
      // Estado vazio que ENSINA o próximo passo, em vez de só constatar
      // que não há nada. "Nada registrado" não diz o que fazer.
      var vazio = el('div', 'vazio');
      vazio.appendChild(el('span', 'vazio-icone', '🍽️'));

      var temOntemAqui = itensDoDia(N.somarDias(dataAtual, -1)).length > 0;
      var temCombos = (estado.refeicoesSalvas || []).length > 0;

      var frase = el('strong');
      frase.style.cssText = 'display:block;color:var(--texto);margin-bottom:6px;font-size:1rem';
      frase.textContent = dataAtual === N.chaveDia() ? 'O dia está em branco' : 'Nada neste dia';
      vazio.appendChild(frase);

      vazio.appendChild(document.createTextNode(
        temCombos ? 'Use uma refeição salva em "Comer", ou busque o alimento pelo nome.'
        : temOntemAqui ? 'Você pode copiar o dia anterior aqui embaixo, ou buscar o alimento em "Comer".'
        : 'Toque em "+ registrar" e busque pelo nome — "arroz", "ovo", "banana". ' +
          'Depois de alguns dias, dá para salvar as refeições que se repetem e lançar tudo num toque.'));

      alvo.appendChild(vazio);
      return;
    }

    for (var i = 0; i < REFEICOES.length; i++) {
      var def = REFEICOES[i];
      var doGrupo = itens.filter(function (it) { return it.refeicao === def.id; });
      if (!doGrupo.length) continue;

      var soma = 0;
      for (var s = 0; s < doGrupo.length; s++) soma += N.numero(doGrupo[s].kcal, 0);

      var grupo = el('div', 'grupo-refeicao');
      var cabeca = el('div', 'grupo-cabeca');
      cabeca.appendChild(el('span', null, def.emoji + ' ' + def.nome));
      cabeca.appendChild(el('span', 'grupo-total', N.fmt(soma, 0) + ' kcal'));
      grupo.appendChild(cabeca);

      for (var j = 0; j < doGrupo.length; j++) grupo.appendChild(linhaDeItem(doGrupo[j]));
      alvo.appendChild(grupo);
    }

    var agua = (reg && reg.agua) || [];
    if (agua.length) {
      var grupoAgua = el('div', 'grupo-refeicao');
      var cabecaAgua = el('div', 'grupo-cabeca');
      cabecaAgua.appendChild(el('span', null, '💧 Água'));
      var totalAgua = 0;
      for (var a = 0; a < agua.length; a++) totalAgua += N.numero(agua[a].ml, 0);
      cabecaAgua.appendChild(el('span', 'grupo-total', N.fmtMl(totalAgua)));
      grupoAgua.appendChild(cabecaAgua);

      for (var b = agua.length - 1; b >= 0 && b >= agua.length - 6; b--) {
        grupoAgua.appendChild(linhaDeAgua(agua[b]));
      }
      alvo.appendChild(grupoAgua);
    }
  }

  function linhaDeItem(item) {
    var linha = el('div', 'item');

    var info = el('div', 'item-info');
    info.appendChild(el('div', 'item-nome', item.nome));
    var sub = N.fmt(item.qtd, item.qtd % 1 ? 1 : 0) + ' ' + N.plural(item.unidade, item.qtd) +
              ' · ' + item.hora +
              ' · P ' + N.fmt(item.prot, 0) + 'g · C ' + N.fmt(item.carb, 0) + 'g · G ' + N.fmt(item.gord, 0) + 'g';
    info.appendChild(el('div', 'item-sub', sub));
    linha.appendChild(info);

    // O toque continua valendo na linha inteira, mas agora existe um ÍCONE
    // dizendo que dá para editar. `title` não aparece no celular: recurso
    // cuja única pista é o title é recurso que ninguém encontra.
    info.style.cursor = 'pointer';
    info.addEventListener('click', function () { abrirEditarItem(item); });

    linha.appendChild(el('span', 'item-kcal', N.fmt(item.kcal, 0) + ' kcal'));

    var editar = el('button', 'item-acao', '✎');
    editar.type = 'button';
    editar.setAttribute('aria-label', 'Corrigir ' + item.nome);
    editar.title = 'Corrigir quantidade, medida ou hora';
    editar.addEventListener('click', function (ev) { ev.stopPropagation(); abrirEditarItem(item); });
    linha.appendChild(editar);

    var apagar = el('button', 'item-apagar', '×');
    apagar.type = 'button';
    apagar.setAttribute('aria-label', 'Remover ' + item.nome);
    apagar.addEventListener('click', function () { removerItem(item.id); });
    linha.appendChild(apagar);

    return linha;
  }

  function linhaDeAgua(gole) {
    var linha = el('div', 'item');
    var info = el('div', 'item-info');
    info.appendChild(el('div', 'item-nome', N.fmtMl(gole.ml)));
    info.appendChild(el('div', 'item-sub', gole.hora));
    linha.appendChild(info);

    var apagar = el('button', 'item-apagar', '×');
    apagar.type = 'button';
    apagar.setAttribute('aria-label', 'Remover registro de água das ' + gole.hora);
    apagar.addEventListener('click', function () { removerAgua(gole.id); });
    linha.appendChild(apagar);
    return linha;
  }

  /**
   * Corrige um item já registrado.
   *
   * Recalcula os nutrientes a partir do alimento original quando ele ainda
   * existe na tabela. Quando não existe mais (um "meu alimento" apagado),
   * escala proporcionalmente pelo que foi gravado — é aproximação, e a
   * folha diz isso em vez de fingir precisão.
   */
  function abrirEditarItem(item) {
    var alimento = acharPorNome(item.nome, false) ||
                   (estado.meusAlimentos || []).filter(function (a) { return a.n === item.nome; })[0];

    abrirFolha(item.nome, function (corpo) {
      var campos = el('div', 'campos');

      var lQtd = el('label', 'campo');
      lQtd.appendChild(el('span', null, 'Quantidade'));
      var cQtd = el('span', 'campo-entrada');
      var iQtd = document.createElement('input');
      iQtd.type = 'number'; iQtd.inputMode = 'decimal'; iQtd.min = '0'; iQtd.step = '0.5';
      iQtd.value = item.qtd;
      cQtd.appendChild(iQtd);
      lQtd.appendChild(cQtd);
      campos.appendChild(lQtd);

      var lUn = el('label', 'campo');
      lUn.appendChild(el('span', null, 'Medida'));
      var selUn = document.createElement('select');
      var unidades = alimento ? N.unidadesDe(alimento) : [{ nome: item.unidade, gramas: 1 }];
      unidades.forEach(function (u) {
        var o = document.createElement('option');
        o.value = u.nome; o.textContent = u.nome;
        selUn.appendChild(o);
      });
      selUn.value = item.unidade;
      lUn.appendChild(selUn);
      campos.appendChild(lUn);

      var lRef = el('label', 'campo campo-largo');
      lRef.appendChild(el('span', null, 'Refeição'));
      var selRef = document.createElement('select');
      REFEICOES.forEach(function (def) {
        var o = document.createElement('option');
        o.value = def.id; o.textContent = def.emoji + ' ' + def.nome;
        selRef.appendChild(o);
      });
      selRef.value = item.refeicao;
      lRef.appendChild(selRef);
      campos.appendChild(lRef);

      var lHora = el('label', 'campo campo-largo');
      lHora.appendChild(el('span', null, 'Hora'));
      var iHora = document.createElement('input');
      iHora.type = 'time'; iHora.value = item.hora || '12:00';
      lHora.appendChild(iHora);
      campos.appendChild(lHora);

      corpo.appendChild(campos);

      var previa = el('p', 'detalhe destaque');
      previa.style.marginTop = '12px';
      corpo.appendChild(previa);

      if (!alimento) {
        corpo.appendChild(el('p', 'rodape-nota',
          'Este alimento não está mais no catálogo. Os valores são escalados a partir do que ficou registrado — é aproximação.'));
      }

      function calcular() {
        var qtd = Math.max(0, N.numero(iQtd.value, 0));
        if (alimento) {
          var g = N.porcaoEmGramas(alimento, qtd, selUn.value);
          var n = N.nutrientes(alimento, g);
          return { qtd: qtd, gramas: g, kcal: n.kcal, prot: n.prot, carb: n.carb, gord: n.gord };
        }
        var fator = N.numero(item.qtd, 0) > 0 ? qtd / N.numero(item.qtd, 1) : 0;
        return {
          qtd: qtd, gramas: N.numero(item.gramas, 0) * fator,
          kcal: N.numero(item.kcal, 0) * fator, prot: N.numero(item.prot, 0) * fator,
          carb: N.numero(item.carb, 0) * fator, gord: N.numero(item.gord, 0) * fator
        };
      }
      function atualizar() {
        var c = calcular();
        previa.textContent = N.fmt(c.kcal, 0) + ' kcal · P ' + N.fmt(c.prot, 1) +
                             ' · C ' + N.fmt(c.carb, 1) + ' · G ' + N.fmt(c.gord, 1);
      }
      iQtd.addEventListener('input', atualizar);
      selUn.addEventListener('change', atualizar);
      atualizar();

      function salvar() {
        var c = calcular();
        if (c.qtd <= 0) { avisar('A quantidade tem de ser maior que zero.', 'ruim'); return; }
        comMudanca(function () {
          var r = registroDe(dataAtual);
          for (var i = 0; i < r.refeicoes.length; i++) {
            if (r.refeicoes[i].id !== item.id) continue;
            var alvo = r.refeicoes[i];
            alvo.qtd = c.qtd; alvo.unidade = selUn.value; alvo.gramas = c.gramas;
            alvo.kcal = c.kcal; alvo.prot = c.prot; alvo.carb = c.carb; alvo.gord = c.gord;
            alvo.refeicao = selRef.value;
            alvo.hora = iHora.value || alvo.hora;
            break;
          }
        });
        fecharFolha();
        avisar('Item corrigido.', 'bom');
      }
      iQtd.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); salvar(); } });

      var ok = el('button', 'botao botao-primario botao-bloco', 'salvar correção');
      ok.type = 'button';
      ok.addEventListener('click', salvar);
      corpo.appendChild(ok);

      setTimeout(function () { iQtd.select(); }, 90);
    });
  }

  function removerItem(id) {
    comMudanca(function () {
      var r = registroDe(dataAtual);
      r.refeicoes = r.refeicoes.filter(function (it) { return it.id !== id; });
    });
    avisar('Item removido.');
  }

  function removerAgua(id) {
    comMudanca(function () {
      var r = registroDe(dataAtual);
      r.agua = r.agua.filter(function (g) { return g.id !== id; });
    });
  }

  function atualizarChipSequencia() {
    var seq = N.sequencia(estado, N.chaveDia());
    var chip = $('chip-sequencia');
    chip.hidden = seq < 2;
    chip.textContent = '🔥 ' + seq;
    chip.title = seq + ' dias seguidos batendo a meta principal';
  }

  function atualizarNivelDoFundo(painel) {
    if (!window.Fundo) return;
    var agua = null;
    for (var i = 0; i < painel.length; i++) if (painel[i].id === 'agua') agua = painel[i];
    window.Fundo.definirNivel(agua ? agua.prog.pct : 0);
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Água
  // ══════════════════════════════════════════════════════════════════════

  function beber(ml) {
    if (escopo === 'semana') { avisar('Troque para "Dia" para registrar.', 'ruim'); return; }
    if (dataAtual > N.chaveDia()) return;

    var quanto = Math.round(N.numero(ml, 0));
    if (quanto <= 0) return;

    var id = novoId();
    comMudanca(function () {
      registroDe(dataAtual).agua.push({ id: id, ml: quanto, hora: agoraHHMM(), ts: Date.now() });
    });
    ultimoDesfazer = { chave: dataAtual, id: id };
    $('agua-desfazer').hidden = false;
    tocarSino(false);
  }

  /**
   * Aplica o que o usuário respondeu nas notificações enquanto o app estava
   * fechado.
   *
   * O carimbo de hora vem do TOQUE, não da abertura: quem confirmou o copo
   * às 10h e abriu o app às 18h tem o gole registrado às 10h, no lugar
   * certo do dia — e, se foi ontem, no dia certo.
   *
   * "Agora não" não grava nada de propósito: o plano é recalculado a partir
   * do que falta, então o volume pulado reaparece sozinho nos copos
   * seguintes. Menos estado, mesmo resultado.
   */
  function drenarRespostas() {
    var p = ponte();
    if (!p) return 0;

    var fila;
    try { fila = JSON.parse(p.respostas() || '[]'); }
    catch (e) { console.warn('Fila de respostas ilegível.', e); return 0; }
    if (!fila.length) { try { p.limparRespostas(); } catch (e) {} return 0; }

    var bebidos = 0, ml = 0, pulados = 0, treinos = 0;

    comMudanca(function () {
      for (var i = 0; i < fila.length; i++) {
        var r = fila[i] || {};
        var quando = new Date(N.numero(r.quando, Date.now()));
        var chave = N.chaveDia(quando);
        var hora = ('0' + quando.getHours()).slice(-2) + ':' + ('0' + quando.getMinutes()).slice(-2);

        if (r.resposta === 'bebi' && N.numero(r.ml, 0) > 0) {
          registroDe(chave).agua.push({
            id: novoId(), ml: Math.round(N.numero(r.ml, 0)),
            hora: hora, ts: quando.getTime()
          });
          bebidos++; ml += N.numero(r.ml, 0);

        } else if (r.resposta === 'treinei') {
          var sessao = N.sessaoEfetiva(estado, chave);
          if (sessao) {
            var reg = registroTreino(chave);
            reg.sessao = sessao.chave;
            reg.hora = hora;
            reg.concluido = true;
            reg.exFeitos = (sessao.exercicios || []).map(function (e) { return e.id; });
            treinos++;
          }

        } else if (r.resposta === 'pulei') {
          pulados++;
        }
      }
    });

    // Só limpa DEPOIS de aplicar: se o app morrer no meio, a fila
    // sobrevive e o gole é registrado na próxima abertura.
    try { p.limparRespostas(); } catch (e) { /* segue */ }

    var partes = [];
    if (bebidos) partes.push(bebidos + (bebidos === 1 ? ' copo' : ' copos') + ' (' + N.fmtMl(ml) + ')');
    if (treinos) partes.push(treinos + (treinos === 1 ? ' treino' : ' treinos'));
    if (partes.length) avisar('Registrei o que você marcou: ' + partes.join(' e ') + '.', 'bom');
    else if (pulados) avisar('Os copos que você pulou entraram nos próximos.');

    return bebidos + treinos + pulados;
  }

  /**
   * Registra um gole com hora própria — vindo da notificação, não do botão.
   *
   * `beber()` carimba a hora ATUAL, o que estaria errado aqui: o toque
   * pode ter acontecido de manhã e o app abrir de noite. Esta versão
   * respeita o instante do toque, inclusive quando ele caiu em outro dia.
   */
  function registrarGoleAvulso(ml, quando) {
    var quantidade = Math.round(N.numero(ml, 0));
    if (quantidade <= 0) return;

    var momento = quando || new Date();
    var chave = N.chaveDia(momento);
    var hora = ('0' + momento.getHours()).slice(-2) + ':' + ('0' + momento.getMinutes()).slice(-2);

    comMudanca(function () {
      registroDe(chave).agua.push({
        id: novoId(), ml: quantidade, hora: hora, ts: momento.getTime()
      });
    });
    avisar('Anotado: ' + N.fmtMl(quantidade) + ' às ' + hora + ' ✓', 'bom');
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Refeições salvas, copiar o dia, peso
  //
  //  As três atacam o mesmo inimigo: o atrito de digitar. É por atrito que
  //  app de alimentação morre na terceira semana — não por falta de
  //  recurso. Registrar o café da manhã eram 5 buscas e 5 folhas de porção,
  //  todo dia; agora é um toque.
  // ══════════════════════════════════════════════════════════════════════

  function itensDoDia(chave) {
    var r = estado.registros[chave];
    return (r && r.refeicoes) || [];
  }

  /** Copia um item já registrado para outro dia, com a hora preservada. */
  function clonarItem(item, refeicao) {
    return {
      id: novoId(),
      nome: item.nome,
      qtd: item.qtd, unidade: item.unidade, gramas: item.gramas,
      refeicao: refeicao || item.refeicao,
      hora: item.hora,
      kcal: item.kcal, prot: item.prot, carb: item.carb, gord: item.gord
    };
  }

  function copiarDiaAnterior() {
    if (escopo === 'semana') { avisar('Troque para "Dia" primeiro.', 'ruim'); return; }

    var ontem = N.somarDias(dataAtual, -1);
    var itens = itensDoDia(ontem);
    if (!itens.length) { avisar('Não há nada registrado em ' + N.rotuloDia(ontem) + '.', 'ruim'); return; }

    var jaTem = itensDoDia(dataAtual).length;
    var pergunta = 'Copiar os ' + itens.length + ' itens de ' + N.rotuloDia(ontem) + '?';
    if (jaTem) pergunta += '\n\nEles vão SOMAR ao que já está registrado hoje (' + jaTem + ' itens).';
    if (!confirm(pergunta)) return;

    comMudanca(function () {
      var destino = registroDe(dataAtual);
      itens.forEach(function (it) { destino.refeicoes.push(clonarItem(it)); });
    });
    avisar(itens.length + ' itens copiados de ' + N.rotuloDia(ontem) + '.', 'bom');
  }

  function abrirSalvarCombo() {
    var itens = itensDoDia(dataAtual);
    if (!itens.length) { avisar('Registre algo antes de salvar como refeição.', 'ruim'); return; }

    abrirFolha('Salvar como refeição', function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        'Guarde este conjunto com um nome e lance tudo de novo com um toque, em qualquer dia.'));

      // Só as refeições que têm item hoje — não adianta oferecer "ceia"
      // se não há nada nela.
      var comItens = REFEICOES.filter(function (def) {
        return itens.some(function (it) { return it.refeicao === def.id; });
      });

      var escolha = comItens.length === 1 ? comItens[0].id : 'tudo';
      var campos = el('div', 'campos');
      campos.style.marginTop = '12px';

      var lQual = el('label', 'campo campo-largo');
      lQual.appendChild(el('span', null, 'O que salvar'));
      var selQual = document.createElement('select');
      var opTudo = document.createElement('option');
      opTudo.value = 'tudo';
      opTudo.textContent = 'O dia inteiro (' + itens.length + ' itens)';
      selQual.appendChild(opTudo);
      comItens.forEach(function (def) {
        var n = itens.filter(function (it) { return it.refeicao === def.id; }).length;
        var o = document.createElement('option');
        o.value = def.id;
        o.textContent = def.emoji + ' ' + def.nome + ' (' + n + ')';
        selQual.appendChild(o);
      });
      selQual.value = escolha;
      lQual.appendChild(selQual);
      campos.appendChild(lQual);

      var lNome = el('label', 'campo campo-largo');
      lNome.appendChild(el('span', null, 'Nome'));
      var iNome = document.createElement('input');
      iNome.type = 'text';
      iNome.placeholder = 'Meu café de sempre';
      lNome.appendChild(iNome);
      campos.appendChild(lNome);

      var lEmoji = el('label', 'campo campo-largo');
      lEmoji.appendChild(el('span', null, 'Ícone'));
      var iEmoji = document.createElement('input');
      iEmoji.type = 'text'; iEmoji.maxLength = 4; iEmoji.value = '☕';
      lEmoji.appendChild(iEmoji);
      campos.appendChild(lEmoji);
      corpo.appendChild(campos);

      var fichas = el('div', 'fichas');
      fichas.style.marginTop = '10px';
      ['☕', '🍳', '🍽️', '🥪', '🌙', '🥤', '🍎', '💪'].forEach(function (e2) {
        var b = el('button', 'ficha', e2);
        b.type = 'button';
        b.addEventListener('click', function () { iEmoji.value = e2; });
        fichas.appendChild(b);
      });
      corpo.appendChild(fichas);

      var previa = el('p', 'detalhe');
      previa.style.marginTop = '12px';
      corpo.appendChild(previa);

      function selecionados() {
        return selQual.value === 'tudo'
          ? itens.slice()
          : itens.filter(function (it) { return it.refeicao === selQual.value; });
      }
      function atualizarPrevia() {
        var lista = selecionados();
        var kcal = lista.reduce(function (a, it) { return a + N.numero(it.kcal, 0); }, 0);
        previa.textContent = lista.length + (lista.length === 1 ? ' item' : ' itens') +
                             ' · ' + N.fmt(kcal, 0) + ' kcal · ' +
                             lista.map(function (it) { return it.nome; }).slice(0, 4).join(', ') +
                             (lista.length > 4 ? '…' : '');
      }
      selQual.addEventListener('change', atualizarPrevia);
      atualizarPrevia();

      var ok = el('button', 'botao botao-primario botao-bloco', 'salvar refeição');
      ok.type = 'button';
      ok.addEventListener('click', function () {
        var nome = iNome.value.trim();
        if (!nome) { avisar('Dê um nome à refeição.', 'ruim'); iNome.focus(); return; }

        var lista = selecionados().map(function (it) {
          return {
            nome: it.nome, qtd: it.qtd, unidade: it.unidade, gramas: it.gramas,
            refeicao: it.refeicao,
            kcal: it.kcal, prot: it.prot, carb: it.carb, gord: it.gord
          };
        });

        comMudanca(function () {
          estado.refeicoesSalvas = (estado.refeicoesSalvas || []).concat([{
            id: 'c' + novoId(), nome: nome, emoji: iEmoji.value.trim() || '🍽️', itens: lista
          }]);
        }, SEM_FESTA);

        fecharFolha();
        avisar('"' + nome + '" salva. Ela aparece em "Num toque".', 'bom');
        desenharCombos();
      });
      corpo.appendChild(ok);

      setTimeout(function () { iNome.focus(); }, 90);
    });
  }

  function lancarCombo(combo) {
    if (escopo === 'semana') { avisar('Troque para "Dia" primeiro.', 'ruim'); return; }

    var agora = agoraHHMM();
    comMudanca(function () {
      var destino = registroDe(dataAtual);
      combo.itens.forEach(function (it) {
        var copia = clonarItem(it, it.refeicao || refeicaoSugerida());
        copia.hora = agora;                 // é agora, não a hora de quando foi salva
        destino.refeicoes.push(copia);
      });
    });

    var kcal = combo.itens.reduce(function (a, it) { return a + N.numero(it.kcal, 0); }, 0);
    avisar(combo.nome + ' registrada · ' + N.fmt(kcal, 0) + ' kcal', 'bom');
    irPara('hoje');
  }

  // Segurar-para-apagar é gesto invisível: ninguém descobre sozinho, e
  // quem descobre por acidente apaga algo sem querer. Um botão "editar"
  // que liga o modo de apagar resolve os dois lados.
  var combosEmEdicao = false;

  function desenharCombos() {
    var cartao = $('cartao-combos');
    var lista = $('lista-combos');
    limpar(lista);

    var combos = estado.refeicoesSalvas || [];
    var temOntem = itensDoDia(N.somarDias(N.chaveDia(), -1)).length > 0;

    if (!combos.length && !temOntem) { cartao.hidden = true; return; }
    cartao.hidden = false;

    combos.forEach(function (c) {
      var b = el('button', 'ficha', (c.emoji || '🍽️') + ' ' + c.nome);
      b.type = 'button';
      var kcal = c.itens.reduce(function (a, it) { return a + N.numero(it.kcal, 0); }, 0);
      b.title = c.itens.length + ' itens · ' + N.fmt(kcal, 0) + ' kcal';
      b.addEventListener('click', function () {
        if (combosEmEdicao) {
          if (!confirm('Apagar a refeição "' + c.nome + '"?')) return;
          comMudanca(function () {
            estado.refeicoesSalvas = estado.refeicoesSalvas.filter(function (x) { return x.id !== c.id; });
          }, SEM_FESTA);
          desenharCombos();
          return;
        }
        lancarCombo(c);
      });
      if (combosEmEdicao) b.classList.add('apagando');
      lista.appendChild(b);
    });

    if (temOntem && !combosEmEdicao) {
      var b2 = el('button', 'ficha', '📋 repetir ontem');
      b2.type = 'button';
      b2.addEventListener('click', function () { irPara('hoje'); copiarDiaAnterior(); });
      lista.appendChild(b2);
    }

    var editar = $('combos-editar');
    editar.hidden = !combos.length;
    editar.textContent = combosEmEdicao ? 'pronto' : 'editar';
    $('combos-dica').hidden = !combosEmEdicao;
  }

  // ─── Peso ─────────────────────────────────────────────────────────────

  function desenharPeso() {
    var cartao = $('cartao-peso');
    if (escopo === 'semana') { cartao.hidden = true; return; }
    cartao.hidden = false;

    var hist = N.historicoDePeso(estado);
    var hoje = (estado.peso || {})[dataAtual];

    $('peso-valor').textContent = hoje ? N.fmt(hoje, 1) + ' kg'
                    : (hist.length ? N.fmt(hist[hist.length - 1].kg, 1) + ' kg' : '—');
    $('peso-anotar').textContent = hoje ? 'corrigir (' + N.fmt(hoje, 1) + ' kg)' : 'anotar meu peso';

    desenharFaisca(hist);

    var t = N.tendenciaDePeso(estado, 30);
    if (!hist.length) {
      $('peso-tendencia').textContent = 'Anote de vez em quando — é o número que mostra se o resto está funcionando.';
    } else if (!t) {
      $('peso-tendencia').textContent = 'Uma pesagem registrada. Com a segunda já dá para ver a tendência.';
    } else {
      var sinal = t.variacao > 0 ? '+' : '';
      var direcao = Math.abs(t.variacao) < 0.2 ? 'estável'
                  : (t.variacao < 0 ? 'em queda' : 'em alta');
      $('peso-tendencia').textContent =
        direcao + ' · ' + sinal + N.fmt(t.variacao, 1) + ' kg em ' + t.dias +
        (t.dias === 1 ? ' dia' : ' dias') + ' (' + t.pesagens + ' pesagens). ' +
        'A conta compara médias das pontas, não pesagens soltas — peso oscila até 2 kg no mesmo dia.';
    }
  }

  /**
   * Fagulha do peso: SVG desenhado à mão, sem biblioteca.
   *
   * A escala é apertada ao redor dos dados (não parte do zero) de
   * propósito: numa faixa de 80 a 82 kg, começar em zero achata a linha
   * e esconde justamente a variação que a pessoa quer ver.
   */
  function desenharFaisca(hist) {
    var caixa = $('peso-grafico');
    limpar(caixa);
    if (hist.length < 2) { caixa.hidden = true; return; }
    caixa.hidden = false;

    var dados = hist.slice(-40);
    var minimo = Math.min.apply(null, dados.map(function (d) { return d.kg; }));
    var maximo = Math.max.apply(null, dados.map(function (d) { return d.kg; }));
    var folga = Math.max(0.5, (maximo - minimo) * 0.18);
    minimo -= folga; maximo += folga;

    var L = 300, A = 64;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + L + ' ' + A);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');

    var pontos = dados.map(function (d, i) {
      var x = dados.length === 1 ? L / 2 : (i / (dados.length - 1)) * L;
      var y = A - ((d.kg - minimo) / (maximo - minimo)) * A;
      return [x, y];
    });

    var area = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    area.setAttribute('d', 'M0,' + A + ' L' + pontos.map(function (p) { return p[0] + ',' + p[1]; }).join(' L') + ' L' + L + ',' + A + ' Z');
    area.setAttribute('class', 'faisca-area');
    svg.appendChild(area);

    var linha = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    linha.setAttribute('points', pontos.map(function (p) { return p[0] + ',' + p[1]; }).join(' '));
    linha.setAttribute('class', 'faisca-linha');
    svg.appendChild(linha);

    var fim = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    fim.setAttribute('cx', pontos[pontos.length - 1][0]);
    fim.setAttribute('cy', pontos[pontos.length - 1][1]);
    fim.setAttribute('r', 3.5);
    fim.setAttribute('class', 'faisca-ponta');
    svg.appendChild(fim);

    caixa.appendChild(svg);
  }

  function abrirAnotarPeso() {
    abrirFolha('Anotar o peso', function (corpo) {
      var hist = N.historicoDePeso(estado);
      var ultimo = hist.length ? hist[hist.length - 1] : null;

      corpo.appendChild(el('p', 'detalhe',
        ultimo ? 'Última: ' + N.fmt(ultimo.kg, 1) + ' kg em ' + N.rotuloDia(ultimo.chave) + '.'
               : 'Pese-se sempre no mesmo horário, de preferência em jejum — é o que torna a comparação honesta.'));

      var l = el('label', 'campo campo-largo');
      l.style.marginTop = '12px';
      l.appendChild(el('span', null, 'Peso em ' + N.rotuloDia(dataAtual)));
      var caixa = el('span', 'campo-entrada');
      var i = document.createElement('input');
      i.type = 'number'; i.inputMode = 'decimal'; i.min = '20'; i.max = '400'; i.step = '0.1';
      i.value = (estado.peso || {})[dataAtual] || (ultimo ? ultimo.kg : '');
      caixa.appendChild(i);
      caixa.appendChild(el('em', null, 'kg'));
      l.appendChild(caixa);
      corpo.appendChild(l);

      function salvarPeso() {
        var kg = N.numero(i.value, 0);
        if (kg < 20 || kg > 400) { avisar('Informe um peso entre 20 e 400 kg.', 'ruim'); return; }
        comMudanca(function () {
          estado.peso = estado.peso || {};
          estado.peso[dataAtual] = Math.round(kg * 10) / 10;
          // O perfil da calculadora acompanha: sem isso a sugestão de
          // calorias continuaria presa no peso de quando foi preenchida.
          estado.perfil.peso = estado.peso[dataAtual];
        }, SEM_FESTA);
        fecharFolha();
        avisar('Peso anotado: ' + N.fmt(kg, 1) + ' kg', 'bom');
        desenharHoje();
        desenharMetas();
      }
      i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); salvarPeso(); } });

      var ok = el('button', 'botao botao-primario botao-bloco', 'salvar');
      ok.type = 'button';
      ok.addEventListener('click', salvarPeso);
      corpo.appendChild(ok);

      if ((estado.peso || {})[dataAtual]) {
        var apagar = el('button', 'botao botao-perigo botao-bloco', 'apagar a pesagem deste dia');
        apagar.type = 'button';
        apagar.addEventListener('click', function () {
          comMudanca(function () { delete estado.peso[dataAtual]; }, SEM_FESTA);
          fecharFolha();
          desenharHoje();
        });
        corpo.appendChild(apagar);
      }

      setTimeout(function () { i.select(); }, 90);
    });
  }

  function desfazerAgua() {
    if (!ultimoDesfazer) return;
    var alvo = ultimoDesfazer;
    ultimoDesfazer = null;
    comMudanca(function () {
      var r = registroDe(alvo.chave);
      r.agua = r.agua.filter(function (g) { return g.id !== alvo.id; });
    });
    avisar('Desfeito.');
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Tela: REGISTRAR
  // ══════════════════════════════════════════════════════════════════════

  var filtroAtual = 'todos';
  var temporizadorBusca = 0;

  function todosAlimentos() {
    return TABELA.concat(estado.meusAlimentos || []);
  }

  function acharPorNome(nome, ehMeu) {
    var lista = ehMeu ? (estado.meusAlimentos || []) : TABELA;
    for (var i = 0; i < lista.length; i++) if (lista[i].n === nome) return lista[i];
    // pode ter sido apagado da lista "meus" — cai para a tabela
    for (var j = 0; j < TABELA.length; j++) if (TABELA[j].n === nome) return TABELA[j];
    return null;
  }

  function desenharResultados() {
    var caixa = $('resultados');
    limpar(caixa);

    var termo = $('busca').value.trim();
    $('limpar-busca').hidden = !termo;

    var lista;
    if (filtroAtual === 'meus') {
      lista = (estado.meusAlimentos || []).slice();
      if (termo) lista = N.buscar(termo, lista, 40);
    } else if (filtroAtual === 'recentes') {
      lista = [];
      var recentes = estado.recentes || [];
      for (var r = 0; r < recentes.length; r++) {
        var achado = acharPorNome(recentes[r].n, recentes[r].meu);
        if (achado) lista.push(achado);
      }
      if (termo) lista = N.buscar(termo, lista, 40);
    } else {
      lista = N.buscar(termo, todosAlimentos(), 40, N.frequenciaDeUso(estado));
    }

    if (!lista.length) {
      var vazio = el('div', 'vazio');
      vazio.appendChild(el('span', 'vazio-icone', filtroAtual === 'recentes' ? '🕐' : '🔍'));
      vazio.appendChild(document.createTextNode(
        filtroAtual === 'recentes'
          ? 'Nada por aqui ainda. O que você registrar aparece nesta aba, com os mais frequentes na frente.'
        : filtroAtual === 'meus'
          ? 'Aqui ficam os alimentos que VOCÊ cadastra: o suplemento da sua marca, a receita da sua casa. Use os botões abaixo.'
        : termo
          ? 'Nenhum alimento com "' + termo + '". Tente o nome mais simples ("frango" em vez de "peito de frango grelhado") — ' +
            'ou cadastre esse alimento com os valores do rótulo, no botão abaixo.'
          : 'Digite o nome do que você comeu.'));
      caixa.appendChild(vazio);
      return;
    }

    for (var i = 0; i < lista.length; i++) caixa.appendChild(cartaoDeResultado(lista[i]));
  }

  function cartaoDeResultado(alimento) {
    var b = el('button', 'resultado');
    b.type = 'button';

    var info = el('div', 'resultado-info');
    var nome = el('div', 'resultado-nome');
    nome.appendChild(document.createTextNode(alimento.n));
    if (alimento.meu) nome.appendChild(el('span', 'marca-meu', 'meu'));
    info.appendChild(nome);

    var base = N.unidadeBase(alimento);
    info.appendChild(el('div', 'resultado-sub',
      alimento.c + ' · por 100 ' + base + ': P ' + N.fmt(alimento.p, 1) +
      ' · C ' + N.fmt(alimento.ca, 1) + ' · G ' + N.fmt(alimento.g, 1)));
    b.appendChild(info);

    b.appendChild(el('span', 'resultado-kcal', N.fmt(alimento.k, 0) + ' kcal'));
    b.addEventListener('click', function () { abrirPorcao(alimento); });

    // Sem isto, um alimento cadastrado com erro de digitação fica na busca
    // para sempre — o app deixava criar e não deixava desfazer.
    if (alimento.meu) {
      var linha = el('div', 'resultado-linha');
      linha.appendChild(b);

      var apagar = el('button', 'item-apagar', '×');
      apagar.type = 'button';
      apagar.setAttribute('aria-label', 'Apagar ' + alimento.n);
      apagar.addEventListener('click', function (ev) {
        ev.stopPropagation();
        removerMeuAlimento(alimento);
      });
      linha.appendChild(apagar);
      return linha;
    }

    return b;
  }

  function removerMeuAlimento(alimento) {
    if (!confirm('Apagar "' + alimento.n + '" do seu catálogo?\n\n' +
                 'O que você já registrou com ele continua no histórico — só some da busca.')) return;

    comMudanca(function () {
      estado.meusAlimentos = (estado.meusAlimentos || []).filter(function (a) {
        return a.id ? a.id !== alimento.id : a.n !== alimento.n;
      });
      estado.recentes = (estado.recentes || []).filter(function (r) {
        return !(r.meu && r.n === alimento.n);
      });
    }, SEM_FESTA);

    avisar(alimento.n + ' apagado do catálogo.');
    desenharResultados();
  }

  function refeicaoSugerida() {
    var h = new Date().getHours();
    for (var i = 0; i < REFEICOES.length; i++) if (h < REFEICOES[i].ate) return REFEICOES[i].id;
    return 'ceia';
  }

  function abrirPorcao(alimento) {
    var unidades = N.unidadesDe(alimento);
    var padraoUnidade = unidades.length > 1 ? unidades[1].nome : unidades[0].nome;
    var padraoQtd = unidades.length > 1 ? 1 : 100;

    // Quem come 2 ovos digita "2" toda vez — e o app já sabia disso, no
    // histórico, sem usar. Agora a folha abre com a última porção usada
    // naquele alimento. É um passo a menos em quase todo registro.
    var lembrada = (estado.porcoesUsadas || {})[alimento.n];
    if (lembrada && N.numero(lembrada.qtd, 0) > 0) {
      var existe = unidades.some(function (u) { return u.nome === lembrada.unidade; });
      if (existe) { padraoQtd = N.numero(lembrada.qtd, padraoQtd); padraoUnidade = lembrada.unidade; }
    }

    abrirFolha(alimento.n, function (corpo) {
      var campos = el('div', 'campos');

      var lQtd = el('label', 'campo');
      lQtd.appendChild(el('span', null, 'Quantidade'));
      var entradaQtd = el('span', 'campo-entrada');
      var inQtd = document.createElement('input');
      inQtd.type = 'number'; inQtd.inputMode = 'decimal'; inQtd.min = '0'; inQtd.step = '0.5';
      inQtd.value = padraoQtd;
      entradaQtd.appendChild(inQtd);
      lQtd.appendChild(entradaQtd);
      campos.appendChild(lQtd);

      var lUn = el('label', 'campo');
      lUn.appendChild(el('span', null, 'Medida'));
      var selUn = document.createElement('select');
      for (var i = 0; i < unidades.length; i++) {
        var o = document.createElement('option');
        o.value = unidades[i].nome;
        o.textContent = unidades[i].nome + (unidades[i].gramas !== 1 ? ' (' + N.fmt(unidades[i].gramas, 0) + ' ' + N.unidadeBase(alimento) + ')' : '');
        selUn.appendChild(o);
      }
      selUn.value = padraoUnidade;
      lUn.appendChild(selUn);
      campos.appendChild(lUn);

      var lRef = el('label', 'campo campo-largo');
      lRef.appendChild(el('span', null, 'Refeição'));
      var selRef = document.createElement('select');
      for (var j = 0; j < REFEICOES.length; j++) {
        var o2 = document.createElement('option');
        o2.value = REFEICOES[j].id;
        o2.textContent = REFEICOES[j].emoji + ' ' + REFEICOES[j].nome;
        selRef.appendChild(o2);
      }
      selRef.value = refeicaoSugerida();
      lRef.appendChild(selRef);
      campos.appendChild(lRef);

      corpo.appendChild(campos);

      var previa = el('div', 'previa');
      var celulas = {};
      [['kcal', 'kcal'], ['prot', 'prot'], ['carb', 'carb'], ['gord', 'gord']].forEach(function (par) {
        var d = el('div', 'p-' + par[0]);
        var forte = el('strong', null, '0');
        d.appendChild(forte);
        d.appendChild(el('span', null, par[0] === 'kcal' ? 'kcal' : par[0] + ' (g)'));
        previa.appendChild(d);
        celulas[par[0]] = forte;
      });
      corpo.appendChild(previa);

      var aviso = el('p', 'detalhe');
      corpo.appendChild(aviso);

      function recalcular() {
        var gramas = N.porcaoEmGramas(alimento, inQtd.value, selUn.value);
        var n = N.nutrientes(alimento, gramas);
        celulas.kcal.textContent = N.fmt(n.kcal, 0);
        celulas.prot.textContent = N.fmt(n.prot, 1);
        celulas.carb.textContent = N.fmt(n.carb, 1);
        celulas.gord.textContent = N.fmt(n.gord, 1);
        aviso.textContent = 'Equivale a ' + N.fmt(gramas, gramas < 10 ? 1 : 0) + ' ' + N.unidadeBase(alimento) + '.';
        return { gramas: gramas, n: n };
      }
      recalcular();

      inQtd.addEventListener('input', recalcular);
      selUn.addEventListener('change', recalcular);
      inQtd.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); confirmar(); } });

      function confirmar() {
        var c = recalcular();
        if (c.gramas <= 0) { avisar('Informe uma quantidade maior que zero.', 'ruim'); return; }

        var item = {
          id: novoId(),
          nome: alimento.n,
          qtd: N.numero(inQtd.value, 0),
          unidade: selUn.value,
          gramas: c.gramas,
          refeicao: selRef.value,
          hora: agoraHHMM(),
          kcal: c.n.kcal, prot: c.n.prot, carb: c.n.carb, gord: c.n.gord
        };

        comMudanca(function () {
          registroDe(dataAtual).refeicoes.push(item);
          lembrarRecente(alimento);
          estado.porcoesUsadas = estado.porcoesUsadas || {};
          estado.porcoesUsadas[alimento.n] = { qtd: item.qtd, unidade: item.unidade };
        });

        fecharFolha();
        avisar(alimento.n + ' registrado · ' + N.fmt(c.n.kcal, 0) + ' kcal', 'bom');
        irPara('hoje');
      }

      var ok = el('button', 'botao botao-primario botao-bloco', 'registrar');
      ok.type = 'button';
      ok.addEventListener('click', confirmar);
      corpo.appendChild(ok);

      setTimeout(function () { inQtd.select(); }, 90);
    });
  }

  function lembrarRecente(alimento) {
    var recentes = (estado.recentes || []).filter(function (r) { return r.n !== alimento.n; });
    recentes.unshift({ n: alimento.n, meu: !!alimento.meu });
    estado.recentes = recentes.slice(0, 25);
  }

  /**
   * Receita: vários ingredientes viram UM alimento reutilizável.
   *
   * Diferente da "refeição salva", que lança N itens de uma vez. A receita
   * é para o que você prepara e come como uma coisa só — o shake, a
   * marmita, a panqueca. Vira um item na busca, com porção própria.
   *
   * A conta que importa: os totais dos ingredientes divididos pelo peso
   * final da preparação dão os valores por 100 g. Sem isso a receita
   * mentiria por um fator de 5 ou 10.
   */
  function abrirNovaReceita() {
    var ingredientes = [];

    abrirFolha('Montar uma receita', function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        'Junte os ingredientes e diga quanto rende. Ela vira UM alimento na busca, com os macros já somados.'));

      var busca = document.createElement('input');
      busca.type = 'search';
      busca.placeholder = 'buscar ingrediente…';
      busca.style.cssText = 'width:100%;font:inherit;font-size:16px;margin-top:12px;padding:11px 13px;' +
        'border-radius:12px;border:1px solid var(--vidro-borda);background:var(--fundo-alto);color:var(--texto)';
      corpo.appendChild(busca);

      var achados = el('div', 'resultados');
      achados.style.marginTop = '8px';
      corpo.appendChild(achados);

      var listaIng = el('div', 'lista-simples');
      listaIng.style.marginTop = '12px';
      corpo.appendChild(listaIng);

      var totalTexto = el('p', 'detalhe destaque');
      totalTexto.style.marginTop = '10px';
      corpo.appendChild(totalTexto);

      function somar() {
        return ingredientes.reduce(function (a, i) {
          return { kcal: a.kcal + i.kcal, prot: a.prot + i.prot, carb: a.carb + i.carb,
                   gord: a.gord + i.gord, g: a.g + i.gramas };
        }, { kcal: 0, prot: 0, carb: 0, gord: 0, g: 0 });
      }

      function desenharIngredientes() {
        limpar(listaIng);
        ingredientes.forEach(function (ing, idx) {
          var linha = el('div', 'linha-simples');
          var info = el('div', 'item-info');
          info.appendChild(el('div', 'item-nome', ing.nome));
          info.appendChild(el('div', 'item-sub', N.fmt(ing.gramas, 0) + ' g · ' + N.fmt(ing.kcal, 0) + ' kcal'));
          linha.appendChild(info);
          var x = el('button', 'item-apagar', '×');
          x.type = 'button';
          x.addEventListener('click', function () { ingredientes.splice(idx, 1); desenharIngredientes(); });
          linha.appendChild(x);
          listaIng.appendChild(linha);
        });

        var t = somar();
        totalTexto.textContent = ingredientes.length
          ? ingredientes.length + ' ingredientes · ' + N.fmt(t.g, 0) + ' g · ' + N.fmt(t.kcal, 0) + ' kcal'
          : 'Nenhum ingrediente ainda.';
        if (ingredientes.length) iRende.value = iRende.value || Math.round(t.g);
      }

      var temporizador = 0;
      busca.addEventListener('input', function () {
        clearTimeout(temporizador);
        temporizador = setTimeout(function () {
          limpar(achados);
          var termo = busca.value.trim();
          if (!termo) return;
          N.buscar(termo, todosAlimentos(), 6, N.frequenciaDeUso(estado)).forEach(function (a) {
            var b = el('button', 'resultado');
            b.type = 'button';
            var info = el('div', 'resultado-info');
            info.appendChild(el('div', 'resultado-nome', a.n));
            info.appendChild(el('div', 'resultado-sub', N.fmt(a.k, 0) + ' kcal por 100 ' + N.unidadeBase(a)));
            b.appendChild(info);
            b.addEventListener('click', function () {
              var g = prompt('Quantos ' + N.unidadeBase(a) + ' de ' + a.n + '?', '100');
              var gramas = Math.max(0, N.numero(g, 0));
              if (!gramas) return;
              var n = N.nutrientes(a, gramas);
              ingredientes.push({ nome: a.n, gramas: gramas, kcal: n.kcal, prot: n.prot, carb: n.carb, gord: n.gord });
              busca.value = '';
              limpar(achados);
              desenharIngredientes();
            });
            achados.appendChild(b);
          });
        }, 150);
      });

      var campos = el('div', 'campos');
      campos.style.marginTop = '14px';

      var lNome = el('label', 'campo campo-largo');
      lNome.appendChild(el('span', null, 'Nome da receita'));
      var iNome = document.createElement('input');
      iNome.type = 'text'; iNome.placeholder = 'Meu shake';
      lNome.appendChild(iNome);
      campos.appendChild(lNome);

      var lRende = el('label', 'campo campo-largo');
      lRende.appendChild(el('span', null, 'Peso final da preparação'));
      var cRende = el('span', 'campo-entrada');
      var iRende = document.createElement('input');
      iRende.type = 'number'; iRende.inputMode = 'numeric'; iRende.min = '1'; iRende.step = '10';
      cRende.appendChild(iRende);
      cRende.appendChild(el('em', null, 'g'));
      lRende.appendChild(cRende);
      campos.appendChild(lRende);
      corpo.appendChild(campos);

      corpo.appendChild(el('p', 'rodape-nota',
        'O peso final é o que sai da panela ou do liquidificador, não a soma dos ingredientes — ' +
        'o que evapora no cozimento sai da conta. Na dúvida, use a soma.'));

      desenharIngredientes();

      var ok = el('button', 'botao botao-primario botao-bloco', 'salvar receita');
      ok.type = 'button';
      ok.addEventListener('click', function () {
        var nome = iNome.value.trim();
        if (!nome) { avisar('Dê um nome à receita.', 'ruim'); iNome.focus(); return; }
        if (ingredientes.length < 2) { avisar('Uma receita precisa de pelo menos 2 ingredientes.', 'ruim'); return; }

        var rende = N.numero(iRende.value, 0);
        if (rende <= 0) { avisar('Informe quanto a receita rende, em gramas.', 'ruim'); iRende.focus(); return; }

        var t = somar();
        var f = 100 / rende;     // os valores da tabela são por 100 g

        comMudanca(function () {
          estado.meusAlimentos = (estado.meusAlimentos || []).concat([{
            n: nome, c: 'Receitas',
            k: t.kcal * f, p: t.prot * f, ca: t.carb * f, g: t.gord * f,
            meu: true, receita: true, id: novoId(),
            rende: rende,
            ingredientes: ingredientes.map(function (i) { return { nome: i.nome, gramas: i.gramas }; }),
            u: [['porção inteira', rende], ['meia porção', Math.round(rende / 2)]]
          }]);
        });

        fecharFolha();
        avisar('Receita "' + nome + '" criada · ' + N.fmt(t.kcal, 0) + ' kcal a receita inteira.', 'bom');
        $('busca').value = '';
        filtroAtual = 'meus';
        marcarFiltro();
        desenharResultados();
      });
      corpo.appendChild(ok);

      setTimeout(function () { busca.focus(); }, 90);
    });
  }

  // ─── Backup automático ────────────────────────────────────────────────

  /**
   * Exporta sozinho de tempos em tempos.
   *
   * Os dados vivem só no aparelho — limpar os dados do site apaga o
   * histórico inteiro, e depender de a pessoa lembrar de apertar "exportar"
   * é depender do improvável. No APK o arquivo vai para a pasta Downloads
   * pela ponte; no navegador, cai como download normal.
   */
  function conferirBackup() {
    if (!estado.backup || !estado.backup.ativo) return;

    var cada = Math.max(1, N.numero(estado.backup.cadaDias, 7));
    var ultimo = estado.backup.ultimo || '';
    if (ultimo && N.diasEntre(ultimo, N.chaveDia()) < cada) return;

    // Nada registrado = nada a salvar. Backup de estado vazio só entulha.
    if (!Object.keys(estado.registros || {}).length) return;

    var nome = 'prato-backup-' + N.chaveDia() + '.json';
    var json = JSON.stringify(estado);
    var salvou = false;

    var p = ponte();
    if (p && p.salvarArquivo) {
      try { salvou = p.salvarArquivo(nome, json); } catch (e) { salvou = false; }
    }
    if (!salvou) {
      try {
        var blob = new Blob([json], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = nome;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        salvou = true;
      } catch (e) { salvou = false; }
    }

    if (salvou) {
      estado.backup.ultimo = N.chaveDia();
      salvar();
      avisar('Backup automático salvo (' + nome + ').', 'bom');
    }
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Código de barras — a ÚNICA porta de saída do app
  //
  //  Tudo o mais roda de dentro do aparelho. Este recurso consulta a Open
  //  Food Facts, e por isso vive atrás de um interruptor desligado por
  //  padrão, com o aviso na tela. O que sai daqui é o número do código de
  //  barras e nada mais — nem histórico, nem peso, nem nome.
  // ══════════════════════════════════════════════════════════════════════

  var esperandoLeitura = null;

  window.PratoScanner = {
    resultado: function (json) {
      var dados;
      try { dados = JSON.parse(json); } catch (e) { dados = { ok: false, motivo: 'resposta ilegível' }; }
      if (esperandoLeitura) { var f = esperandoLeitura; esperandoLeitura = null; f(dados); }
    }
  };

  function podeEscanear() {
    var p = ponte();
    if (!p || !p.escanear) return false;
    try { return p.temCamera(); } catch (e) { return false; }
  }

  function abrirLeitor() {
    var p = ponte();
    if (!p) { avisar('O leitor só existe no aplicativo instalado (APK).', 'ruim'); return; }
    if (!estado.rede || !estado.rede.codigoBarras) { abrirAjusteDeRede(); return; }

    avisar('Abrindo a câmera…');
    esperandoLeitura = function (dados) {
      if (!dados.ok) { avisar('Não deu: ' + (dados.motivo || 'erro'), 'ruim'); return; }
      abrirProdutoLido(dados);
    };
    try { p.escanear(); }
    catch (e) { esperandoLeitura = null; avisar('Não consegui abrir a câmera.', 'ruim'); }
  }

  function abrirProdutoLido(d) {
    var nome = (d.nome || '').trim() || 'Produto ' + d.ean;
    if (d.marca) nome += ' (' + String(d.marca).split(',')[0].trim() + ')';

    var alimento = {
      n: nome, c: 'Escaneados',
      k: Math.max(0, N.numero(d.k, 0)), p: Math.max(0, N.numero(d.p, 0)),
      ca: Math.max(0, N.numero(d.ca, 0)), g: Math.max(0, N.numero(d.g, 0)),
      meu: true, id: novoId(), ean: d.ean, u: []
    };

    comMudanca(function () {
      estado.meusAlimentos = (estado.meusAlimentos || []).concat([alimento]);
    }, SEM_FESTA);

    avisar(nome + ' adicionado ao seu catálogo.', 'bom');
    abrirPorcao(alimento);
  }

  function abrirAjusteDeRede() {
    abrirFolha('Ligar o leitor de código de barras', function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        'Hoje o Prato não faz uma única requisição para fora do aparelho. Ligar o leitor muda isso.'));

      var caixa = el('div', 'linha-simples');
      caixa.style.marginTop = '14px';
      caixa.style.display = 'block';
      caixa.appendChild(el('div', 'item-nome', 'O que passa a sair daqui'));
      caixa.appendChild(el('div', 'item-sub',
        'Só o número do código de barras que você escanear, enviado à Open Food Facts para buscar a tabela nutricional. ' +
        'Seu histórico, seu peso e seu nome continuam sem sair do aparelho.'));
      corpo.appendChild(caixa);

      var l = el('label', 'campo campo-linha');
      l.style.marginTop = '16px';
      l.appendChild(el('span', null, 'Ligar o leitor'));
      var interruptor = el('span', 'interruptor');
      var chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!(estado.rede && estado.rede.codigoBarras);
      interruptor.appendChild(chk);
      interruptor.appendChild(el('span', 'interruptor-trilho'));
      l.appendChild(interruptor);
      corpo.appendChild(l);

      var ok = el('button', 'botao botao-primario botao-bloco', 'confirmar');
      ok.type = 'button';
      ok.addEventListener('click', function () {
        estado.rede = estado.rede || {};
        estado.rede.codigoBarras = chk.checked;
        salvar();
        fecharFolha();
        desenharResultados();
        avisar(chk.checked
          ? 'Leitor ligado. Ele só consulta quando você escanear.'
          : 'Leitor desligado. O app voltou a não acessar a rede.', 'bom');
      });
      corpo.appendChild(ok);
    });
  }

  /**
   * O maior risco real de o lembrete falhar não é o código — é o
   * fabricante matando o app para poupar bateria. Perguntar custa um
   * toque; descobrir depois de duas semanas sem aviso, não.
   */
  function conferirBateria() {
    var p = ponte();
    if (!p || !p.bateriaLiberada) return;
    if (!estado.lembrete.ativo && !(estado.treino.lembrete || {}).ativo) return;

    var liberada;
    try { liberada = p.bateriaLiberada(); } catch (e) { return; }
    if (liberada) return;
    if (estado.avisouBateria) return;      // pergunta uma vez, não a cada abertura

    estado.avisouBateria = true;
    salvar();

    setTimeout(function () {
      enfileirarFesta({
        emoji: '🔋',
        titulo: 'Uma permissão a mais',
        texto: 'O Android pode matar o Prato para poupar bateria — e aí o lembrete não chega. ' +
               'Liberar leva um toque, e é o que faz o aviso funcionar de verdade.',
        acao: { rotulo: 'liberar agora', fn: function () { try { p.pedirBateria(); } catch (e) {} } }
      });
    }, 1500);
  }

  function abrirNovoAlimento() {
    abrirFolha('Cadastrar alimento', function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        'Copie do rótulo os valores por 100 g (ou 100 ml). É assim que a tabela toda funciona.'));

      var campos = el('div', 'campos');
      campos.style.marginTop = '12px';

      function campo(rotulo, tipo, sufixo, largo) {
        var l = el('label', 'campo' + (largo ? ' campo-largo' : ''));
        l.appendChild(el('span', null, rotulo));
        var caixa = el('span', 'campo-entrada');
        var i = document.createElement('input');
        i.type = tipo;
        if (tipo === 'number') { i.inputMode = 'decimal'; i.min = '0'; i.step = '0.1'; }
        caixa.appendChild(i);
        if (sufixo) caixa.appendChild(el('em', null, sufixo));
        l.appendChild(caixa);
        campos.appendChild(l);
        return i;
      }

      var iNome = campo('Nome', 'text', '', true);
      var iKcal = campo('Calorias', 'number', 'kcal');
      var iProt = campo('Proteína', 'number', 'g');
      var iCarb = campo('Carboidrato', 'number', 'g');
      var iGord = campo('Gordura', 'number', 'g');

      var lTipo = el('label', 'campo campo-largo');
      lTipo.appendChild(el('span', null, 'Medido em'));
      var selTipo = document.createElement('select');
      ['g|Gramas (sólido)', 'ml|Mililitros (líquido)'].forEach(function (par) {
        var p = par.split('|');
        var o = document.createElement('option');
        o.value = p[0]; o.textContent = p[1];
        selTipo.appendChild(o);
      });
      lTipo.appendChild(selTipo);
      campos.appendChild(lTipo);

      var iPorcaoNome = campo('Medida caseira (opcional)', 'text', '', true);
      iPorcaoNome.placeholder = 'unidade, fatia, colher…';
      var iPorcaoG = campo('Quanto pesa', 'number', 'g/ml', true);

      corpo.appendChild(campos);

      var ok = el('button', 'botao botao-primario botao-bloco', 'salvar alimento');
      ok.type = 'button';
      ok.addEventListener('click', function () {
        var nome = iNome.value.trim();
        if (!nome) { avisar('Dê um nome ao alimento.', 'ruim'); iNome.focus(); return; }

        var repetido = todosAlimentos().some(function (a) {
          return N.normalizar(a.n) === N.normalizar(nome);
        });
        if (repetido && !confirm('Já existe um alimento com esse nome. Cadastrar assim mesmo?')) return;

        var novo = {
          n: nome,
          c: 'Meus',
          k: Math.max(0, N.numero(iKcal.value, 0)),
          p: Math.max(0, N.numero(iProt.value, 0)),
          ca: Math.max(0, N.numero(iCarb.value, 0)),
          g: Math.max(0, N.numero(iGord.value, 0)),
          meu: true,
          id: novoId(),
          u: []
        };
        if (selTipo.value === 'ml') novo.ml = true;

        var pNome = iPorcaoNome.value.trim();
        var pG = N.numero(iPorcaoG.value, 0);
        if (pNome && pG > 0) novo.u.push([pNome, pG]);

        comMudanca(function () {
          estado.meusAlimentos = (estado.meusAlimentos || []).concat([novo]);
        });

        fecharFolha();
        avisar(nome + ' cadastrado.', 'bom');

        // Limpa a busca antes de mostrar "Meus": com o termo anterior ainda
        // no campo, o alimento recém-criado não casa com o filtro e a tela
        // aparece vazia logo depois de o app dizer "cadastrado".
        $('busca').value = '';
        filtroAtual = 'meus';
        marcarFiltro();
        desenharResultados();
      });
      corpo.appendChild(ok);

      setTimeout(function () { iNome.focus(); }, 90);
    });
  }

  function marcarFiltro() {
    ['todos', 'recentes', 'meus'].forEach(function (f) {
      var b = $('filtro-' + f);
      b.classList.toggle('ativo', f === filtroAtual);
      b.setAttribute('aria-pressed', f === filtroAtual ? 'true' : 'false');
    });
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Tela: TREINO
  // ══════════════════════════════════════════════════════════════════════

  var mesTreino = N.chaveDia().slice(0, 7);

  function planoAtual() { return (estado.treino || {}).plano || null; }

  function registroTreino(chave) {
    if (!estado.treino.feitos[chave]) {
      estado.treino.feitos[chave] = { sessao: '', hora: '', duracao: 0, nota: '', cargas: {}, exFeitos: [], concluido: false };
    }
    var r = estado.treino.feitos[chave];
    if (!r.cargas || typeof r.cargas !== 'object') r.cargas = {};
    if (!Array.isArray(r.exFeitos)) r.exFeitos = [];
    return r;
  }

  /** Apaga registro de treino que ficou sem nada — mesmo motivo do `podarDiasVazios`. */
  function podarTreinosVazios() {
    var feitos = estado.treino.feitos || {};
    Object.keys(feitos).forEach(function (c) {
      var r = feitos[c];
      if (!r) { delete feitos[c]; return; }
      var temCarga = r.cargas && Object.keys(r.cargas).length;
      var temMarca = r.exFeitos && r.exFeitos.length;
      if (!r.concluido && !temCarga && !temMarca && !r.nota) delete feitos[c];
    });
  }

  function desenharTreino() {
    var plano = planoAtual();
    $('treino-vazio').hidden = !!plano;
    $('treino-ativo').hidden = !plano;
    if (!plano) return;

    desenharSessaoDoDia();
    desenharAdesao();
    desenharCalendario();
    desenharPlano();
  }

  function desenharSessaoDoDia() {
    var plano = planoAtual();
    var chave = dataAtual;
    var sessao = N.sessaoEfetiva(estado, chave);
    var concluido = N.treinouEm(estado, chave);
    var hoje = N.chaveDia();

    $('treino-data').textContent = chave === hoje ? 'hoje' : N.rotuloDia(chave);

    var chip = $('treino-chip');
    chip.className = 'chip-sessao';
    if (!sessao) { chip.classList.add('descanso'); chip.textContent = 'descanso'; }
    else if (concluido) { chip.classList.add('feito'); chip.textContent = '✓ treino ' + sessao.chave; }
    else { chip.textContent = 'treino ' + sessao.chave; }

    $('treino-descanso').hidden = !!sessao;
    $('treino-conteudo').hidden = !sessao;

    if (!sessao) {
      var prox = N.proximoDiaDeTreino(plano, N.somarDias(chave, 1));
      var sProx = prox ? N.sessaoEfetiva(estado, prox) : null;
      $('descanso-titulo').textContent = chave === hoje ? 'Hoje é descanso' : 'Descanso';
      $('descanso-proximo').textContent = sProx
        ? 'O próximo é ' + N.rotuloDia(prox) + ' — ' + sProx.nome + '.'
        : 'Nenhum treino programado à frente.';
      return;
    }

    $('sessao-nome').textContent = sessao.nome;
    $('sessao-grupos').textContent = (sessao.grupos || [])
      .map(function (g) { return (T.GRUPOS[g] || {}).nome || g; })
      .join(' · ');

    desenharExercicios(sessao, chave, concluido);

    $('marcar-treino').hidden = concluido;
    $('desmarcar-treino').hidden = !concluido;
  }

  function desenharExercicios(sessao, chave, concluido) {
    var caixa = $('lista-exercicios');
    limpar(caixa);

    var reg = estado.treino.feitos[chave] || { cargas: {}, exFeitos: [] };
    var exercicios = sessao.exercicios || [];

    if (!exercicios.length) {
      caixa.appendChild(el('p', 'detalhe', 'Esta sessão está sem exercícios. Toque em "trocar a divisão" para escolher um modelo pronto.'));
      return;
    }

    exercicios.forEach(function (item) {
      var def = T.exercicioPorId(item.id);
      var nome = def ? def.n : item.id;
      var linha = el('div', 'exercicio');
      var marcado = (reg.exFeitos || []).indexOf(item.id) !== -1;
      if (marcado || concluido) linha.classList.add('riscado');

      var check = el('button', 'ex-marcar', '✓');
      check.type = 'button';
      check.setAttribute('aria-pressed', (marcado || concluido) ? 'true' : 'false');
      check.setAttribute('aria-label', 'Marcar ' + nome + ' como feito');
      check.addEventListener('click', function () { alternarExercicio(chave, item.id); });
      linha.appendChild(check);

      var info = el('div', 'ex-info');
      info.appendChild(el('div', 'ex-nome', nome));

      var sub = el('div', 'ex-sub');
      sub.appendChild(document.createTextNode(item.series + ' × ' + item.reps));

      // A carga anterior é o dado mais útil da ficha: é contra ela que se
      // decide se hoje sobe o peso.
      var anterior = N.ultimaCarga(estado, item.id);
      var atual = N.numero(reg.cargas[item.id], 0);
      if (anterior) {
        sub.appendChild(document.createTextNode(' · última ' + N.fmt(anterior.carga, anterior.carga % 1 ? 1 : 0) + ' kg'));
        if (atual > 0 && atual > anterior.carga) {
          var subiu = el('span', 'subiu', '  ↑ +' + N.fmt(atual - anterior.carga, 1) + ' kg');
          sub.appendChild(subiu);
        }
      }
      info.appendChild(sub);
      linha.appendChild(info);

      // Cronômetro de descanso + histórico de carga. O tempo já estava
      // definido pelo objetivo (180/75/40 s) e o app não usava. O ícone
      // existe porque ninguém adivinha que o nome é clicável.
      info.style.cursor = 'pointer';
      info.addEventListener('click', function () { abrirExercicio(item, def, chave); });

      var relogioBt = el('button', 'ex-acao', '⏱');
      relogioBt.type = 'button';
      relogioBt.setAttribute('aria-label', 'Descanso e histórico de ' + nome);
      relogioBt.title = 'Cronômetro de descanso e evolução da carga';
      relogioBt.addEventListener('click', function (ev) {
        ev.stopPropagation();
        abrirExercicio(item, def, chave);
      });

      var caixaCarga = el('div', 'ex-carga');
      var campo = document.createElement('input');
      campo.type = 'number';
      campo.inputMode = 'decimal';
      campo.min = '0';
      campo.step = '2.5';
      campo.placeholder = anterior ? String(anterior.carga) : '—';
      campo.setAttribute('aria-label', 'Carga em quilos para ' + nome);
      if (atual > 0) campo.value = atual;
      campo.addEventListener('change', function () { anotarCarga(chave, item.id, campo.value); });
      caixaCarga.appendChild(campo);
      caixaCarga.appendChild(el('em', null, 'kg'));
      linha.appendChild(caixaCarga);
      linha.appendChild(relogioBt);

      caixa.appendChild(linha);
    });
  }

  // ─── Cronômetro de descanso + histórico de carga ──────────────────────

  var relogioDescanso = 0;

  /**
   * A folha do exercício: descanso e evolução da carga.
   *
   * O cronômetro roda enquanto a folha está aberta. Não vira alarme do
   * sistema de propósito: descanso é coisa de 40 a 180 segundos, com o
   * celular na mão — agendar no AlarmManager custaria um alarme por série
   * e um aviso que chega depois de a pessoa já ter voltado à barra.
   */
  function abrirExercicio(item, def, chave) {
    var nome = def ? def.n : item.id;
    var objetivo = (T.OBJETIVOS[(planoAtual() || {}).objetivo || 'hipertrofia']) || {};
    var descanso = Math.max(10, N.numero(objetivo.descanso, 75));

    abrirFolha(nome, function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        item.series + ' séries × ' + item.reps + ' repetições' +
        (def ? ' · ' + ((T.GRUPOS[def.g] || {}).nome || def.g) + ' · ' + def.e : '')));

      // ── Cronômetro ──
      var relogio = el('div', 'cronometro');
      var mostrador = el('strong', 'cronometro-numero', formatarSegundos(descanso));
      relogio.appendChild(mostrador);
      var legenda = el('span', 'cronometro-legenda', 'descanso de ' + (objetivo.nome || 'hipertrofia').toLowerCase());
      relogio.appendChild(legenda);
      corpo.appendChild(relogio);

      var acoes = el('div', 'acoes-rapidas');
      acoes.style.marginTop = '12px';
      var btIniciar = el('button', 'botao botao-primario', 'iniciar descanso');
      btIniciar.type = 'button';
      var btParar = el('button', 'botao', 'zerar');
      btParar.type = 'button';
      acoes.appendChild(btIniciar);
      acoes.appendChild(btParar);
      corpo.appendChild(acoes);

      var restante = descanso;
      function parar() {
        clearInterval(relogioDescanso);
        relogioDescanso = 0;
        btIniciar.textContent = 'iniciar descanso';
        relogio.classList.remove('correndo', 'acabou');
      }
      function zerar() {
        parar();
        restante = descanso;
        mostrador.textContent = formatarSegundos(restante);
      }
      btParar.addEventListener('click', zerar);

      btIniciar.addEventListener('click', function () {
        if (relogioDescanso) { parar(); return; }
        if (restante <= 0) restante = descanso;
        btIniciar.textContent = 'pausar';
        relogio.classList.add('correndo');
        relogio.classList.remove('acabou');

        relogioDescanso = setInterval(function () {
          restante--;
          mostrador.textContent = formatarSegundos(Math.max(0, restante));
          if (restante > 0) return;
          parar();
          relogio.classList.add('acabou');
          mostrador.textContent = 'vai!';
          tocarSino(true);
          if (navigator.vibrate) { try { navigator.vibrate([120, 80, 120]); } catch (e) {} }
        }, 1000);
      });

      // ── Histórico de carga ──
      var hist = N.historicoDeCarga(estado, item.id);
      var titulo = el('h3', 'sessao-nome', 'Carga');
      titulo.style.fontSize = '1rem';
      titulo.style.marginTop = '20px';
      corpo.appendChild(titulo);

      if (hist.length < 2) {
        corpo.appendChild(el('p', 'detalhe',
          hist.length === 1
            ? 'Uma anotação: ' + N.fmt(hist[0].carga, 1) + ' kg em ' + N.rotuloDia(hist[0].chave) + '. Com a segunda já dá para ver a evolução.'
            : 'Nenhuma carga anotada ainda. Preencha o campo de kg na ficha e o histórico começa aqui.'));
      } else {
        var barras = el('div', 'carga-barras');
        var maiorCarga = hist.reduce(function (a, h) { return Math.max(a, h.carga); }, 0);
        hist.slice(-14).forEach(function (h, i, lista) {
          var col = el('div', 'carga-col');
          var haste = el('div', 'carga-haste');
          haste.style.height = Math.max(6, (h.carga / maiorCarga) * 100) + '%';
          if (i === lista.length - 1) haste.classList.add('atual');
          col.appendChild(haste);
          col.appendChild(el('span', null, N.fmt(h.carga, h.carga % 1 ? 1 : 0)));
          col.title = N.fmt(h.carga, 1) + ' kg em ' + N.rotuloDia(h.chave);
          barras.appendChild(col);
        });
        corpo.appendChild(barras);

        var primeiro = hist[0], ultimo = hist[hist.length - 1];
        var delta = ultimo.carga - primeiro.carga;
        corpo.appendChild(el('p', 'detalhe',
          (delta > 0 ? 'Subiu ' + N.fmt(delta, 1) + ' kg' :
           delta < 0 ? 'Caiu ' + N.fmt(-delta, 1) + ' kg' : 'Mesma carga') +
          ' desde ' + N.rotuloDia(primeiro.chave) + ' · ' + hist.length + ' anotações. ' +
          (objetivo.nota || '')));
      }

      // Parar o cronômetro ao fechar a folha, senão ele continua correndo
      // por trás e apita com a tela em outra coisa.
      var fecharAntes = fecharFolha;
      $('folha-fechar').addEventListener('click', parar, { once: true });
      $('folha-fundo').addEventListener('click', parar, { once: true });
      void fecharAntes;
    });
  }

  function formatarSegundos(s) {
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m > 0 ? m + ':' + ('0' + r).slice(-2) : String(r);
  }

  function alternarExercicio(chave, exId) {
    comMudanca(function () {
      var r = registroTreino(chave);
      var i = r.exFeitos.indexOf(exId);
      if (i === -1) r.exFeitos.push(exId); else r.exFeitos.splice(i, 1);
      podarTreinosVazios();
    }, SEM_FESTA);
    desenharTreino();
  }

  // Trava de reentrância: ver o comentário de `limpar`. Sem ela, gravar
  // uma carga com o campo em foco entra em `anotarCarga` duas vezes —
  // a segunda disparada pelo `change` que o próprio redesenho provocou.
  var anotando = false;

  function anotarCarga(chave, exId, valor) {
    if (anotando) return;
    anotando = true;
    try {
      var kg = Math.max(0, N.numero(valor, 0));
      comMudanca(function () {
        var r = registroTreino(chave);
        if (kg > 0) r.cargas[exId] = kg; else delete r.cargas[exId];
        podarTreinosVazios();
      }, SEM_FESTA);
      desenharTreino();
    } finally {
      anotando = false;
    }
  }

  function marcarTreino(chave) {
    var alvo = chave || dataAtual;
    var sessao = N.sessaoEfetiva(estado, alvo);
    if (!sessao) { avisar('Este dia é de descanso.', 'ruim'); return; }

    comMudanca(function () {
      var r = registroTreino(alvo);
      r.sessao = sessao.chave;
      r.hora = agoraHHMM();
      r.concluido = true;
      // Marcar o treino inteiro marca todos os exercícios: quem tocou no
      // botão final não vai voltar para riscar um por um.
      r.exFeitos = (sessao.exercicios || []).map(function (e) { return e.id; });
    });

    avisar('Treino ' + sessao.chave + ' concluído 💪', 'bom');
    desenharTreino();
  }

  function desmarcarTreino(chave) {
    var alvo = chave || dataAtual;
    comMudanca(function () {
      var r = estado.treino.feitos[alvo];
      if (!r) return;
      r.concluido = false;
      r.exFeitos = [];
      podarTreinosVazios();
    }, SEM_FESTA);
    desenharTreino();
  }

  function desenharAdesao() {
    var semana = N.adesaoDaSemana(estado, dataAtual);
    var mes = N.adesaoDoMes(estado, mesTreino);
    var seq = N.sequenciaDeTreino(estado, N.chaveDia());

    $('placar-semana').textContent = semana.feitos + '/' + semana.previstos;
    $('placar-mes').textContent = mes.feitos + '/' + mes.previstos;
    $('placar-seq-treino').textContent = seq;

    var caixa = $('barra-adesao');
    limpar(caixa);
    caixa.appendChild(linhaDeBarra({
      id: 'adesao', nome: 'Adesão do mês', unidade: 'treinos', emoji: '💪', cor: 'pers',
      exceder: 'piso', personalizada: false,
      prog: N.progresso(mes.feitos, mes.previstos)
    }));

    var falta = Math.max(0, semana.previstosAteHoje - semana.feitos);
    var restam = semana.previstos - semana.feitos;
    var texto;
    if (!semana.previstos) texto = 'Nenhum treino previsto nesta semana.';
    else if (semana.feitos >= semana.previstos) texto = 'Semana completa. Todos os treinos previstos foram feitos.';
    else if (falta > 0) texto = falta === 1 ? 'Você está com 1 treino atrasado nesta semana.'
                                            : 'Você está com ' + falta + ' treinos atrasados nesta semana.';
    else texto = 'Em dia com a semana — ' +
                 (restam === 1 ? 'falta 1 treino' : 'faltam ' + restam + ' treinos') + ' pela frente.';

    var nota = el('p', 'detalhe', texto);
    nota.style.marginTop = '10px';
    caixa.appendChild(nota);
  }

  function desenharCalendario() {
    var dias = N.calendarioDoMes(estado, mesTreino);
    var grade = $('calendario');
    limpar(grade);

    var partes = mesTreino.split('-');
    var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    $('treino-mes-rotulo').textContent = MESES[+partes[1] - 1] + ' de ' + partes[0];

    // Casas vazias até a primeira segunda-feira: sem elas o dia 1 cai na
    // coluna errada e o calendário inteiro fica deslocado.
    var recuo = (N.deChave(dias[0].chave).getDay() + 6) % 7;
    for (var v = 0; v < recuo; v++) grade.appendChild(el('div', 'cal-dia vazia'));

    dias.forEach(function (d) {
      var b = el('button', 'cal-dia');
      b.type = 'button';

      if (d.feito) b.classList.add('feito');
      else if (d.perdido) b.classList.add('perdido');
      else if (d.sessao) b.classList.add('previsto');
      if (d.hoje) b.classList.add('hoje');
      if (d.futuro) b.classList.add('futuro');

      b.appendChild(el('span', null, d.dia));
      b.appendChild(el('span', 'cal-marca', d.sessao ? d.sessao.chave : '·'));

      var situacao = d.feito ? 'feito' : (d.perdido ? 'perdido' : (d.sessao ? 'previsto' : 'descanso'));
      b.title = N.rotuloDia(d.chave) + ' — ' + (d.sessao ? d.sessao.nome + ' (' + situacao + ')' : 'descanso');
      b.setAttribute('aria-label', b.title);

      b.addEventListener('click', function () {
        dataAtual = d.chave;
        ultimoDesfazer = null;
        desenharTreino();
        desenharHoje();
      });
      grade.appendChild(b);
    });
  }

  function desenharPlano() {
    var plano = planoAtual();
    if (!plano) return;

    $('plano-nome').textContent = plano.nome;
    var divisao = T.divisaoPorId(plano.divisao);
    var qtdSessoes = (plano.sessoes || []).length;
    var porSemana = plano.diasDaSemana.length;

    var resumo = qtdSessoes + (qtdSessoes === 1 ? ' sessão' : ' sessões') +
                 ' · ' + porSemana + '× por semana · começou em ' + N.rotuloDia(plano.inicio) + '.';
    if (divisao && porSemana < qtdSessoes) {
      resumo += ' ⚠️ Com ' + porSemana + ' dias por semana, cada sessão volta a cada ' +
                Math.ceil(qtdSessoes / porSemana) + ' semanas — é pouco estímulo por grupo.';
    }
    $('plano-resumo').textContent = resumo;

    var caixaDias = $('dias-semana');
    limpar(caixaDias);
    for (var d = 0; d < 7; d++) {
      (function (dia) {
        var ativo = plano.diasDaSemana.indexOf(dia) !== -1;
        var f = el('button', 'ficha' + (ativo ? ' ativa' : ''), NOME_DIA[dia]);
        f.type = 'button';
        f.setAttribute('aria-pressed', ativo ? 'true' : 'false');
        f.addEventListener('click', function () { alternarDiaDaSemana(dia); });
        caixaDias.appendChild(f);
      })(d);
    }

    $('treino-objetivo').value = plano.objetivo || 'hipertrofia';
    $('treino-horario').value = plano.horario || '18:00';
    var obj = T.OBJETIVOS[plano.objetivo || 'hipertrofia'];
    $('objetivo-nota').textContent = obj ? obj.desc + ' ' + obj.nota : '';
  }

  function alternarDiaDaSemana(dia) {
    var plano = planoAtual();
    if (!plano) return;
    var dias = plano.diasDaSemana.slice();
    var i = dias.indexOf(dia);
    if (i === -1) dias.push(dia); else dias.splice(i, 1);
    if (!dias.length) { avisar('Escolha pelo menos um dia.', 'ruim'); return; }

    comMudanca(function () { plano.diasDaSemana = dias.sort(); }, SEM_FESTA);
    desenharTreino();
    desenharHoje();
  }

  // ─── Montar / trocar a divisão ────────────────────────────────────────

  function abrirMontarTreino() {
    var plano = planoAtual();
    var escolhido = plano ? plano.divisao : null;
    var diasEscolhidos = plano ? plano.diasDaSemana.slice() : null;

    abrirFolha(plano ? 'Trocar a divisão' : 'Montar o treino', function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        'Escolha como o mês se divide. Dá para trocar depois sem perder o histórico.'));

      var lista = el('div', 'divisoes');
      lista.style.marginTop = '12px';

      T.DIVISOES.forEach(function (div) {
        var b = el('button', 'divisao' + (div.id === escolhido ? ' escolhida' : ''));
        b.type = 'button';

        var topo = el('div', 'divisao-topo');
        var nome = el('span', 'divisao-nome', (div.emoji || '') + ' ' + div.nome);
        topo.appendChild(nome);
        topo.appendChild(el('span', 'divisao-meta', div.freq + '×/semana · ' + div.nivel));
        b.appendChild(topo);
        b.appendChild(el('div', 'divisao-desc', div.desc));

        b.addEventListener('click', function () {
          escolhido = div.id;
          if (!diasEscolhidos) diasEscolhidos = (div.dias || [1, 3, 5]).slice();
          Array.prototype.forEach.call(lista.children, function (c) { c.classList.remove('escolhida'); });
          b.classList.add('escolhida');
          desenharDiasDaFolha();
        });
        lista.appendChild(b);
      });
      corpo.appendChild(lista);

      var rotuloDias = el('p', 'detalhe');
      rotuloDias.style.marginTop = '16px';
      rotuloDias.textContent = 'Em que dias você treina?';
      corpo.appendChild(rotuloDias);

      var fichasDias = el('div', 'fichas');
      fichasDias.style.marginTop = '8px';
      corpo.appendChild(fichasDias);

      var aviso = el('p', 'detalhe');
      corpo.appendChild(aviso);

      function desenharDiasDaFolha() {
        limpar(fichasDias);
        var base = diasEscolhidos || [1, 3, 5];
        for (var d = 0; d < 7; d++) {
          (function (dia) {
            var ativo = base.indexOf(dia) !== -1;
            var f = el('button', 'ficha' + (ativo ? ' ativa' : ''), NOME_DIA[dia]);
            f.type = 'button';
            f.addEventListener('click', function () {
              var i = diasEscolhidos.indexOf(dia);
              if (i === -1) diasEscolhidos.push(dia); else diasEscolhidos.splice(i, 1);
              diasEscolhidos.sort();
              desenharDiasDaFolha();
            });
            fichasDias.appendChild(f);
          })(d);
        }

        var div = T.divisaoPorId(escolhido);
        if (!div) { aviso.textContent = ''; return; }
        var n = (div.sessoes || []).length;
        var porSem = (diasEscolhidos || []).length;
        if (!porSem) aviso.textContent = 'Escolha pelo menos um dia.';
        else if (n && porSem < n) {
          aviso.textContent = '⚠️ São ' + n + ' sessões em ' + porSem +
            ' dias por semana: cada uma volta a cada ' + Math.ceil(n / porSem) +
            ' semanas. O modelo foi feito para ' + div.freq + '× por semana.';
        } else if (n && porSem > n) {
          aviso.textContent = 'Com ' + porSem + ' dias, a rotação de ' + n +
            ' sessões repete mais de uma vez por semana — bom para volume.';
        } else aviso.textContent = 'Frequência certa para este modelo.';
      }
      desenharDiasDaFolha();

      var ok = el('button', 'botao botao-primario botao-bloco', plano ? 'trocar a divisão' : 'criar o plano');
      ok.type = 'button';
      ok.addEventListener('click', function () {
        var div = T.divisaoPorId(escolhido);
        if (!div) { avisar('Escolha uma divisão.', 'ruim'); return; }
        if (!diasEscolhidos || !diasEscolhidos.length) { avisar('Escolha pelo menos um dia.', 'ruim'); return; }

        if (plano && !confirm('Trocar para "' + div.nome + '"?\n\nO histórico de treinos e cargas fica guardado.')) return;

        var novo = N.criarPlano(div, {
          diasDaSemana: diasEscolhidos,
          objetivo: plano ? plano.objetivo : 'hipertrofia',
          horario: plano ? plano.horario : '18:00',
          inicio: N.chaveDia()
        });
        N.aplicarObjetivo(novo, novo.objetivo, T.OBJETIVOS);

        comMudanca(function () { estado.treino.plano = novo; }, SEM_FESTA);
        fecharFolha();
        avisar(div.nome + ' montado 💪', 'bom');
        mesTreino = N.chaveDia().slice(0, 7);
        desenharTreino();
        desenharHoje();
        reagendarLembreteTreino();
      });
      corpo.appendChild(ok);
    });
  }

  /** Trocar a sessão de hoje sem mexer no plano — vale quando o dia virou. */
  function abrirTrocarSessao() {
    var plano = planoAtual();
    if (!plano || !(plano.sessoes || []).length) return;

    abrirFolha('Trocar o treino de hoje', function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        'A rotação segue igual — isto só troca o que você faz nesta data.'));

      var lista = el('div', 'divisoes');
      lista.style.marginTop = '12px';

      plano.sessoes.forEach(function (s) {
        var b = el('button', 'divisao');
        b.type = 'button';
        var topo = el('div', 'divisao-topo');
        topo.appendChild(el('span', 'divisao-nome', 'Treino ' + s.chave));
        topo.appendChild(el('span', 'divisao-meta', (s.exercicios || []).length + ' exercícios'));
        b.appendChild(topo);
        b.appendChild(el('div', 'divisao-desc', s.nome));
        b.addEventListener('click', function () {
          comMudanca(function () {
            var r = registroTreino(dataAtual);
            r.trocaSessao = s.chave;
          }, SEM_FESTA);
          fecharFolha();
          desenharTreino();
          avisar('Hoje virou o treino ' + s.chave + '.');
        });
        lista.appendChild(b);
      });
      corpo.appendChild(lista);
    });
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Tela: METAS
  // ══════════════════════════════════════════════════════════════════════

  function desenharMetas() {
    var m = estado.metas;
    $('meta-kcal').value = m.kcal || 0;
    $('meta-prot').value = m.prot || 0;
    $('meta-carb').value = m.carb || 0;
    $('meta-gord').value = m.gord || 0;
    $('meta-agua').value = m.agua || 0;
    $('meta-principal').value = m.principal || 'agua';
    $('periodo-palavra').textContent = m.periodo === 'semana' ? 'semana' : 'dia';

    $('periodo-dia').classList.toggle('ativo', m.periodo !== 'semana');
    $('periodo-dia').setAttribute('aria-pressed', m.periodo !== 'semana' ? 'true' : 'false');
    $('periodo-semana').classList.toggle('ativo', m.periodo === 'semana');
    $('periodo-semana').setAttribute('aria-pressed', m.periodo === 'semana' ? 'true' : 'false');

    $('garrafa-ml').value = estado.garrafa;
    desenharPresetsGarrafa();
    atualizarContaGarrafa();

    $('lembrete-ativo').checked = !!estado.lembrete.ativo;
    $('lembrete-intervalo').value = estado.lembrete.intervaloMin;
    $('lembrete-inicio').value = estado.lembrete.inicio;
    $('lembrete-fim').value = estado.lembrete.fim;
    $('lembrete-som').checked = !!estado.lembrete.som;
    $('lembrete-config').style.display = estado.lembrete.ativo ? '' : 'none';
    atualizarEstadoLembrete();

    var p = estado.perfil;
    $('perfil-peso').value = p.peso || '';
    $('perfil-altura').value = p.altura || '';
    $('perfil-idade').value = p.idade || '';
    $('perfil-sexo').value = p.sexo || 'm';
    $('perfil-atividade').value = p.atividade || 'leve';
    $('perfil-objetivo').value = p.objetivo || 'manter';
    $('perfil-preset').value = p.preset || 'equilibrado';
    atualizarCalculadora();

    $('perfil-nome').value = estado.perfil.nome || '';
    atualizarPreviaNome();

    var lt = (estado.treino || {}).lembrete || {};
    $('treino-lembrete-ativo').checked = !!lt.ativo;
    $('treino-antecedencia').value = N.numero(lt.antecedenciaMin, 0);
    $('treino-lembrete-config').style.display = lt.ativo ? '' : 'none';
    atualizarEstadoLembreteTreino();

    $('ajuste-fundo').checked = estado.fundo !== false;
    $('ajuste-backup').checked = !(estado.backup && estado.backup.ativo === false);
    desenharMetasPersonalizadas();
  }

  function desenharPresetsGarrafa() {
    var caixa = $('presets-garrafa');
    limpar(caixa);
    for (var i = 0; i < PRESETS_GARRAFA.length; i++) {
      (function (ml) {
        var f = el('button', 'ficha' + (estado.garrafa === ml ? ' ativa' : ''), N.fmtMl(ml));
        f.type = 'button';
        f.addEventListener('click', function () {
          estado.garrafa = ml;
          $('garrafa-ml').value = ml;
          salvar();
          desenharPresetsGarrafa();
          atualizarContaGarrafa();
          desenharHoje();
        });
        caixa.appendChild(f);
      })(PRESETS_GARRAFA[i]);
    }
  }

  function atualizarContaGarrafa() {
    var alvoDia = N.alvoPara(estado.metas, 'agua', 'dia');
    if (alvoDia <= 0 || estado.garrafa <= 0) {
      $('garrafa-conta').textContent = 'Defina a meta de água acima para ver a conta.';
      return;
    }
    var g = N.garrafas(alvoDia, estado.garrafa, 0);
    $('garrafa-conta').textContent =
      'Para bater ' + N.fmtMl(alvoDia) + ' por dia com uma garrafa de ' + N.fmtMl(estado.garrafa) +
      ', são ' + g.total + (g.total === 1 ? ' garrafa' : ' garrafas') + ' por dia.';
  }

  function atualizarCalculadora() {
    var p = estado.perfil;
    var kcal = N.gastoEstimado(p);
    if (!kcal) {
      $('calc-resultado').textContent = 'Preencha peso, altura e idade para ver a sugestão.';
      $('aplicar-sugestao').disabled = true;
      $('aplicar-sugestao').style.opacity = '.45';
      return;
    }
    var macros = N.macrosDe(kcal, p.preset || 'equilibrado');
    var agua = N.aguaSugerida(p);

    var campo = $('calc-resultado');
    limpar(campo);
    campo.appendChild(document.createTextNode(
      kcal + ' kcal · ' + macros.prot + ' g de proteína · ' + macros.carb + ' g de carboidrato · ' +
      macros.gord + ' g de gordura · ' + N.fmtMl(agua) + ' de água, por dia.'));

    // A fórmula não sabe com quem está falando. Um déficit sobre um corpo
    // pequeno pode cair muito abaixo do que se sustenta — e um app de
    // alimentação que cospe esse número calado não está ajudando.
    var piso = p.sexo === 'f' ? 1200 : 1500;
    if (kcal < piso) {
      var alerta = el('span', 'nota-alerta',
        ' ⚠️ Esse valor está abaixo do que costuma se sustentar com segurança. ' +
        'Vale conversar com um nutricionista antes de adotar.');
      campo.appendChild(alerta);
    }

    $('aplicar-sugestao').disabled = false;
    $('aplicar-sugestao').style.opacity = '';
  }

  function lerPerfil() {
    estado.perfil = {
      nome: estado.perfil.nome || '',
      peso: N.numero($('perfil-peso').value, 0),
      altura: N.numero($('perfil-altura').value, 0),
      idade: N.numero($('perfil-idade').value, 0),
      sexo: $('perfil-sexo').value,
      atividade: $('perfil-atividade').value,
      objetivo: $('perfil-objetivo').value,
      preset: $('perfil-preset').value
    };
    salvar();
    atualizarCalculadora();
  }

  function desenharMetasPersonalizadas() {
    var lista = $('lista-metas-pers');
    limpar(lista);
    var pers = estado.metas.personalizadas || [];

    if (!pers.length) {
      lista.appendChild(el('p', 'detalhe', 'Nenhuma ainda.'));
      return;
    }

    for (var i = 0; i < pers.length; i++) {
      (function (m) {
        var linha = el('div', 'linha-simples');
        linha.appendChild(el('span', null, m.emoji || '⭐'));

        var info = el('div', 'item-info');
        info.appendChild(el('div', 'item-nome', m.nome));
        info.appendChild(el('div', 'item-sub', N.fmt(m.alvo, 0) + ' ' + (m.unidade || '') +
          ' por ' + (estado.metas.periodo === 'semana' ? 'semana' : 'dia')));
        linha.appendChild(info);

        var apagar = el('button', 'item-apagar', '×');
        apagar.type = 'button';
        apagar.setAttribute('aria-label', 'Remover meta ' + m.nome);
        apagar.addEventListener('click', function () {
          if (!confirm('Remover a meta "' + m.nome + '"? O histórico dela some do painel.')) return;
          comMudanca(function () {
            estado.metas.personalizadas = estado.metas.personalizadas.filter(function (x) { return x.id !== m.id; });
          }, SEM_FESTA);
          desenharMetasPersonalizadas();
        });
        linha.appendChild(apagar);
        lista.appendChild(linha);
      })(pers[i]);
    }
  }

  function abrirNovaMetaPersonalizada() {
    abrirFolha('Nova meta', function (corpo) {
      corpo.appendChild(el('p', 'detalhe',
        'Para o que a tabela nutricional não cobre. Você marca o progresso com os botões + e − na tela Hoje.'));

      var campos = el('div', 'campos');
      campos.style.marginTop = '12px';

      var lNome = el('label', 'campo campo-largo');
      lNome.appendChild(el('span', null, 'Nome'));
      var iNome = document.createElement('input');
      iNome.type = 'text'; iNome.placeholder = 'Porções de fruta';
      lNome.appendChild(iNome);
      campos.appendChild(lNome);

      var lAlvo = el('label', 'campo');
      lAlvo.appendChild(el('span', null, 'Quanto'));
      var iAlvo = document.createElement('input');
      iAlvo.type = 'number'; iAlvo.inputMode = 'decimal'; iAlvo.min = '0'; iAlvo.step = '1'; iAlvo.value = '5';
      lAlvo.appendChild(iAlvo);
      campos.appendChild(lAlvo);

      var lUn = el('label', 'campo');
      lUn.appendChild(el('span', null, 'Unidade'));
      var iUn = document.createElement('input');
      iUn.type = 'text'; iUn.placeholder = 'porções'; iUn.value = '';
      lUn.appendChild(iUn);
      campos.appendChild(lUn);

      var lEmoji = el('label', 'campo campo-largo');
      lEmoji.appendChild(el('span', null, 'Ícone'));
      var iEmoji = document.createElement('input');
      iEmoji.type = 'text'; iEmoji.maxLength = 4; iEmoji.value = '⭐';
      lEmoji.appendChild(iEmoji);
      campos.appendChild(lEmoji);

      corpo.appendChild(campos);

      var fichas = el('div', 'fichas');
      fichas.style.marginTop = '10px';
      ['🍎', '🥦', '☕', '🍺', '💊', '🚶', '🏋️', '😴'].forEach(function (e2) {
        var f = el('button', 'ficha', e2);
        f.type = 'button';
        f.addEventListener('click', function () { iEmoji.value = e2; });
        fichas.appendChild(f);
      });
      corpo.appendChild(fichas);

      var ok = el('button', 'botao botao-primario botao-bloco', 'criar meta');
      ok.type = 'button';
      ok.addEventListener('click', function () {
        var nome = iNome.value.trim();
        var alvo = N.numero(iAlvo.value, 0);
        if (!nome) { avisar('Dê um nome à meta.', 'ruim'); iNome.focus(); return; }
        if (alvo <= 0) { avisar('O alvo tem de ser maior que zero.', 'ruim'); iAlvo.focus(); return; }

        var nova = {
          id: 'p' + novoId(),
          nome: nome,
          unidade: iUn.value.trim(),
          alvo: alvo,
          emoji: iEmoji.value.trim() || '⭐'
        };

        comMudanca(function () {
          estado.metas.personalizadas = (estado.metas.personalizadas || []).concat([nova]);
        }, SEM_FESTA);

        // a meta nova passa a poder ser a principal
        recarregarOpcoesPrincipal();
        fecharFolha();
        avisar('Meta "' + nome + '" criada.', 'bom');
        desenharMetasPersonalizadas();
      });
      corpo.appendChild(ok);

      setTimeout(function () { iNome.focus(); }, 90);
    });
  }

  function recarregarOpcoesPrincipal() {
    var sel = $('meta-principal');
    var atual = estado.metas.principal || 'agua';
    limpar(sel);

    var fixas = [['agua', 'Água'], ['kcal', 'Calorias'], ['prot', 'Proteína'], ['carb', 'Carboidrato'], ['gord', 'Gordura']];
    for (var i = 0; i < fixas.length; i++) {
      var o = document.createElement('option');
      o.value = fixas[i][0]; o.textContent = fixas[i][1];
      sel.appendChild(o);
    }
    var pers = estado.metas.personalizadas || [];
    for (var j = 0; j < pers.length; j++) {
      var o2 = document.createElement('option');
      o2.value = pers[j].id; o2.textContent = (pers[j].emoji || '⭐') + ' ' + pers[j].nome;
      sel.appendChild(o2);
    }
    sel.value = atual;
    if (sel.value !== atual) { sel.value = 'agua'; estado.metas.principal = 'agua'; }
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Tela: CONQUISTAS
  // ══════════════════════════════════════════════════════════════════════

  // ══════════════════════════════════════════════════════════════════════
  //  Relatório — a prestação de contas
  // ══════════════════════════════════════════════════════════════════════

  var relTipo = 'mes';
  var relChave = N.chaveDia();

  function desenharRelatorio() {
    var chaves = relTipo === 'mes'
      ? N.diasDoMes(relChave.slice(0, 7))
      : N.diasDaSemana(relChave);

    var rel = N.relatorio(estado, chaves);
    var anteriorChave = N.periodoAnterior(relTipo, relTipo === 'mes' ? relChave.slice(0, 7) : relChave);
    var anterior = N.relatorio(estado, relTipo === 'mes'
      ? N.diasDoMes(anteriorChave)
      : N.diasDaSemana(anteriorChave));

    var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
                 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    $('rel-rotulo').textContent = relTipo === 'mes'
      ? MESES[+relChave.slice(5, 7) - 1] + ' de ' + relChave.slice(0, 4)
      : N.rotuloDia(chaves[0]) + ' — ' + N.rotuloDia(chaves[6]);

    $('rel-cobertura').textContent = rel.diasComRegistro + ' de ' + rel.dias +
      (rel.dias === 1 ? ' dia' : ' dias');

    var caixa = $('rel-numeros');
    limpar(caixa);

    if (!rel.diasComRegistro) {
      $('rel-vazio').hidden = false;
      $('rel-vazio').textContent = 'Nada registrado neste período.';
      limpar($('rel-comparacao'));
      $('cartao-observacoes').hidden = true;
      return;
    }
    $('rel-vazio').hidden = true;

    // As médias são POR DIA REGISTRADO. Dividir pelo mês inteiro quando
    // metade ficou em branco devolve número que não descreve nada.
    var blocos = [
      { rotulo: 'kcal por dia', valor: N.fmt(rel.medias.kcal, 0), cor: 'kcal' },
      { rotulo: 'proteína/dia', valor: N.fmt(rel.medias.prot, 0) + ' g', cor: 'prot' },
      { rotulo: 'água por dia', valor: N.fmtMl(rel.medias.agua), cor: 'agua' },
      { rotulo: 'dias na meta', valor: rel.batidos + '/' + rel.dias, cor: 'ok' }
    ];
    if (rel.treino.previstos) {
      blocos.push({ rotulo: 'treinos', valor: rel.treino.feitos + '/' + rel.treino.previstos, cor: 'pers' });
    }
    if (rel.peso) {
      blocos.push({
        rotulo: 'peso', cor: 'gord',
        valor: (rel.peso.variacao > 0 ? '+' : '') + N.fmt(rel.peso.variacao, 1) + ' kg'
      });
    }
    if (rel.perfeitos) blocos.push({ rotulo: 'dias perfeitos', valor: rel.perfeitos, cor: 'carb' });

    blocos.forEach(function (b) {
      var d = el('div', 'rel-bloco');
      var v = el('strong', null, String(b.valor));
      v.style.color = 'var(--' + b.cor + ')';
      d.appendChild(v);
      d.appendChild(el('span', null, b.rotulo));
      caixa.appendChild(d);
    });

    desenharComparacao(rel, anterior);
    desenharObservacoes(chaves);

    // O extremo só faz sentido com dias suficientes para haver extremo.
    if (rel.melhor && rel.pior && rel.diasComRegistro >= 3 && rel.melhor.chave !== rel.pior.chave) {
      var nomeMeta = 'água';
      N.METAS_FIXAS.forEach(function (m) { if (m.id === rel.principal) nomeMeta = m.nome.toLowerCase(); });
      var extremos = el('p', 'detalhe');
      extremos.style.marginTop = '12px';
      extremos.textContent = 'Melhor: ' + N.rotuloDia(rel.melhor.chave) + '. ' +
                             'Pior: ' + N.rotuloDia(rel.pior.chave) + '. (pela ' + nomeMeta + ')';
      caixa.parentNode.appendChild(extremos);
    }
  }

  function desenharComparacao(rel, anterior) {
    var caixa = $('rel-comparacao');
    limpar(caixa);

    var cmp = N.comparar(rel, anterior);
    if (!cmp.temBase) {
      caixa.appendChild(el('p', 'detalhe',
        'Sem período anterior registrado, não há com o que comparar — e inventar uma comparação seria pior que não ter nenhuma.'));
      return;
    }

    var titulo = el('p', 'detalhe destaque',
      relTipo === 'mes' ? 'Comparado ao mês anterior' : 'Comparada à semana anterior');
    titulo.style.marginBottom = '10px';
    caixa.appendChild(titulo);

    var linhas = [
      { chave: 'kcal', nome: 'Calorias/dia', unidade: ' kcal', dec: 0, teto: true },
      { chave: 'prot', nome: 'Proteína/dia', unidade: ' g', dec: 0, teto: false },
      { chave: 'agua', nome: 'Água/dia', unidade: '', dec: 0, ml: true, teto: false },
      { chave: 'batidos', nome: 'Dias na meta', unidade: '', dec: 0, teto: false },
      { chave: 'treinos', nome: 'Treinos', unidade: '', dec: 0, teto: false }
    ];

    linhas.forEach(function (l) {
      var d = cmp[l.chave];
      if (!d) return;

      var linha = el('div', 'rel-linha');
      linha.appendChild(el('span', 'rel-nome', l.nome));

      var valor = l.ml ? N.fmtMl(d.para) : N.fmt(d.para, l.dec) + l.unidade;
      linha.appendChild(el('span', 'rel-valor', valor));

      var subiu = d.variacao > 0;
      var quase = Math.abs(d.pct) < 0.03;
      var seta = quase ? '=' : (subiu ? '▲' : '▼');
      var texto = quase ? 'igual'
                : seta + ' ' + Math.abs(Math.round(d.pct * 100)) + '%';

      var marca = el('span', 'rel-delta ' + (quase ? 'igual' : (subiu ? 'subiu' : 'caiu')), texto);
      // Para calorias, subir não é vitória: a cor segue o tipo de alvo,
      // não a direção da seta.
      if (!quase && l.teto) marca.classList.add(subiu ? 'atencao' : 'bom');
      else if (!quase) marca.classList.add(subiu ? 'bom' : 'atencao');
      linha.appendChild(marca);

      caixa.appendChild(linha);
    });
  }

  function desenharObservacoes(chaves) {
    var cartao = $('cartao-observacoes');
    var lista = $('lista-observacoes');
    limpar(lista);

    var obs = N.observacoes(estado, chaves);
    if (!obs.length) { cartao.hidden = true; return; }
    cartao.hidden = false;

    obs.forEach(function (o) {
      var linha = el('div', 'linha-simples');
      linha.appendChild(el('span', null, '•'));
      linha.appendChild(el('div', 'item-info', o));
      lista.appendChild(linha);
    });
  }

  function andarRelatorio(passo) {
    if (relTipo === 'mes') {
      var p = relChave.split('-');
      var d = new Date(+p[0], +p[1] - 1 + passo, 1);
      relChave = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-01';
    } else {
      relChave = N.somarDias(relChave, passo * 7);
    }
    desenharConquistas();
  }

  function desenharConquistas() {
    desenharRelatorio();
    var seq = N.sequencia(estado, N.chaveDia());
    $('sequencia-numero').textContent = seq;
    $('sequencia-texto').textContent = seq === 1 ? 'dia seguido' : 'dias seguidos';

    var nomePrincipal = 'água';
    var principal = estado.metas.principal || 'agua';
    for (var i = 0; i < N.METAS_FIXAS.length; i++) {
      if (N.METAS_FIXAS[i].id === principal) nomePrincipal = N.METAS_FIXAS[i].nome.toLowerCase();
    }
    var pers = (estado.metas.personalizadas || []).filter(function (m) { return m.id === principal; })[0];
    if (pers) nomePrincipal = pers.nome.toLowerCase();

    $('sequencia-nota').textContent = seq > 0
      ? 'Contando os dias seguidos em que você bateu a meta de ' + nomePrincipal + '.'
      : 'Bata a meta de ' + nomePrincipal + ' hoje para começar uma sequência.';

    $('placar-melhor').textContent = N.melhorSequencia(estado);

    var chaves = Object.keys(estado.registros || {});
    var perfeitos = 0, comRegistro = 0;
    for (var j = 0; j < chaves.length; j++) {
      var t = N.totaisDoDia(estado.registros[chaves[j]]);
      if (t.itens > 0 || t.agua > 0) comRegistro++;
      if (N.diaPerfeito(N.painelDeMetas(estado, t, 'dia'))) perfeitos++;
    }
    $('placar-perfeitos').textContent = perfeitos;
    $('placar-dias').textContent = comRegistro;

    var ganhas = {};
    var lista = estado.conquistas || [];
    for (var k = 0; k < lista.length; k++) ganhas[lista[k]] = true;

    $('conquistas-contador').textContent = lista.length + '/' + N.CONQUISTAS.length;

    var grade = $('grade-conquistas');
    limpar(grade);
    for (var c = 0; c < N.CONQUISTAS.length; c++) {
      var def = N.CONQUISTAS[c];
      var cartao = el('div', 'conquista' + (ganhas[def.id] ? ' ganha' : ''));
      cartao.appendChild(el('div', 'conquista-emoji', def.emoji));
      cartao.appendChild(el('div', 'conquista-nome', ganhas[def.id] ? def.nome : '???'));
      cartao.appendChild(el('div', 'conquista-desc', def.desc));
      cartao.title = def.nome + ' — ' + def.desc;
      grade.appendChild(cartao);
    }
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Folha deslizante
  // ══════════════════════════════════════════════════════════════════════

  var focoAnterior = null;

  function abrirFolha(titulo, construir) {
    focoAnterior = document.activeElement;
    $('folha-titulo').textContent = titulo;
    var corpo = $('folha-corpo');
    limpar(corpo);
    construir(corpo);
    $('folha-fundo').hidden = false;
    $('folha').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function fecharFolha() {
    $('folha').hidden = true;
    $('folha-fundo').hidden = true;
    limpar($('folha-corpo'));
    document.body.style.overflow = '';
    if (focoAnterior && focoAnterior.focus) focoAnterior.focus();
    focoAnterior = null;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Tema
  // ══════════════════════════════════════════════════════════════════════

  function aplicarTema() {
    var claro = estado.tema === 'claro';
    document.documentElement.setAttribute('data-tema', claro ? 'claro' : 'escuro');
    $('btn-tema-icone').textContent = claro ? '🌙' : '☀️';
    $('btn-tema').setAttribute('aria-label', claro ? 'Mudar para o tema escuro' : 'Mudar para o tema claro');

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', claro ? '#eef4fb' : '#070d18');

    // No APK, a barra de status e a de navegacao sao do Android, nao da
    // pagina: sem avisar a ponte fica uma emenda de dois escuros diferentes.
    var p = ponte();
    if (p) { try { p.tema(claro ? 'claro' : 'escuro'); } catch (e) { /* segue */ } }

    if (window.Fundo) window.Fundo.atualizarCor();
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Lembrete de água — notificação + som
  // ══════════════════════════════════════════════════════════════════════

  var audio = null;

  function tocarSino(festivo) {
    if (!estado.lembrete.som) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audio) audio = new Ctx();
      if (audio.state === 'suspended') audio.resume();

      var notas = festivo ? [523.25, 659.25, 783.99] : [880, 1174.66];
      for (var i = 0; i < notas.length; i++) {
        (function (freq, atraso) {
          var osc = audio.createOscillator();
          var vol = audio.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          osc.connect(vol);
          vol.connect(audio.destination);

          var t0 = audio.currentTime + atraso;
          vol.gain.setValueAtTime(0.0001, t0);
          vol.gain.exponentialRampToValueAtTime(0.18, t0 + 0.012);
          vol.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
          osc.start(t0);
          osc.stop(t0 + 0.36);
        })(notas[i], i * 0.11);
      }
    } catch (e) { /* som é acessório: nunca derruba o app */ }
  }

  function ultimoGoleMs() {
    var r = estado.registros[N.chaveDia()];
    if (!r || !r.agua || !r.agua.length) return 0;
    var maior = 0;
    for (var i = 0; i < r.agua.length; i++) maior = Math.max(maior, N.numero(r.agua[i].ts, 0));
    return maior;
  }

  /**
   * Entrega o agendamento ao Android quando há ponte.
   *
   * O texto é calculado AGORA para a hora de destino — `mensagemDeAgua`
   * recebe a data futura, então a conta de "atrasado para esta altura do
   * dia" sai certa para o momento em que o aviso vai tocar. O lado nativo
   * não sabe calcular nada: ele guarda a frase pronta.
   *
   * Como o app reagenda a cada gole e a cada abertura, a frase raramente
   * envelhece. E `mensagemDeAgua` devolvendo null (meta batida) vira
   * cancelamento, não aviso vazio.
   */
  function agendarNativo(chave, alvo, canal, texto) {
    var p = ponte();
    if (!p) return false;
    try {
      if (!alvo || !texto) { p.cancelar(chave); return true; }
      p.agendar(chave, alvo, 'Prato', texto, canal);
      return true;
    } catch (e) {
      console.warn('Não consegui agendar pelo Android.', e);
      return false;
    }
  }

  // Quantos copos do plano ficam agendados de uma vez no Android. O resto
  // entra quando o app abrir de novo — não adianta encher a fila de alarmes
  // de um dia inteiro, porque cada resposta do usuário refaz o plano.
  var GOLES_AGENDADOS = 4;

  /**
   * Agenda o plano de goles no Android: um alarme por copo, cada um com o
   * volume dentro, para o aviso nascer com os botões "Bebi" / "Agora não".
   *
   * A chave `gole-N` é reaproveitada: reagendar substitui, não empilha.
   */
  function agendarPlanoNativo() {
    var p = ponte();
    if (!p) return;

    var plano = estado.lembrete.ativo ? N.planoDeGoles(estado, new Date()) : [];

    for (var i = 0; i < GOLES_AGENDADOS; i++) {
      var chave = 'gole-' + i;
      var g = plano[i];
      if (!g) { try { p.cancelar(chave); } catch (e) { /* segue */ } continue; }

      var nome = N.primeiroNome(estado.perfil.nome);
      var texto = (nome ? nome + ', ' : '') + 'hora de beber ' + N.fmtMl(g.ml) + ' 💧';
      if (plano.length > 1) {
        texto += '  (copo ' + (i + 1) + ' de ' + plano.length + ' até ' + plano[plano.length - 1].hora + ')';
      }
      try { p.agendarGole(chave, g.ms, 'Prato', texto, 'agua', Math.round(g.ml)); }
      catch (e) { console.warn('Não consegui agendar o copo ' + i, e); }
    }
  }

  function reagendarLembrete() {
    clearTimeout(relogioLembrete);

    // Dentro do APK o lembrete de água é o PLANO DE GOLES, não um alarme
    // repetido de hora em hora: cada aviso já sabe quanto beber e traz os
    // botões de resposta.
    if (NO_APK) {
      agendarPlanoNativo();
      atualizarEstadoLembrete();
      return;
    }

    if (!estado.lembrete.ativo) { atualizarEstadoLembrete(); return; }

    var alvo = N.proximoLembrete(estado.lembrete, new Date(), ultimoGoleMs());
    if (!alvo) { atualizarEstadoLembrete(); return; }

    var espera = alvo - Date.now();
    // setTimeout tem teto de ~24,8 dias; e um prazo longo demais o sistema
    // suspende de qualquer jeito. Acordamos em no máximo 30 min para
    // reconferir — é o que mantém o lembrete honesto após o navegador
    // estrangular os temporizadores em segundo plano.
    var passo = Math.min(Math.max(espera, 1000), 30 * 60000);
    relogioLembrete = setTimeout(function () {
      if (Date.now() >= alvo - 1500) dispararLembrete();
      else reagendarLembrete();
    }, passo);

    atualizarEstadoLembrete(alvo);
  }

  /**
   * O registro do service worker, ou null.
   *
   * `navigator.serviceWorker.ready` NUNCA resolve quando não há worker
   * registrado — abrir o app por `file://` é exatamente esse caso. Sem a
   * corrida contra o relógio, o lembrete ficaria pendurado em silêncio.
   */
  function registroDoWorker(prazo) {
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    return Promise.race([
      navigator.serviceWorker.ready,
      new Promise(function (ok) { setTimeout(function () { ok(null); }, prazo || 1200); })
    ]).catch(function () { return null; });
  }

  /**
   * Mostra o aviso pelo melhor caminho disponível, nesta ordem:
   *   1. service worker  — o ÚNICO que funciona no Chrome do Android,
   *      onde `new Notification()` lança "Illegal constructor";
   *   2. construtor direto — desktop e navegadores antigos;
   *   3. aviso dentro do app — sempre funciona, nunca falha calado.
   */
  /**
   * A ponte nativa, quando o app está rodando dentro do APK.
   *
   * O WebView do Android NÃO implementa a Notification API: lá dentro,
   * `window.Notification` é undefined. Sem esta ponte, empacotar o app
   * perderia os lembretes em vez de melhorá-los. Com ela a troca fica a
   * favor — o AlarmManager dispara com o app fechado há dias, coisa que o
   * navegador nunca garantiu.
   */
  function ponte() {
    try {
      return (window.AndroidPrato && window.AndroidPrato.disponivel()) ? window.AndroidPrato : null;
    } catch (e) { return null; }
  }

  var NO_APK = !!ponte();

  function mostrarNotificacao(texto, marca) {
    var p = ponte();
    if (p) {
      try {
        if (!p.podeNotificar()) { avisar(texto); return Promise.resolve(false); }
        p.notificarAgora('Prato', texto, marca && marca.indexOf('treino') !== -1 ? 'treino' : 'agua');
        return Promise.resolve(true);
      } catch (e) {
        console.warn('Ponte nativa falhou; caindo no aviso interno.', e);
        avisar(texto);
        return Promise.resolve(false);
      }
    }

    if (!window.Notification || Notification.permission !== 'granted') {
      avisar(texto);
      return Promise.resolve(false);
    }

    var opcoes = {
      body: texto,
      icon: 'icones/icone-192.png',
      badge: 'icones/icone-192.png',
      tag: marca || 'prato-agua',
      renotify: true,
      vibrate: [90, 60, 90],
      data: { url: './' }
    };

    return registroDoWorker().then(function (reg) {
      if (reg && reg.showNotification) {
        return reg.showNotification('Prato', opcoes).then(function () { return true; });
      }
      var n = new Notification('Prato', opcoes);
      n.onclick = function () { window.focus(); n.close(); };
      return true;
    }).catch(function (e) {
      console.warn('Notificação não passou; caindo no aviso interno.', e);
      avisar(texto);
      return false;
    });
  }

  function dispararLembrete() {
    // A frase vem do núcleo: sabe o nome, quanto falta, se está atrasado, e
    // devolve null quando a meta já foi batida — app que avisa depois de
    // pronto vira barulho, e barulho a pessoa desliga.
    var texto = N.mensagemDeAgua(estado, new Date());
    if (!texto) { reagendarLembrete(); return; }

    mostrarNotificacao(texto, 'prato-agua');
    tocarSino(false);
    reagendarLembrete();
  }

  // ─── Lembrete de treinar ──────────────────────────────────────────────

  var relogioTreino = 0;

  /**
   * Quando avisar do treino: no horário do plano, menos a antecedência,
   * e só em dia de treino ainda não concluído. Se a hora de hoje já passou,
   * procura o próximo dia de treino.
   */
  function proximoLembreteTreino() {
    var cfg = (estado.treino || {}).lembrete || {};
    var plano = planoAtual();
    if (!cfg.ativo || !plano || !(plano.sessoes || []).length) return null;

    var antes = Math.max(0, N.numero(cfg.antecedenciaMin, 0));
    var agora = Date.now();
    var chave = N.chaveDia();

    for (var i = 0; i < 14; i++) {
      if (N.sessaoDoDia(plano, chave) && !N.treinouEm(estado, chave)) {
        var d = N.deChave(chave);
        var min = N.minutosDe(plano.horario || '18:00') - antes;
        d.setHours(Math.floor(min / 60), min % 60, 0, 0);
        if (d.getTime() > agora) return d.getTime();
      }
      chave = N.somarDias(chave, 1);
    }
    return null;
  }

  function reagendarLembreteTreino() {
    clearTimeout(relogioTreino);
    var alvo = proximoLembreteTreino();
    atualizarEstadoLembreteTreino(alvo);

    if (NO_APK) {
      agendarNativo('treino', alvo, 'treino', alvo ? N.mensagemDeTreino(estado, new Date(alvo)) : '');
      return;
    }

    if (!alvo) return;

    // Mesmo teto de 30 min do lembrete de água: temporizador longo em
    // segundo plano é estrangulado pelo navegador e nunca dispara.
    var passo = Math.min(Math.max(alvo - Date.now(), 1000), 30 * 60000);
    relogioTreino = setTimeout(function () {
      if (Date.now() >= alvo - 1500) dispararLembreteTreino();
      else reagendarLembreteTreino();
    }, passo);
  }

  function dispararLembreteTreino() {
    var texto = N.mensagemDeTreino(estado, new Date());
    if (!texto) { reagendarLembreteTreino(); return; }

    mostrarNotificacao(texto, 'prato-treino');
    tocarSino(false);
    reagendarLembreteTreino();
  }

  function atualizarEstadoLembreteTreino(alvo) {
    var campo = $('treino-lembrete-estado');
    if (!campo) return;

    var cfg = (estado.treino || {}).lembrete || {};
    if (!cfg.ativo) { campo.textContent = 'Desligado.'; return; }
    if (!planoAtual()) { campo.textContent = 'Monte o treino primeiro — sem plano não há o que lembrar.'; return; }

    var quando = alvo || proximoLembreteTreino();
    if (!quando) { campo.textContent = 'Nenhum treino pendente à frente.'; return; }

    var d = new Date(quando);
    var hora = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    var dia = N.chaveDia(d) === N.chaveDia() ? 'hoje' : N.rotuloDia(N.chaveDia(d));
    campo.textContent = 'Próximo aviso ' + dia + ' às ' + hora + '.';
  }

  function atualizarEstadoLembrete(alvo) {
    var campo = $('lembrete-estado');
    if (!campo) return;

    if (!estado.lembrete.ativo) { campo.textContent = 'Desligado.'; return; }

    var p = ponte();
    var permissao = p ? (p.podeNotificar() ? 'granted' : 'denied')
                      : ((window.Notification && Notification.permission) || 'default');
    var proximo = alvo || N.proximoLembrete(estado.lembrete, new Date(), ultimoGoleMs());
    var quando = proximo ? new Date(proximo) : null;
    var hora = quando ? ('0' + quando.getHours()).slice(-2) + ':' + ('0' + quando.getMinutes()).slice(-2) : '—';

    if (permissao === 'granted') {
      campo.textContent = 'Ligado. Próximo aviso às ' + hora + '.' +
        (p ? ' O alarme é do Android: toca com o app fechado.' : '');
    } else if (permissao === 'denied') {
      campo.textContent = p
        ? 'As notificações deste app estão bloqueadas nos ajustes do Android. Toque em "testar agora" para abrir a tela.'
        : 'As notificações estão bloqueadas nas configurações do navegador — o aviso vai aparecer só dentro do app, às ' + hora + '.';
    }
    else campo.textContent = 'Falta autorizar a notificação. Toque em "testar agora" para o navegador perguntar.';
  }

  function pedirPermissao() {
    // No APK a permissao ja foi pedida pelo Android na abertura; aqui so
    // se confere. `Notification` nem existe dentro do WebView.
    var p = ponte();
    if (p) {
      try { return Promise.resolve(p.podeNotificar() ? 'granted' : 'denied'); }
      catch (e) { return Promise.resolve('denied'); }
    }
    if (!window.Notification) return Promise.resolve('unsupported');
    if (Notification.permission !== 'default') return Promise.resolve(Notification.permission);
    try {
      var r = Notification.requestPermission();
      return (r && r.then) ? r : new Promise(function (ok) { Notification.requestPermission(ok); });
    } catch (e) { return Promise.resolve('default'); }
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Dados: exportar, importar, apagar
  // ══════════════════════════════════════════════════════════════════════

  function exportar() {
    try {
      var json = JSON.stringify(estado, null, 2);
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'prato-' + N.chaveDia() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      avisar('Arquivo gerado.', 'bom');
    } catch (e) {
      avisar('Não consegui gerar o arquivo.', 'ruim');
      console.error(e);
    }
  }

  function importar(arquivo) {
    var leitor = new FileReader();
    leitor.onload = function () {
      try {
        var cru = JSON.parse(String(leitor.result));
        var novo = N.migrar(cru);
        var dias = Object.keys(novo.registros || {}).length;
        if (!confirm('Importar ' + dias + ' dia(s) de registro? Isto substitui tudo que está no aparelho.')) return;

        estado = novo;
        salvar();
        aplicarTema();
        recarregarOpcoesPrincipal();
        mesTreino = N.chaveDia().slice(0, 7);
        desenharTreino();
        desenharTudo();
        desenharMetas();
        reagendarLembrete();
        reagendarLembreteTreino();
        avisar('Dados importados.', 'bom');
      } catch (e) {
        avisar('Arquivo inválido — não é um backup do Prato.', 'ruim');
        console.error(e);
      }
    };
    leitor.onerror = function () { avisar('Não consegui ler o arquivo.', 'ruim'); };
    leitor.readAsText(arquivo);
  }

  function apagarTudo() {
    if (!confirm('Apagar TODO o histórico, metas e alimentos cadastrados? Não dá para desfazer.')) return;
    if (!confirm('Confirma mesmo? Exporte antes se quiser guardar.')) return;
    try { localStorage.removeItem(CHAVE_DISCO); } catch (e) { /* segue */ }
    estado = N.estadoInicial();
    dataAtual = N.chaveDia();
    escopo = 'dia';
    salvar();
    aplicarTema();
    recarregarOpcoesPrincipal();
    mesTreino = N.chaveDia().slice(0, 7);
    desenharTreino();
    desenharTudo();
    desenharMetas();
    reagendarLembrete();
    reagendarLembreteTreino();
    avisar('Tudo apagado.');
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Desenho geral
  // ══════════════════════════════════════════════════════════════════════

  function desenharTudo() {
    desenharHoje();
    if ($('tela-treino').classList.contains('ativa')) desenharTreino();
    if ($('tela-conquistas').classList.contains('ativa')) desenharConquistas();
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Ligações de evento
  // ══════════════════════════════════════════════════════════════════════

  function ligarEventos() {
    // Abas
    var abas = document.querySelectorAll('.aba');
    for (var i = 0; i < abas.length; i++) {
      (function (b) {
        b.addEventListener('click', function () { irPara(b.getAttribute('data-tela')); });
      })(abas[i]);
    }

    // Tema
    $('btn-tema').addEventListener('click', function () {
      estado.tema = estado.tema === 'claro' ? 'escuro' : 'claro';
      salvar();
      aplicarTema();
    });

    // Data
    $('dia-anterior').addEventListener('click', function () {
      dataAtual = N.somarDias(dataAtual, escopo === 'semana' ? -7 : -1);
      ultimoDesfazer = null;
      desenharHoje();
    });
    $('dia-seguinte').addEventListener('click', function () {
      var proximo = N.somarDias(dataAtual, escopo === 'semana' ? 7 : 1);
      if (escopo !== 'semana' && proximo > N.chaveDia()) return;
      dataAtual = proximo;
      if (dataAtual > N.chaveDia()) dataAtual = N.chaveDia();
      ultimoDesfazer = null;
      desenharHoje();
    });
    $('rotulo-data').addEventListener('click', function () {
      dataAtual = N.chaveDia();
      ultimoDesfazer = null;
      desenharHoje();
    });

    // Escopo dia/semana
    $('escopo-dia').addEventListener('click', function () { trocarEscopo('dia'); });
    $('escopo-semana').addEventListener('click', function () { trocarEscopo('semana'); });

    // Água
    $('agua-garrafa').addEventListener('click', function () { beber(estado.garrafa); });
    $('agua-copo').addEventListener('click', function () { beber(200); });
    $('agua-desfazer').addEventListener('click', desfazerAgua);
    $('agua-outro').addEventListener('click', abrirAguaLivre);

    // Os mesmos dois botões da notificação, dentro do app.
    $('gole-bebi').addEventListener('click', function () {
      var g = N.proximoGole(estado, new Date());
      if (g) beber(g.ml);
    });
    $('gole-pulei').addEventListener('click', function () {
      var g = N.proximoGole(estado, new Date());
      if (!g) return;
      // Nada é gravado: o plano se refaz a partir do que falta, então este
      // volume reaparece redistribuído nos copos seguintes.
      avisar('Sem problema — ' + N.fmtMl(g.ml) + ' entram nos próximos copos.');
      desenharHoje();
    });

    $('ir-registrar').addEventListener('click', function () { irPara('registrar'); });
    $('copiar-ontem').addEventListener('click', copiarDiaAnterior);
    $('salvar-combo').addEventListener('click', abrirSalvarCombo);
    $('peso-anotar').addEventListener('click', abrirAnotarPeso);

    // Busca
    $('busca').addEventListener('input', function () {
      clearTimeout(temporizadorBusca);
      temporizadorBusca = setTimeout(desenharResultados, 130);
    });
    $('busca').addEventListener('search', desenharResultados);
    $('limpar-busca').addEventListener('click', function () {
      $('busca').value = '';
      desenharResultados();
      $('busca').focus();
    });
    ['todos', 'recentes', 'meus'].forEach(function (f) {
      $('filtro-' + f).addEventListener('click', function () {
        filtroAtual = f;
        marcarFiltro();
        desenharResultados();
      });
    });
    $('novo-alimento').addEventListener('click', abrirNovoAlimento);
    $('nova-receita').addEventListener('click', abrirNovaReceita);
    $('combos-editar').addEventListener('click', function () {
      combosEmEdicao = !combosEmEdicao;
      desenharCombos();
    });
    $('ler-codigo').addEventListener('click', abrirLeitor);
    $('ajuste-backup').addEventListener('change', function () {
      estado.backup = estado.backup || {};
      estado.backup.ativo = $('ajuste-backup').checked;
      salvar();
    });
    desenharCombos();

    // Metas — números
    ['kcal', 'prot', 'carb', 'gord', 'agua'].forEach(function (id) {
      var campo = $('meta-' + id);
      campo.addEventListener('change', function () {
        var v = Math.max(0, N.numero(campo.value, 0));
        campo.value = v;
        comMudanca(function () { estado.metas[id] = v; }, SEM_FESTA);
        atualizarContaGarrafa();
      });
    });

    $('meta-principal').addEventListener('change', function () {
      comMudanca(function () { estado.metas.principal = $('meta-principal').value; }, SEM_FESTA);
      desenharConquistas();
    });

    $('periodo-dia').addEventListener('click', function () { trocarPeriodoMeta('dia'); });
    $('periodo-semana').addEventListener('click', function () { trocarPeriodoMeta('semana'); });

    // Garrafa
    $('garrafa-ml').addEventListener('change', function () {
      var v = Math.max(50, Math.min(5000, N.numero($('garrafa-ml').value, 500)));
      $('garrafa-ml').value = v;
      estado.garrafa = v;
      salvar();
      desenharPresetsGarrafa();
      atualizarContaGarrafa();
      desenharHoje();
    });

    // Lembrete
    $('lembrete-ativo').addEventListener('change', function () {
      var ligando = $('lembrete-ativo').checked;
      $('lembrete-config').style.display = ligando ? '' : 'none';
      estado.lembrete.ativo = ligando;
      salvar();

      if (ligando) {
        pedirPermissao().then(function (r) {
          if (r === 'denied') avisar('O navegador bloqueou as notificações — o aviso vai só aparecer no app.', 'ruim');
          reagendarLembrete();
        });
      } else {
        reagendarLembrete();
      }
    });
    ['intervalo', 'inicio', 'fim'].forEach(function (campo) {
      $('lembrete-' + campo).addEventListener('change', function () {
        var v = $('lembrete-' + campo).value;
        if (campo === 'intervalo') {
          v = Math.max(5, Math.min(600, N.numero(v, 60)));
          $('lembrete-intervalo').value = v;
          estado.lembrete.intervaloMin = v;
        } else {
          estado.lembrete[campo] = v || (campo === 'inicio' ? '08:00' : '22:00');
        }
        salvar();
        reagendarLembrete();
      });
    });
    $('lembrete-som').addEventListener('change', function () {
      estado.lembrete.som = $('lembrete-som').checked;
      salvar();
      if (estado.lembrete.som) tocarSino(false);
    });
    $('lembrete-testar').addEventListener('click', function () {
      var p = ponte();
      if (p && !p.podeNotificar()) {
        avisar('As notificações estão bloqueadas — abrindo os ajustes do Android.', 'ruim');
        try { p.abrirAjustes(); } catch (e) { /* fabricante sem essa tela */ }
        return;
      }
      pedirPermissao().then(function () {
        dispararLembreteDeTeste();
        atualizarEstadoLembrete();
      });
    });

    // ─── Nome (é ele que personaliza as notificações) ─────────────────
    $('perfil-nome').addEventListener('input', function () {
      estado.perfil.nome = $('perfil-nome').value;
      salvar();
      atualizarPreviaNome();
    });

    // ─── Treino ───────────────────────────────────────────────────────
    $('montar-treino').addEventListener('click', abrirMontarTreino);
    $('trocar-divisao').addEventListener('click', abrirMontarTreino);
    $('trocar-sessao').addEventListener('click', abrirTrocarSessao);
    $('marcar-treino').addEventListener('click', function () { marcarTreino(); });
    $('desmarcar-treino').addEventListener('click', function () { desmarcarTreino(); });

    $('treino-hoje-abrir').addEventListener('click', function () { irPara('treino'); });
    $('treino-hoje-feito').addEventListener('click', function () {
      marcarTreino(dataAtual);
      desenharHoje();
    });

    // Relatório
    $('rel-anterior').addEventListener('click', function () { andarRelatorio(-1); });
    $('rel-seguinte').addEventListener('click', function () { andarRelatorio(1); });
    $('rel-rotulo').addEventListener('click', function () { relChave = N.chaveDia(); desenharConquistas(); });
    $('rel-semana').addEventListener('click', function () { trocarTipoRelatorio('semana'); });
    $('rel-mes').addEventListener('click', function () { trocarTipoRelatorio('mes'); });

    $('mes-anterior').addEventListener('click', function () { andarMes(-1); });
    $('mes-seguinte').addEventListener('click', function () { andarMes(1); });

    $('treino-objetivo').addEventListener('change', function () {
      var plano = planoAtual();
      if (!plano) return;
      var novo = $('treino-objetivo').value;
      if (!confirm('Trocar para "' + (T.OBJETIVOS[novo] || {}).nome + '"?\n\n' +
                   'As séries e repetições da ficha vão ser reescritas. Suas cargas ficam.')) {
        $('treino-objetivo').value = plano.objetivo;
        return;
      }
      comMudanca(function () {
        // Do modelo original, senão reaplicar objetivo em cima de objetivo
        // acumula: "4-6" vira "15-20" e nunca mais volta ao que o modelo dizia.
        var divisao = T.divisaoPorId(plano.divisao);
        if (divisao && (divisao.sessoes || []).length) {
          var limpo = N.criarPlano(divisao, {
            diasDaSemana: plano.diasDaSemana, horario: plano.horario, inicio: plano.inicio
          });
          plano.sessoes = limpo.sessoes;
        }
        N.aplicarObjetivo(plano, novo, T.OBJETIVOS);
      }, SEM_FESTA);
      desenharTreino();
      avisar('Ficha ajustada para ' + (T.OBJETIVOS[novo] || {}).nome.toLowerCase() + '.', 'bom');
    });

    $('treino-horario').addEventListener('change', function () {
      var plano = planoAtual();
      if (!plano) return;
      plano.horario = $('treino-horario').value || '18:00';
      salvar();
      reagendarLembreteTreino();
    });

    $('apagar-plano').addEventListener('click', function () {
      if (!confirm('Apagar o plano de treino?\n\nO histórico de treinos feitos e as cargas ficam guardados.')) return;
      comMudanca(function () { estado.treino.plano = null; }, SEM_FESTA);
      desenharTreino();
      desenharHoje();
      reagendarLembreteTreino();
      avisar('Plano apagado.');
    });

    $('treino-lembrete-ativo').addEventListener('change', function () {
      var ligando = $('treino-lembrete-ativo').checked;
      $('treino-lembrete-config').style.display = ligando ? '' : 'none';
      estado.treino.lembrete.ativo = ligando;
      salvar();
      if (ligando) pedirPermissao().then(reagendarLembreteTreino);
      else reagendarLembreteTreino();
    });
    $('treino-antecedencia').addEventListener('change', function () {
      var v = Math.max(0, Math.min(720, N.numero($('treino-antecedencia').value, 0)));
      $('treino-antecedencia').value = v;
      estado.treino.lembrete.antecedenciaMin = v;
      salvar();
      reagendarLembreteTreino();
    });
    $('treino-lembrete-testar').addEventListener('click', function () {
      pedirPermissao().then(function () {
        var texto = N.mensagemDeTreino(estado, new Date());
        if (!texto) {
          var plano = planoAtual();
          texto = !plano ? 'Monte o treino primeiro para ver o lembrete.'
                : N.treinouEm(estado, N.chaveDia()) ? 'Hoje o treino já está marcado como feito — por isso não avisaria.'
                : 'Hoje é dia de descanso — por isso não avisaria.';
          avisar(texto);
        } else {
          mostrarNotificacao(texto, 'prato-treino-teste');
          tocarSino(false);
        }
      });
    });

    // Calculadora
    ['peso', 'altura', 'idade', 'sexo', 'atividade', 'objetivo', 'preset'].forEach(function (c) {
      var campo = $('perfil-' + c);
      campo.addEventListener('change', lerPerfil);
      if (campo.tagName === 'INPUT') campo.addEventListener('input', lerPerfil);
    });
    $('aplicar-sugestao').addEventListener('click', aplicarSugestao);

    // Metas personalizadas
    $('nova-meta-pers').addEventListener('click', abrirNovaMetaPersonalizada);

    // Ajustes
    $('ajuste-fundo').addEventListener('change', function () {
      estado.fundo = $('ajuste-fundo').checked;
      salvar();
      if (window.Fundo) window.Fundo.ligar(estado.fundo);
    });
    $('exportar').addEventListener('click', exportar);
    $('importar').addEventListener('click', function () { $('arquivo-importar').click(); });
    $('arquivo-importar').addEventListener('change', function (ev) {
      if (ev.target.files && ev.target.files[0]) importar(ev.target.files[0]);
      ev.target.value = '';
    });
    $('apagar-tudo').addEventListener('click', apagarTudo);

    // Folha
    $('folha-fechar').addEventListener('click', fecharFolha);
    $('folha-fundo').addEventListener('click', fecharFolha);

    // Festa
    $('festa-ok').addEventListener('click', fecharFesta);

    ligarAjudas();
    ligarRecolhiveis();

    // Primeira abertura
    $('apr-seguir').addEventListener('click', seguirPasso);
    $('apr-voltar').addEventListener('click', voltarPasso);
    $('apr-pular').addEventListener('click', function () {
      if (!confirm('Pular a apresentação? O app abre com valores comuns, e você ajusta na aba Metas quando quiser.')) return;
      fecharApresentacao();
    });
    $('ver-apresentacao').addEventListener('click', abrirApresentacao);

    // Teclado
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      if (!$('festa').hidden) fecharFesta();
      else if (!$('folha').hidden) fecharFolha();
    });

    // Voltar ao app: o dia pode ter virado e os temporizadores podem ter
    // sido estrangulados enquanto a tela estava apagada.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      var hoje = N.chaveDia();
      if (dataAtual !== hoje && dataAtual === diaDeReferencia) {
        dataAtual = hoje;
      }
      diaDeReferencia = hoje;
      drenarRespostas();
      desenharTudo();
      reagendarLembrete();
    });
  }

  var diaDeReferencia = N.chaveDia();

  function trocarTipoRelatorio(novo) {
    relTipo = novo;
    relChave = N.chaveDia();
    $('rel-semana').classList.toggle('ativo', novo === 'semana');
    $('rel-semana').setAttribute('aria-pressed', novo === 'semana' ? 'true' : 'false');
    $('rel-mes').classList.toggle('ativo', novo === 'mes');
    $('rel-mes').setAttribute('aria-pressed', novo === 'mes' ? 'true' : 'false');
    desenharConquistas();
  }

  function andarMes(passo) {
    var partes = mesTreino.split('-');
    var d = new Date(+partes[0], +partes[1] - 1 + passo, 1);
    mesTreino = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
    desenharTreino();
  }

  /**
   * Mostra ao vivo como a notificação vai chegar. É o que transforma
   * "digite seu nome" em algo que a pessoa entende para que serve.
   */
  function atualizarPreviaNome() {
    var nome = N.primeiroNome(estado.perfil.nome);
    var exemplo = N.mensagemDeAgua(estado, new Date()) ||
                  'Meta de água já batida hoje — nesta hora o app não avisaria nada.';
    $('previa-nome').textContent = nome
      ? 'Suas notificações vão soar assim: “' + exemplo + '”'
      : 'Sem nome, o aviso fica: “' + exemplo + '”. Preencha para ele te chamar pelo nome.';
  }

  function trocarEscopo(novo) {
    escopo = novo;
    $('escopo-dia').classList.toggle('ativo', novo === 'dia');
    $('escopo-dia').setAttribute('aria-pressed', novo === 'dia' ? 'true' : 'false');
    $('escopo-semana').classList.toggle('ativo', novo === 'semana');
    $('escopo-semana').setAttribute('aria-pressed', novo === 'semana' ? 'true' : 'false');
    desenharHoje();
  }

  function trocarPeriodoMeta(novo) {
    if (estado.metas.periodo === novo) return;
    var antigo = estado.metas.periodo;
    var fator = (novo === 'semana' && antigo === 'dia') ? 7 : (1 / 7);

    if (!confirm(novo === 'semana'
      ? 'Passar as metas para a semana? Os números vão ser multiplicados por 7.'
      : 'Voltar as metas para o dia? Os números vão ser divididos por 7.')) return;

    comMudanca(function () {
      estado.metas.periodo = novo;
      ['kcal', 'prot', 'carb', 'gord', 'agua'].forEach(function (id) {
        estado.metas[id] = Math.round(N.numero(estado.metas[id], 0) * fator);
      });
      (estado.metas.personalizadas || []).forEach(function (m) {
        m.alvo = Math.round(N.numero(m.alvo, 0) * fator * 10) / 10;
      });
    }, SEM_FESTA);
    desenharMetas();
  }

  function aplicarSugestao() {
    var p = estado.perfil;
    var kcal = N.gastoEstimado(p);
    if (!kcal) return;
    var macros = N.macrosDe(kcal, p.preset || 'equilibrado');
    var agua = N.aguaSugerida(p);
    var fator = estado.metas.periodo === 'semana' ? 7 : 1;

    comMudanca(function () {
      estado.metas.kcal = kcal * fator;
      estado.metas.prot = macros.prot * fator;
      estado.metas.carb = macros.carb * fator;
      estado.metas.gord = macros.gord * fator;
      estado.metas.agua = agua * fator;
    }, SEM_FESTA);
    desenharMetas();
    avisar('Metas atualizadas com a sugestão.', 'bom');
  }

  function abrirAguaLivre() {
    abrirFolha('Quanto você bebeu?', function (corpo) {
      var fichas = el('div', 'fichas');
      [100, 150, 200, 250, 300, 500, 750, 1000].forEach(function (ml) {
        var f = el('button', 'ficha', N.fmtMl(ml));
        f.type = 'button';
        f.addEventListener('click', function () { fecharFolha(); beber(ml); });
        fichas.appendChild(f);
      });
      corpo.appendChild(fichas);

      var l = el('label', 'campo campo-largo');
      l.appendChild(el('span', null, 'Ou digite'));
      var caixa = el('span', 'campo-entrada');
      var i = document.createElement('input');
      i.type = 'number'; i.inputMode = 'numeric'; i.min = '1'; i.step = '10'; i.placeholder = '350';
      caixa.appendChild(i);
      caixa.appendChild(el('em', null, 'ml'));
      l.appendChild(caixa);
      corpo.appendChild(l);

      function confirmar() {
        var ml = N.numero(i.value, 0);
        if (ml <= 0) { avisar('Informe um valor maior que zero.', 'ruim'); return; }
        fecharFolha();
        beber(ml);
      }
      i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); confirmar(); } });

      var ok = el('button', 'botao botao-primario botao-bloco', 'registrar');
      ok.type = 'button';
      ok.addEventListener('click', confirmar);
      corpo.appendChild(ok);

      setTimeout(function () { i.focus(); }, 90);
    });
  }

  function dispararLembreteDeTeste() {
    mostrarNotificacao('Assim vai chegar o lembrete de beber água 💧', 'prato-teste');
    tocarSino(false);
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Ajuda em contexto
  //
  //  A mecânica do app tem partes que ninguém adivinha só olhando: por que
  //  os copos mudam de tamanho, o que conta a sequência, por que passar da
  //  meta de água é verde e passar da de calorias é laranja. Explicar isso
  //  ONDE a coisa mora custa um "?" e evita a pessoa concluir que o app
  //  está errado.
  // ══════════════════════════════════════════════════════════════════════

  var AJUDAS = {
    agua: {
      titulo: 'Como a água funciona',
      partes: [
        ['Os copos', 'Sua meta é dividida em copos ao longo do dia, do maior para o menor: mais cedo, ' +
                     'menos perto de dormir. O último fica 1h30 antes do fim da sua janela, para você não acordar de noite.'],
        ['"Agora não"', 'Pular um copo NÃO perde o volume. O plano é recalculado a partir do que falta, ' +
                        'então o que você pulou reaparece dividido nos copos seguintes.'],
        ['Se o dia apertar', 'Quando sobra pouco tempo para muita água, os copos passam do tamanho confortável ' +
                             'e ficam marcados em vermelho. O app prefere te dizer a verdade a fingir que o plano está fácil.'],
        ['As garrafas', 'O desenho conta a sua garrafa, não copos genéricos. Se ela tem 500 ml e sua meta é 2 L, são 4 garrafas.']
      ]
    },
    metas: {
      titulo: 'Como as metas funcionam',
      partes: [
        ['Teto e piso', 'Calorias, carboidrato e gordura são TETO: passar acende o alerta. ' +
                        'Proteína e água são PISO: passar é o objetivo, e fica verde.'],
        ['Meta em zero', 'Deixar uma meta em 0 desliga ela. Some do painel e para de contar — ' +
                         'útil para quem só quer acompanhar água, por exemplo.'],
        ['Dia ou semana', 'Você escolhe em qual dos dois digita os números. O app converte sozinho para mostrar o outro.'],
        ['A sequência 🔥', 'Conta os dias seguidos em que você bateu UMA meta — a que estiver escolhida como principal. ' +
                           'Exigir todas as metas faria a sequência quebrar toda semana.']
      ]
    },
    treino: {
      titulo: 'Como o treino funciona',
      partes: [
        ['A rotação', 'O app não guarda uma lista de datas: guarda a regra. Você diz os dias da semana e a ordem das ' +
                      'sessões, e ele deriva qualquer dia — hoje, o mês que vem, o ano que vem.'],
        ['Trocar a divisão', 'Dá para trocar de ABC para ABCD quando quiser. O histórico de treinos e as cargas ficam.'],
        ['A carga', 'O campo de kg guarda o peso de cada exercício e mostra o da última vez ao lado. ' +
                    'É contra esse número que se decide se hoje sobe.'],
        ['O ⏱ do exercício', 'Toque no cronômetro para o descanso (o tempo vem do seu objetivo) e para ver a evolução da carga.']
      ]
    }
  };

  /**
   * As seções da tela Metas abrem e fecham.
   *
   * Eram 44 controles empilhados numa rolagem só — nome, metas, garrafa,
   * dois lembretes, calculadora, metas próprias, aparência, dados. Achar
   * qualquer coisa ali era rolar e torcer. Recolhidas, a tela vira um
   * índice do que existe, e a pessoa abre o que veio buscar.
   *
   * O que ainda estiver por configurar fica aberto; o resto, fechado.
   */
  function ligarRecolhiveis() {
    var secoes = document.querySelectorAll('#tela-metas [data-recolhivel]');
    Array.prototype.forEach.call(secoes, function (secao) {
      var cabeca = secao.querySelector('.cartao-cabeca');
      if (!cabeca) return;

      var aberta = secao.hasAttribute('data-aberta');
      var corpo = [];
      var filho = cabeca.nextElementSibling;
      while (filho) { corpo.push(filho); filho = filho.nextElementSibling; }

      var seta = el('span', 'recolher-seta', '▾');
      seta.setAttribute('aria-hidden', 'true');

      // O interruptor do próprio cartão (lembretes) não pode virar o
      // gatilho de recolher: tocar nele tem de ligar o lembrete, não
      // fechar a seção.
      var interruptor = cabeca.querySelector('.interruptor');
      if (interruptor) interruptor.addEventListener('click', function (ev) { ev.stopPropagation(); });

      var titulo = cabeca.querySelector('h2');
      if (titulo) titulo.appendChild(seta);

      cabeca.style.cursor = 'pointer';
      cabeca.setAttribute('role', 'button');
      cabeca.setAttribute('tabindex', '0');

      function aplicar() {
        secao.classList.toggle('recolhida', !aberta);
        cabeca.setAttribute('aria-expanded', aberta ? 'true' : 'false');
        corpo.forEach(function (e) { e.style.display = aberta ? '' : 'none'; });
      }
      function alternar(ev) {
        // Clicar num "?" ou num botão do cabeçalho não recolhe.
        if (ev && ev.target.closest && ev.target.closest('.ajuda, button:not([role="button"]), input, select')) return;
        aberta = !aberta;
        aplicar();
      }

      cabeca.addEventListener('click', alternar);
      cabeca.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); alternar(); }
      });
      aplicar();
    });
  }

  function abrirAjuda(chave) {
    var a = AJUDAS[chave];
    if (!a) return;
    abrirFolha(a.titulo, function (corpo) {
      a.partes.forEach(function (p) {
        var bloco = el('div', 'ajuda-bloco');
        bloco.appendChild(el('div', 'ajuda-titulo', p[0]));
        bloco.appendChild(el('div', 'ajuda-texto', p[1]));
        corpo.appendChild(bloco);
      });
      var ok = el('button', 'botao botao-primario botao-bloco', 'entendi');
      ok.type = 'button';
      ok.addEventListener('click', fecharFolha);
      corpo.appendChild(ok);
    });
  }

  /** Põe o "?" no cabeçalho de um cartão. */
  function ligarAjudas() {
    [['ajuda-agua', 'agua'], ['ajuda-metas', 'metas'], ['ajuda-treino', 'treino']].forEach(function (par) {
      var b = $(par[0]);
      if (b) b.addEventListener('click', function () { abrirAjuda(par[1]); });
    });
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Primeira abertura
  //
  //  Sem isto a pessoa abre o app e encontra 2000 kcal e 2,5 L que não são
  //  dela, cinco abas sem explicação e nenhuma pista do que fazer primeiro.
  //  Seis passos depois, o app está configurado com os números DELA — e ela
  //  já viu, uma vez, onde cada coisa mora.
  //
  //  Pular é permitido em qualquer passo: quem não quer responder agora não
  //  pode ficar preso na porta.
  // ══════════════════════════════════════════════════════════════════════

  var aprPasso = 0;
  var aprRascunho = {};

  var PASSOS = [
    {
      emoji: '👋', titulo: 'Oi! Eu sou o Prato',
      texto: 'Vou te ajudar a organizar o que você come, quanto bebe e como treina. ' +
             'São seis perguntas rápidas e o app fica do seu jeito. Dá para pular e ajustar depois.',
      campos: function (caixa) {
        campoTexto(caixa, 'Como te chamar?', 'nome', 'Bruno', 'É o nome que vai aparecer nos lembretes: “Bruno, hora de beber água”.');
      },
      guardar: function () { aprRascunho.nome = valorDe('nome'); }
    },
    {
      emoji: '📏', titulo: 'Seus números',
      texto: 'Com isto eu calculo quanto você precisa comer e beber. Nada disso sai do aparelho.',
      campos: function (caixa) {
        var g = el('div', 'campos');
        campoNumero(g, 'Peso', 'peso', 'kg', estado.perfil.peso || '');
        campoNumero(g, 'Altura', 'altura', 'cm', estado.perfil.altura || '');
        campoNumero(g, 'Idade', 'idade', 'anos', estado.perfil.idade || '');
        campoLista(g, 'Sexo', 'sexo', [['m', 'Masculino'], ['f', 'Feminino']], estado.perfil.sexo);
        campoLista(g, 'Rotina', 'atividade', [
          ['sedentario', 'Quase não me exercito'], ['leve', 'Treino 1 a 3× por semana'],
          ['moderado', 'Treino 3 a 5× por semana'], ['intenso', 'Treino 6 a 7× por semana'],
          ['atleta', 'Treino pesado, 2× por dia']], estado.perfil.atividade, true);
        campoLista(g, 'Objetivo', 'objetivo', [
          ['emagrecer', 'Emagrecer'], ['manter', 'Manter'], ['ganhar', 'Ganhar massa']],
          estado.perfil.objetivo, true);
        caixa.appendChild(g);
      },
      guardar: function () {
        ['peso', 'altura', 'idade'].forEach(function (c) { aprRascunho[c] = N.numero(valorDe(c), 0); });
        ['sexo', 'atividade', 'objetivo'].forEach(function (c) { aprRascunho[c] = valorDe(c); });
      }
    },
    {
      emoji: '🎯', titulo: 'Suas metas',
      texto: '', // preenchido na hora, com o número calculado
      campos: function (caixa) {
        var perfil = {
          peso: aprRascunho.peso, altura: aprRascunho.altura, idade: aprRascunho.idade,
          sexo: aprRascunho.sexo, atividade: aprRascunho.atividade, objetivo: aprRascunho.objetivo
        };
        var kcal = N.gastoEstimado(perfil);
        var macros = N.macrosDe(kcal || 2000, 'equilibrado');
        var agua = N.aguaSugerida(perfil);

        $('apr-texto').textContent = kcal
          ? 'Calculei a partir do que você me disse. Pode mudar qualquer número — e mudar de novo depois.'
          : 'Não deu para calcular sem peso, altura e idade. Estes são valores comuns — ajuste ao seu caso.';

        var g = el('div', 'campos');
        campoNumero(g, '🔥 Calorias', 'kcal', 'kcal', kcal || 2000);
        campoNumero(g, '🥩 Proteína', 'prot', 'g', macros.prot);
        campoNumero(g, '💧 Água', 'agua', 'ml', agua);
        caixa.appendChild(g);

        if (kcal && kcal < (perfil.sexo === 'f' ? 1200 : 1500)) {
          caixa.appendChild(el('p', 'nota-alerta',
            '⚠️ Esse valor está abaixo do que costuma se sustentar com segurança. Vale conversar com um nutricionista.'));
        }
        caixa.appendChild(el('p', 'rodape-nota',
          'Carboidrato e gordura eu preencho junto, na mesma proporção. Tudo isso fica na aba Metas.'));
      },
      guardar: function () {
        aprRascunho.kcal = N.numero(valorDe('kcal'), 2000);
        aprRascunho.prot = N.numero(valorDe('prot'), 120);
        aprRascunho.agua = N.numero(valorDe('agua'), 2500);
      }
    },
    {
      emoji: '💧', titulo: 'Como você bebe',
      texto: 'Eu divido a sua meta em copos ao longo do dia e aviso na hora de cada um. ' +
             'A notificação vem com dois botões: “Bebi” e “Agora não”.',
      campos: function (caixa) {
        var fichas = el('div', 'fichas');
        [350, 500, 600, 750, 1000].forEach(function (ml) {
          var b = el('button', 'ficha' + ((aprRascunho.garrafa || 500) === ml ? ' ativa' : ''), N.fmtMl(ml));
          b.type = 'button';
          b.addEventListener('click', function () {
            aprRascunho.garrafa = ml;
            Array.prototype.forEach.call(fichas.children, function (c) { c.classList.remove('ativa'); });
            b.classList.add('ativa');
          });
          fichas.appendChild(b);
        });
        caixa.appendChild(el('p', 'detalhe destaque', 'Quantos ml cabem na sua garrafa?'));
        caixa.appendChild(fichas);

        var g = el('div', 'campos');
        campoHora(g, 'Começo o dia às', 'inicio', '08:00');
        campoHora(g, 'Paro de beber às', 'fim', '22:00');
        caixa.appendChild(g);

        caixa.appendChild(el('p', 'rodape-nota',
          'O último copo fica 1h30 antes do fim, para você não acordar de noite.'));
      },
      guardar: function () {
        aprRascunho.garrafa = aprRascunho.garrafa || 500;
        aprRascunho.inicio = valorDe('inicio') || '08:00';
        aprRascunho.fim = valorDe('fim') || '22:00';
      }
    },
    {
      emoji: '💪', titulo: 'Você treina?',
      texto: 'Se quiser, monto o treino do mês agora. Escolha uma divisão — dá para trocar depois sem perder nada.',
      campos: function (caixa) {
        var lista = el('div', 'divisoes');
        var opcoes = [{ id: '', nome: 'Agora não', desc: 'Você monta depois, na aba Treino.', emoji: '⏭️' }]
          .concat(T.DIVISOES.filter(function (d) { return d.id !== 'livre'; }));

        opcoes.forEach(function (d) {
          var b = el('button', 'divisao' + ((aprRascunho.divisao || '') === d.id ? ' escolhida' : ''));
          b.type = 'button';
          var topo = el('div', 'divisao-topo');
          topo.appendChild(el('span', 'divisao-nome', (d.emoji || '') + ' ' + d.nome));
          if (d.freq) topo.appendChild(el('span', 'divisao-meta', d.freq + '×/semana · ' + d.nivel));
          b.appendChild(topo);
          b.appendChild(el('div', 'divisao-desc', d.desc));
          b.addEventListener('click', function () {
            aprRascunho.divisao = d.id;
            Array.prototype.forEach.call(lista.children, function (c) { c.classList.remove('escolhida'); });
            b.classList.add('escolhida');
          });
          lista.appendChild(b);
        });
        caixa.appendChild(lista);
      },
      guardar: function () { /* já guardado no clique */ }
    },
    {
      emoji: '✅', titulo: 'Pronto',
      texto: 'É assim que o app funciona:',
      campos: function (caixa) {
        var itens = [
          ['📊', 'Hoje', 'o que você já comeu e bebeu, e quanto falta'],
          ['➕', 'Comer', 'buscar o alimento e registrar; aqui também ficam suas receitas'],
          ['💪', 'Treino', 'o treino de hoje, a ficha com as cargas e o calendário do mês'],
          ['🎯', 'Metas', 'seus números, lembretes e o backup dos dados'],
          ['📈', 'Progresso', 'como foi a semana e o mês, e as suas conquistas']
        ];
        var lista = el('div', 'lista-simples');
        lista.style.marginTop = '4px';
        itens.forEach(function (i) {
          var linha = el('div', 'linha-simples');
          linha.appendChild(el('span', null, i[0]));
          var info = el('div', 'item-info');
          info.appendChild(el('div', 'item-nome', i[1]));
          info.appendChild(el('div', 'item-sub', i[2]));
          linha.appendChild(info);
          lista.appendChild(linha);
        });
        caixa.appendChild(lista);
        caixa.appendChild(el('p', 'rodape-nota',
          'Tudo fica só neste aparelho. Nada é enviado para lugar nenhum — e o app faz backup sozinho a cada 7 dias.'));
      },
      guardar: function () {}
    }
  ];

  // ─── Peças de formulário da apresentação ──────────────────────────────

  function campoTexto(caixa, rotulo, id, dica, nota) {
    var l = el('label', 'campo campo-largo');
    l.appendChild(el('span', null, rotulo));
    var i = document.createElement('input');
    i.type = 'text'; i.id = 'apr-' + id; i.placeholder = dica || '';
    i.value = aprRascunho[id] || '';
    l.appendChild(i);
    caixa.appendChild(l);
    if (nota) caixa.appendChild(el('p', 'rodape-nota', nota));
  }

  function campoNumero(g, rotulo, id, unidade, valor) {
    var l = el('label', 'campo');
    l.appendChild(el('span', null, rotulo));
    var c = el('span', 'campo-entrada');
    var i = document.createElement('input');
    i.type = 'number'; i.inputMode = 'decimal'; i.min = '0'; i.id = 'apr-' + id;
    i.value = aprRascunho[id] !== undefined && aprRascunho[id] !== 0 ? aprRascunho[id] : (valor || '');
    c.appendChild(i);
    if (unidade) c.appendChild(el('em', null, unidade));
    l.appendChild(c);
    g.appendChild(l);
  }

  function campoLista(g, rotulo, id, opcoes, valor, largo) {
    var l = el('label', 'campo' + (largo ? ' campo-largo' : ''));
    l.appendChild(el('span', null, rotulo));
    var s = document.createElement('select');
    s.id = 'apr-' + id;
    opcoes.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o[0]; op.textContent = o[1];
      s.appendChild(op);
    });
    s.value = aprRascunho[id] || valor || opcoes[0][0];
    l.appendChild(s);
    g.appendChild(l);
  }

  function campoHora(g, rotulo, id, valor) {
    var l = el('label', 'campo');
    l.appendChild(el('span', null, rotulo));
    var c = el('span', 'campo-entrada');
    var i = document.createElement('input');
    i.type = 'time'; i.id = 'apr-' + id;
    i.value = aprRascunho[id] || valor;
    c.appendChild(i);
    l.appendChild(c);
    g.appendChild(l);
  }

  function valorDe(id) {
    var e = $('apr-' + id);
    return e ? e.value : '';
  }

  // ─── Fluxo ────────────────────────────────────────────────────────────

  function abrirApresentacao() {
    aprPasso = 0;
    aprRascunho = { garrafa: estado.garrafa || 500 };
    $('apresentacao').hidden = false;
    document.body.style.overflow = 'hidden';
    desenharPasso();
  }

  function desenharPasso() {
    var p = PASSOS[aprPasso];
    $('apr-emoji').textContent = p.emoji;
    $('apr-titulo').textContent = p.titulo;
    $('apr-texto').textContent = p.texto;

    var caixa = $('apr-campos');
    limpar(caixa);
    p.campos(caixa);

    var pontos = $('apr-pontos');
    limpar(pontos);
    for (var i = 0; i < PASSOS.length; i++) {
      pontos.appendChild(el('span', 'apr-ponto' + (i === aprPasso ? ' agora' : (i < aprPasso ? ' feito' : ''))));
    }

    $('apr-voltar').hidden = aprPasso === 0;
    $('apr-seguir').textContent = aprPasso === PASSOS.length - 1 ? 'começar' : 'continuar';
    $('apr-pular').hidden = aprPasso === PASSOS.length - 1;

    var primeiro = caixa.querySelector('input, select');
    if (primeiro && primeiro.type !== 'time') setTimeout(function () { primeiro.focus(); }, 120);
  }

  function seguirPasso() {
    PASSOS[aprPasso].guardar();
    if (aprPasso < PASSOS.length - 1) { aprPasso++; desenharPasso(); return; }
    aplicarApresentacao();
  }

  function voltarPasso() {
    if (aprPasso === 0) return;
    PASSOS[aprPasso].guardar();
    aprPasso--;
    desenharPasso();
  }

  function fecharApresentacao() {
    $('apresentacao').hidden = true;
    document.body.style.overflow = '';
    estado.apresentado = true;
    salvar();
  }

  /** Grava tudo que foi respondido. O que ficou vazio mantém o padrão. */
  function aplicarApresentacao() {
    var r = aprRascunho;

    comMudanca(function () {
      if (r.nome) estado.perfil.nome = r.nome;
      ['peso', 'altura', 'idade'].forEach(function (c) {
        if (r[c] > 0) estado.perfil[c] = r[c];
      });
      ['sexo', 'atividade', 'objetivo'].forEach(function (c) {
        if (r[c]) estado.perfil[c] = r[c];
      });

      if (r.kcal > 0) {
        estado.metas.kcal = Math.round(r.kcal);
        var m = N.macrosDe(r.kcal, 'equilibrado');
        estado.metas.carb = m.carb;
        estado.metas.gord = m.gord;
      }
      if (r.prot > 0) estado.metas.prot = Math.round(r.prot);
      if (r.agua > 0) estado.metas.agua = Math.round(r.agua);
      if (r.garrafa > 0) estado.garrafa = r.garrafa;

      estado.lembrete.inicio = r.inicio || '08:00';
      estado.lembrete.fim = r.fim || '22:00';
      estado.lembrete.ativo = true;      // quem respondeu os horários quer ser lembrado

      if (r.divisao) {
        var div = T.divisaoPorId(r.divisao);
        if (div) {
          var plano = N.criarPlano(div, { inicio: N.chaveDia() });
          N.aplicarObjetivo(plano, 'hipertrofia', T.OBJETIVOS);
          estado.treino.plano = plano;
          estado.treino.lembrete.ativo = true;
        }
      }
    }, SEM_FESTA);

    fecharApresentacao();
    recarregarOpcoesPrincipal();
    desenharMetas();
    desenharTreino();
    desenharTudo();
    reagendarLembrete();
    reagendarLembreteTreino();

    if (window.Notification || ponte()) pedirPermissao();
    avisar('Tudo pronto, ' + (N.primeiroNome(estado.perfil.nome) || 'bora') + '! 👋', 'bom');
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Arranque
  // ══════════════════════════════════════════════════════════════════════

  function iniciar() {
    aplicarTema();

    if (window.Fundo) {
      window.Fundo.iniciar($('fundo'));
      window.Fundo.ligar(estado.fundo !== false);
    }

    recarregarOpcoesPrincipal();
    ligarEventos();
    drenarRespostas();          // o que foi marcado na notificação, antes de desenhar
    marcarFiltro();
    $('ler-codigo').hidden = !podeEscanear();
    desenharResultados();
    desenharCombos();
    conferirBateria();
    desenharMetas();
    desenharTreino();
    desenharTudo();
    reagendarLembrete();
    reagendarLembreteTreino();
    conferirBackup();

    // Quem nunca passou pela apresentação começa por ela. Sem isto, a
    // primeira tela é um painel de metas de fábrica que não são dela.
    if (!estado.apresentado) setTimeout(abrirApresentacao, 350);

    // Reconcilia as conquistas na abertura, sem festa: um estado importado
    // ou vindo de outra versão pode já merecer coisas que nunca foram
    // marcadas. Festa só para o que acontece com o usuário olhando.
    var merecidas = N.conquistasMerecidas(estado, N.chaveDia());
    if (merecidas.length !== (estado.conquistas || []).length) {
      estado.conquistas = merecidas;
      salvar();
    }

    // Atalhos do manifest ("Registrar" / "Metas" ao segurar o ícone) e o
    // gole que veio da notificação da versão web.
    try {
      var params = new URLSearchParams(location.search);

      var alvo = params.get('ir');
      if (alvo === 'registrar' || alvo === 'metas' || alvo === 'conquistas') irPara(alvo);

      // O service worker só consegue mandar o gole por aqui quando não há
      // página aberta. `ts` é o horário do TOQUE, não o da abertura.
      var golePendente = N.numero(params.get('gole'), 0);
      if (golePendente > 0) {
        var quando = new Date(N.numero(params.get('ts'), Date.now()));
        registrarGoleAvulso(golePendente, quando);
        history.replaceState(null, '', location.pathname);   // não repete ao recarregar
      }
    } catch (e) { /* navegador sem URLSearchParams: abre no Hoje mesmo */ }

    // Com a página viva, o worker fala direto com ela.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', function (ev) {
        var d = ev.data || {};
        if (d.tipo === 'gole' && N.numero(d.ml, 0) > 0) {
          registrarGoleAvulso(N.numero(d.ml, 0), new Date(N.numero(d.quando, Date.now())));
        }
      });
    }

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function (e) {
          console.warn('Service worker não registrou (normal ao abrir por file://).', e);
        });
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
