/* Corpo — núcleo de cálculo
 *
 * Tudo que é CONTA mora aqui: datas, porções, totais, metas, garrafas,
 * sequência, conquistas e o horário do próximo lembrete. Nenhuma linha
 * toca no DOM — é o que permite a bancada (testes/testar.js) rodar isto
 * no Node puro e reprovar de verdade quando a conta erra.
 *
 * Regra de ouro deste arquivo: função que recebe dado e devolve dado.
 * Se precisou de `document`, está no arquivo errado.
 */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Nucleo = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ══════════════════════════════════════════════════════════════════════
  //  Texto e números
  // ══════════════════════════════════════════════════════════════════════

  // Marcas de acento que o NFD separa da letra. Montado por escape de
  // propósito: caractere combinante solto no código-fonte é ilegível e
  // qualquer editor desatento o transforma em outra coisa.
  var ACENTOS = new RegExp('[\\u0300-\\u036f]', 'g');

  /** Minúsculas, sem acento — para a busca não exigir que se digite "maçã". */
  function normalizar(txt) {
    return String(txt == null ? '' : txt)
      .toLowerCase()
      .normalize('NFD')
      .replace(ACENTOS, '')
      .trim();
  }

  /** Converte entrada do usuário em número. Aceita vírgula. NaN vira `padrao`. */
  function numero(valor, padrao) {
    if (typeof valor === 'number') return isFinite(valor) ? valor : (padrao || 0);
    var n = parseFloat(String(valor == null ? '' : valor).replace(',', '.'));
    return isFinite(n) ? n : (padrao === undefined ? 0 : padrao);
  }

  /** Número no padrão brasileiro: 1234.5 → "1.234,5" */
  function fmt(valor, decimais) {
    var d = decimais === undefined ? 0 : decimais;
    var n = numero(valor, 0);
    var fixo = Math.abs(n).toFixed(d);
    var partes = fixo.split('.');
    partes[0] = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '-' : '') + partes.join(',');
  }

  /**
   * Plural das medidas caseiras. "2 unidade" e "2 colher de sopa" são
   * erros que aparecem em toda linha da lista de refeições — barato de
   * consertar, e é o tipo de detalhe que separa app pronto de protótipo.
   *
   * A locução mantém o complemento no singular ("colheres DE SOPA"), e o
   * adjetivo posposto acompanha ("unidades médias"). Símbolo de unidade
   * (g, ml, kcal) nunca pluraliza.
   */
  var SIMBOLOS = { g: 1, ml: 1, kcal: 1, kg: 1, l: 1 };

  // Termos emprestados com ordem inglesa (adjetivo antes do substantivo):
  // a regra portuguesa daria "longs necks". Lista explícita é mais honesta
  // que tentar adivinhar o idioma de origem de cada palavra.
  var PLURAL_IRREGULAR = { 'long neck': 'long necks' };

  function palavraNoPlural(p) {
    if (/ão$/.test(p)) return p.replace(/ão$/, 'ões');
    if (/s$/.test(p)) return p;                       // "lápis" não muda
    if (/[rz]$/.test(p)) return p + 'es';             // colher → colheres
    if (/m$/.test(p)) return p.replace(/m$/, 'ns');   // som → sons
    if (/l$/.test(p)) return p.replace(/l$/, 'is');   // papel → papéis (aprox.)
    return p + 's';
  }

  function plural(termo, quantidade) {
    var t = String(termo == null ? '' : termo);
    if (Math.abs(numero(quantidade, 0)) === 1) return t;
    if (SIMBOLOS[t.toLowerCase()]) return t;
    if (PLURAL_IRREGULAR[t.toLowerCase()]) return PLURAL_IRREGULAR[t.toLowerCase()];

    var partes = t.split(' de ');
    partes[0] = partes[0].split(' ').map(palavraNoPlural).join(' ');
    return partes.join(' de ');
  }

  /** 1800 → "1,8 L" · 500 → "500 ml" */
  function fmtMl(ml) {
    var n = numero(ml, 0);
    if (Math.abs(n) >= 1000) return fmt(n / 1000, 1).replace(',0', '') + ' L';
    return fmt(n, 0) + ' ml';
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Datas — SEMPRE no fuso local
  //
  //  `new Date().toISOString()` devolve UTC: entre 21h e 0h no Brasil ele
  //  já virou o dia seguinte e o registro cairia na data errada. Por isso
  //  a chave é montada à mão a partir de getFullYear/getMonth/getDate.
  // ══════════════════════════════════════════════════════════════════════

  function dois(n) { return (n < 10 ? '0' : '') + n; }

  /** Date → 'AAAA-MM-DD' no fuso local. */
  function chaveDia(d) {
    var data = d || new Date();
    return data.getFullYear() + '-' + dois(data.getMonth() + 1) + '-' + dois(data.getDate());
  }

  /** 'AAAA-MM-DD' → Date à meia-noite local (não UTC). */
  function deChave(chave) {
    var p = String(chave).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }

  /** Soma (ou subtrai) dias a uma chave, respeitando mês/ano/bissexto. */
  function somarDias(chave, n) {
    var d = deChave(chave);
    d.setDate(d.getDate() + n);
    return chaveDia(d);
  }

  /** As 7 chaves da semana (segunda→domingo) que contém `chave`. */
  function diasDaSemana(chave) {
    var d = deChave(chave);
    var recuo = (d.getDay() + 6) % 7;         // getDay(): 0=domingo
    var segunda = somarDias(chave, -recuo);
    var dias = [];
    for (var i = 0; i < 7; i++) dias.push(somarDias(segunda, i));
    return dias;
  }

  var DIA_CURTO = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  var MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  /** 'AAAA-MM-DD' → 'seg, 8 ago' */
  function rotuloDia(chave) {
    var d = deChave(chave);
    return DIA_CURTO[(d.getDay() + 6) % 7] + ', ' + d.getDate() + ' ' + MES_CURTO[d.getMonth()];
  }

  /** Minutos desde a meia-noite a partir de 'HH:MM'. */
  function minutosDe(hhmm) {
    var p = String(hhmm || '00:00').split(':');
    return (numero(p[0], 0) * 60) + numero(p[1], 0);
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Busca de alimentos
  // ══════════════════════════════════════════════════════════════════════

  /**
   * Ranqueia por relevância: começa com o termo > palavra começa com o
   * termo > contém o termo. Alimentos próprios do usuário sobem meio ponto,
   * porque quem cadastrou "meu shake" quer achar o dele, não o genérico.
   */
  /**
   * Como a pessoa fala × como a tabela nomeia.
   *
   * Ninguém digita "Peito de frango grelhado" — digita "frango". A busca
   * por substring já resolve boa parte, mas não os apelidos que não
   * contêm o nome: "miojo", "refri", "pão na chapa".
   */
  var APELIDOS = {
    'refri': 'refrigerante', 'coca': 'refrigerante cola', 'guarana': 'refrigerante',
    'franguinho': 'frango', 'file de frango': 'peito de frango', 'peito': 'peito de frango',
    'carne': 'patinho', 'bife': 'patinho', 'picadinho': 'carne moida',
    'pao na chapa': 'pao frances', 'pao com manteiga': 'pao frances', 'cacetinho': 'pao frances',
    'mistao': 'arroz', 'pf': 'prato feito', 'marmita': 'prato feito',
    'shake': 'whey', 'proteina': 'whey', 'suplemento': 'whey',
    'macarronada': 'macarrao', 'miojo': 'macarrao instantaneo', 'lamen': 'macarrao instantaneo',
    'salada': 'alface', 'verdura': 'alface', 'legume': 'cenoura',
    'iogurte grego': 'iogurte grego', 'danone': 'iogurte',
    'agua': 'agua', 'suco': 'suco', 'cafezinho': 'cafe',
    'ovo frito': 'ovo frito', 'ovinho': 'ovo cozido', 'omelete': 'omelete',
    'batata': 'batata inglesa', 'purê': 'pure de batata', 'pure': 'pure de batata',
    'fritas': 'batata frita', 'nuggets': 'frango', 'salgadinho': 'salgadinho de milho',
    'doce': 'chocolate', 'sobremesa': 'sorvete', 'chocolate': 'chocolate',
    'queijo': 'queijo mussarela', 'requeijao': 'requeijao', 'leite': 'leite integral',
    'aveia': 'aveia', 'tapioca': 'tapioca', 'cuscuz': 'cuscuz'
  };

  function expandirApelido(termo) {
    var t = normalizar(termo);
    if (APELIDOS[t]) return normalizar(APELIDOS[t]);
    return t;
  }

  /**
   * Ranqueia por relevância: começa com o termo > palavra começa com o
   * termo > contém o termo. Alimentos próprios do usuário sobem meio ponto,
   * porque quem cadastrou "meu shake" quer achar o dele, não o genérico.
   *
   * `frequencia` (opcional) é o mapa nome → quantas vezes você registrou.
   * O que você mais come sobe na lista: recência pura coloca na frente o
   * que você provou uma vez, e não o arroz que entra todo dia.
   */
  function buscar(termo, lista, limite, frequencia) {
    var literal = normalizar(termo);
    var apelido = expandirApelido(termo);
    var max = limite || 30;
    var freq = frequencia || {};

    // O apelido é ALTERNATIVA, não substituição. Trocar o termo cegamente
    // sequestrava a busca: quem cadastrou "Shake do Alex" digitava "shake"
    // e recebia whey protein, porque o apelido tinha reescrito o termo
    // antes de olhar a lista. Agora vale o melhor dos dois — e o literal
    // ganha por ser o que a pessoa realmente escreveu.
    var termos = (apelido && apelido !== literal) ? [literal, apelido] : [literal];
    var t = literal;

    function pesoDeUso(nome) {
      var v = numero(freq[nome], 0);
      return v > 0 ? Math.min(30, 8 * Math.log(1 + v)) : 0;
    }

    if (!t) {
      // Sem termo, os mais registrados primeiro — a lista alfabética da
      // tabela não diz nada sobre o que ESTA pessoa come.
      var semTermo = lista.slice();
      if (Object.keys(freq).length) {
        semTermo.sort(function (a, b) { return pesoDeUso(b.n) - pesoDeUso(a.n); });
      }
      return semTermo.slice(0, max);
    }

    var pontuados = [];
    for (var i = 0; i < lista.length; i++) {
      var a = lista[i];
      var nome = normalizar(a.n);

      var melhor = -1;
      for (var k = 0; k < termos.length; k++) {
        var alvo = termos[k];
        if (!alvo) continue;
        var pos = nome.indexOf(alvo);
        if (pos === -1) continue;

        var ponto;
        if (pos === 0) ponto = 100;
        else if (nome.charAt(pos - 1) === ' ' || nome.charAt(pos - 1) === '-') ponto = 60;
        else ponto = 30;

        // Casar pelo apelido vale menos que casar pelo que foi digitado.
        if (k > 0) ponto -= 12;
        if (ponto > melhor) melhor = ponto;
      }
      if (melhor < 0) continue;

      melhor -= Math.min(nome.length / 10, 9);   // nome curto e certeiro na frente
      if (a.meu) melhor += 50;
      melhor += pesoDeUso(a.n);
      pontuados.push({ a: a, ponto: melhor, i: i });
    }

    pontuados.sort(function (x, y) { return y.ponto - x.ponto || x.i - y.i; });
    return pontuados.slice(0, max).map(function (x) { return x.a; });
  }

  /** Quantas vezes cada alimento foi registrado, no histórico inteiro. */
  function frequenciaDeUso(estado) {
    var conta = {};
    var registros = (estado && estado.registros) || {};
    for (var c in registros) {
      if (!Object.prototype.hasOwnProperty.call(registros, c)) continue;
      var itens = (registros[c] || {}).refeicoes || [];
      for (var i = 0; i < itens.length; i++) {
        var n = itens[i].nome;
        if (n) conta[n] = (conta[n] || 0) + 1;
      }
    }
    return conta;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Porções e nutrientes
  // ══════════════════════════════════════════════════════════════════════

  /** Unidade base do alimento: 'ml' para líquidos, 'g' para o resto. */
  function unidadeBase(alimento) { return alimento && alimento.ml ? 'ml' : 'g'; }

  /** Todas as medidas oferecidas para um alimento (base + caseiras). */
  function unidadesDe(alimento) {
    var lista = [{ nome: unidadeBase(alimento), gramas: 1 }];
    var caseiras = (alimento && alimento.u) || [];
    for (var i = 0; i < caseiras.length; i++) {
      lista.push({ nome: caseiras[i][0], gramas: numero(caseiras[i][1], 0) });
    }
    return lista;
  }

  /** Quantidade + unidade → gramas (ou ml). Unidade desconhecida = base. */
  function porcaoEmGramas(alimento, quantidade, nomeUnidade) {
    var qtd = Math.max(0, numero(quantidade, 0));
    var unidades = unidadesDe(alimento);
    for (var i = 0; i < unidades.length; i++) {
      if (unidades[i].nome === nomeUnidade) return qtd * unidades[i].gramas;
    }
    return qtd;
  }

  /** Nutrientes de uma porção. A tabela é por 100 g/ml. */
  function nutrientes(alimento, gramas) {
    var f = Math.max(0, numero(gramas, 0)) / 100;
    return {
      kcal: numero(alimento.k, 0) * f,
      prot: numero(alimento.p, 0) * f,
      carb: numero(alimento.ca, 0) * f,
      gord: numero(alimento.g, 0) * f
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Totais
  // ══════════════════════════════════════════════════════════════════════

  function zerado() {
    return { kcal: 0, prot: 0, carb: 0, gord: 0, agua: 0, itens: 0, personalizadas: {} };
  }

  /** Soma um dia inteiro do registro. `dia` pode ser undefined. */
  function totaisDoDia(dia) {
    var t = zerado();
    if (!dia) return t;

    var refeicoes = dia.refeicoes || [];
    for (var i = 0; i < refeicoes.length; i++) {
      var r = refeicoes[i];
      t.kcal += numero(r.kcal, 0);
      t.prot += numero(r.prot, 0);
      t.carb += numero(r.carb, 0);
      t.gord += numero(r.gord, 0);
      t.itens++;
    }

    var agua = dia.agua || [];
    for (var j = 0; j < agua.length; j++) t.agua += numero(agua[j].ml, 0);

    var pers = dia.personalizadas || {};
    for (var id in pers) {
      if (Object.prototype.hasOwnProperty.call(pers, id)) {
        t.personalizadas[id] = numero(pers[id], 0);
      }
    }
    return t;
  }

  /** Soma várias chaves de dia (usado pela visão da semana). */
  function totaisDoPeriodo(registros, chaves) {
    var t = zerado();
    for (var i = 0; i < chaves.length; i++) {
      var d = totaisDoDia(registros[chaves[i]]);
      t.kcal += d.kcal; t.prot += d.prot; t.carb += d.carb;
      t.gord += d.gord; t.agua += d.agua; t.itens += d.itens;
      for (var id in d.personalizadas) {
        if (Object.prototype.hasOwnProperty.call(d.personalizadas, id)) {
          t.personalizadas[id] = (t.personalizadas[id] || 0) + d.personalizadas[id];
        }
      }
    }
    return t;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Metas
  // ══════════════════════════════════════════════════════════════════════

  /**
   * `exceder` diz o que significa passar do alvo.
   *
   *   'teto'  — o alvo é um limite: passar merece um sinal (calorias,
   *             carboidrato, gordura).
   *   'piso'  — o alvo é um mínimo: passar é ótimo (proteína, água).
   *
   * Sem essa distinção o app pinta de vermelho quem bebeu água demais e
   * quem comeu proteína demais — repreendendo justamente o comportamento
   * que ele deveria estar incentivando.
   */
  var METAS_FIXAS = [
    { id: 'kcal', nome: 'Calorias',    unidade: 'kcal', emoji: '🔥', cor: 'kcal', exceder: 'teto' },
    { id: 'prot', nome: 'Proteína',    unidade: 'g',    emoji: '🥩', cor: 'prot', exceder: 'piso' },
    { id: 'carb', nome: 'Carboidrato', unidade: 'g',    emoji: '🍚', cor: 'carb', exceder: 'teto' },
    { id: 'gord', nome: 'Gordura',     unidade: 'g',    emoji: '🥑', cor: 'gord', exceder: 'teto' },
    { id: 'agua', nome: 'Água',        unidade: 'ml',   emoji: '💧', cor: 'agua', exceder: 'piso' }
  ];

  /**
   * O alvo guardado é sempre o valor CRU que o usuário digitou, junto do
   * período em que ele digitou. A conversão acontece aqui, na leitura —
   * assim trocar de "dia" para "semana" não arredonda nada no disco.
   */
  function alvoPara(metas, id, escopo) {
    var alvo = numero(metas && metas[id], 0);
    if (alvo <= 0) return 0;
    var periodo = (metas && metas.periodo) || 'dia';
    if (periodo === escopo) return alvo;
    return escopo === 'semana' ? alvo * 7 : alvo / 7;
  }

  /** Progresso de um alvo. Alvo 0/ausente = meta desligada. */
  function progresso(total, alvo) {
    var t = Math.max(0, numero(total, 0));
    var a = numero(alvo, 0);
    if (a <= 0) return { ativa: false, total: t, alvo: 0, pct: 0, falta: 0, batida: false, excedeu: false };
    var pct = t / a;
    return {
      ativa: true,
      total: t,
      alvo: a,
      pct: pct,
      falta: Math.max(0, a - t),
      batida: t >= a - 1e-9,
      excedeu: t > a * 1.1
    };
  }

  /**
   * Lista completa de metas ativas com o progresso já calculado.
   * `escopo` é 'dia' ou 'semana'.
   */
  function painelDeMetas(estado, totais, escopo) {
    var metas = estado.metas || {};
    var painel = [];

    for (var i = 0; i < METAS_FIXAS.length; i++) {
      var def = METAS_FIXAS[i];
      var alvo = alvoPara(metas, def.id, escopo);
      if (alvo <= 0) continue;
      var p = progresso(totais[def.id], alvo);
      painel.push({
        id: def.id, nome: def.nome, unidade: def.unidade,
        emoji: def.emoji, cor: def.cor, exceder: def.exceder,
        prog: p, personalizada: false
      });
    }

    var pers = metas.personalizadas || [];
    for (var j = 0; j < pers.length; j++) {
      var m = pers[j];
      var alvoP = numero(m.alvo, 0);
      if (alvoP <= 0) continue;
      if (((metas.periodo || 'dia') !== escopo)) {
        alvoP = escopo === 'semana' ? alvoP * 7 : alvoP / 7;
      }
      var feito = (totais.personalizadas && totais.personalizadas[m.id]) || 0;
      painel.push({
        id: m.id, nome: m.nome, unidade: m.unidade || '',
        emoji: m.emoji || '⭐', cor: 'pers', exceder: 'piso',
        prog: progresso(feito, alvoP), personalizada: true
      });
    }

    return painel;
  }

  /** Todas as metas ativas batidas? Sem meta ativa não é dia perfeito. */
  function diaPerfeito(painel) {
    if (!painel.length) return false;
    for (var i = 0; i < painel.length; i++) if (!painel[i].prog.batida) return false;
    return true;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Garrafas de água
  // ══════════════════════════════════════════════════════════════════════

  /**
   * Traduz a meta em litros para a linguagem de quem bebe: garrafas.
   * `total` é quantas garrafas fecham a meta (arredondado pra cima — meia
   * garrafa a mais é o que fecha o dia, meia a menos deixa em falta).
   */
  function garrafas(alvoMl, garrafaMl, consumidoMl) {
    var alvo = Math.max(0, numero(alvoMl, 0));
    var tamanho = numero(garrafaMl, 0);
    var feito = Math.max(0, numero(consumidoMl, 0));

    if (tamanho <= 0) {
      return { tamanho: 0, total: 0, cheias: 0, faltam: 0, parcial: 0, restanteMl: Math.max(0, alvo - feito) };
    }

    var total = Math.ceil(alvo / tamanho);
    var cheias = Math.floor(feito / tamanho);
    var parcial = (feito % tamanho) / tamanho;

    return {
      tamanho: tamanho,
      total: total,
      cheias: cheias,
      faltam: Math.max(0, Math.ceil((alvo - feito) / tamanho)),
      parcial: cheias >= total ? 0 : parcial,
      restanteMl: Math.max(0, alvo - feito)
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Calculadora de necessidade (sugestão, não prescrição)
  // ══════════════════════════════════════════════════════════════════════

  var FATOR_ATIVIDADE = {
    sedentario: 1.2, leve: 1.375, moderado: 1.55, intenso: 1.725, atleta: 1.9
  };
  var AJUSTE_OBJETIVO = { emagrecer: -0.20, manter: 0, ganhar: 0.15 };

  /**
   * Mifflin-St Jeor — a equação com menor erro médio na literatura para
   * adultos. É estimativa: o corpo real ajusta. Devolve 0 sem perfil.
   */
  function gastoEstimado(perfil) {
    if (!perfil) return 0;
    var peso = numero(perfil.peso, 0);
    var altura = numero(perfil.altura, 0);
    var idade = numero(perfil.idade, 0);
    if (peso <= 0 || altura <= 0 || idade <= 0) return 0;

    var base = (10 * peso) + (6.25 * altura) - (5 * idade) + (perfil.sexo === 'f' ? -161 : 5);
    var fator = FATOR_ATIVIDADE[perfil.atividade] || 1.375;
    var ajuste = 1 + (AJUSTE_OBJETIVO[perfil.objetivo] || 0);
    return Math.max(0, Math.round(base * fator * ajuste));
  }

  /** Água sugerida: 35 ml por kg, arredondado para os 100 ml. */
  function aguaSugerida(perfil) {
    var peso = numero(perfil && perfil.peso, 0);
    if (peso <= 0) return 2000;
    return Math.round((peso * 35) / 100) * 100;
  }

  var PRESETS_MACRO = {
    equilibrado: { prot: 0.25, carb: 0.45, gord: 0.30 },
    proteico:    { prot: 0.35, carb: 0.40, gord: 0.25 },
    lowcarb:     { prot: 0.35, carb: 0.20, gord: 0.45 }
  };

  /** Divide as calorias em gramas de macro. 1 g: prot 4, carb 4, gord 9 kcal. */
  function macrosDe(kcal, preset) {
    var k = Math.max(0, numero(kcal, 0));
    var p = PRESETS_MACRO[preset] || PRESETS_MACRO.equilibrado;
    return {
      prot: Math.round((k * p.prot) / 4),
      carb: Math.round((k * p.carb) / 4),
      gord: Math.round((k * p.gord) / 9)
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Sequência
  // ══════════════════════════════════════════════════════════════════════

  /** Uma única meta (a "principal") foi batida naquele dia? */
  function bateuPrincipal(estado, chave) {
    var metas = estado.metas || {};
    var principal = metas.principal || 'agua';
    var alvo = alvoPara(metas, principal, 'dia');

    if (alvo <= 0) {
      var pers = (metas.personalizadas || []).filter(function (m) { return m.id === principal; })[0];
      if (!pers || numero(pers.alvo, 0) <= 0) return false;
      alvo = (metas.periodo === 'semana') ? numero(pers.alvo, 0) / 7 : numero(pers.alvo, 0);
      var tp = totaisDoDia((estado.registros || {})[chave]);
      return ((tp.personalizadas && tp.personalizadas[principal]) || 0) >= alvo - 1e-9;
    }

    var t = totaisDoDia((estado.registros || {})[chave]);
    return numero(t[principal], 0) >= alvo - 1e-9;
  }

  /**
   * Dias seguidos batendo a meta principal, contando para trás.
   * O dia de hoje só entra se JÁ foi batido — dia em andamento não
   * quebra a sequência, apenas ainda não conta.
   */
  function sequencia(estado, hojeChave) {
    var chave = hojeChave || chaveDia();
    var conta = 0;
    if (!bateuPrincipal(estado, chave)) chave = somarDias(chave, -1);

    var teto = 3650;   // trava contra laço infinito em estado corrompido
    while (teto-- > 0 && bateuPrincipal(estado, chave)) {
      conta++;
      chave = somarDias(chave, -1);
    }
    return conta;
  }

  /** Maior sequência já alcançada, varrendo todos os dias registrados. */
  function melhorSequencia(estado) {
    var chaves = Object.keys(estado.registros || {}).sort();
    if (!chaves.length) return 0;
    var melhor = 0, atual = 0, anterior = null;
    for (var i = 0; i < chaves.length; i++) {
      var c = chaves[i];
      if (!bateuPrincipal(estado, c)) { atual = 0; anterior = c; continue; }
      atual = (anterior !== null && somarDias(anterior, 1) === c) ? atual + 1 : 1;
      if (atual > melhor) melhor = atual;
      anterior = c;
    }
    return melhor;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Conquistas
  // ══════════════════════════════════════════════════════════════════════

  /**
   * `marco: true` → cartão de celebração em tela cheia, com confete.
   * `marco: false` → só um aviso discreto com a medalha.
   *
   * A distinção existe porque a bancada de navegador flagrou o óbvio: um
   * modal em tela cheia no PRIMEIRO toque do app ("Primeira gota") atrapalha
   * quem acabou de instalar. Interrupção grande se reserva para conquista
   * que custou dias — não para a que custou um clique.
   */
  var CONQUISTAS = [
    { id: 'primeira-gota',  emoji: '💧', nome: 'Primeira gota',    desc: 'Registrou o primeiro copo de água', marco: false },
    { id: 'primeiro-prato', emoji: '🍽️', nome: 'Primeiro prato',   desc: 'Registrou o primeiro alimento', marco: false },
    { id: 'hidratado',      emoji: '🚰', nome: 'Hidratado',        desc: 'Bateu a meta de água num dia', marco: false },
    { id: 'no-alvo',        emoji: '🎯', nome: 'No alvo',          desc: 'Bateu a meta de calorias num dia', marco: false },
    { id: 'forca-total',    emoji: '💪', nome: 'Força total',      desc: 'Bateu a meta de proteína num dia', marco: false },
    { id: 'madrugador',     emoji: '🌅', nome: 'Madrugador',       desc: 'Registrou algo antes das 7h', marco: false },
    { id: 'coruja',         emoji: '🌙', nome: 'Coruja',           desc: 'Registrou algo depois das 23h', marco: false },
    { id: 'catalogo',       emoji: '📖', nome: 'Catálogo próprio', desc: 'Cadastrou um alimento seu', marco: false },

    { id: 'equilibrio',     emoji: '⚖️', nome: 'Equilíbrio',       desc: 'Bateu proteína, carboidrato e gordura no mesmo dia', marco: true },
    { id: 'dia-perfeito',   emoji: '⭐', nome: 'Dia perfeito',     desc: 'Bateu TODAS as metas do dia', marco: true },
    { id: 'trinca',         emoji: '🔥', nome: 'Trinca',           desc: '3 dias seguidos batendo a meta principal', marco: true },
    { id: 'semana-firme',   emoji: '🔥', nome: 'Semana firme',     desc: '7 dias seguidos', marco: true },
    { id: 'quinzena',       emoji: '🔥', nome: 'Quinzena',         desc: '14 dias seguidos', marco: true },
    { id: 'mes-inteiro',    emoji: '🏆', nome: 'Mês inteiro',      desc: '30 dias seguidos', marco: true },
    { id: 'semana-fechada', emoji: '📅', nome: 'Semana fechada',   desc: 'Bateu a meta da semana inteira', marco: true },
    { id: 'centuria',       emoji: '💯', nome: 'Centúria',         desc: '100 registros no total', marco: true },
    { id: 'mar-de-agua',    emoji: '🌊', nome: 'Mar de água',      desc: '50 litros de água acumulados', marco: true },
    { id: 'constancia',     emoji: '📈', nome: 'Constância',       desc: '30 dias com pelo menos um registro', marco: true },

    // ─── Treino ──────────────────────────────────────────────────────
    { id: 'primeiro-treino',   emoji: '🏋️', nome: 'Primeiro treino', desc: 'Marcou o primeiro treino como feito', marco: false },
    { id: 'plano-montado',     emoji: '📋', nome: 'Plano na mão',    desc: 'Montou o treino do mês', marco: false },
    { id: 'ficha-cheia',       emoji: '📊', nome: 'Ficha cheia',     desc: 'Registrou carga em 10 exercícios diferentes', marco: false },
    { id: 'mais-forte',        emoji: '💥', nome: 'Mais forte',      desc: 'Subiu a carga de um exercício em relação à vez anterior', marco: false },
    { id: 'semana-completa',   emoji: '✅', nome: 'Semana completa', desc: 'Fez todos os treinos previstos de uma semana', marco: true },
    { id: 'dez-treinos',       emoji: '🔟', nome: 'Dez treinos',     desc: '10 treinos concluídos', marco: true },
    { id: 'cinquenta-treinos', emoji: '🥇', nome: 'Cinquenta',       desc: '50 treinos concluídos', marco: true },
    { id: 'corpo-e-prato',     emoji: '🤝', nome: 'Corpo inteiro',   desc: 'No mesmo dia: bateu a meta de água E treinou', marco: true }
  ];

  /**
   * Devolve os IDs que o estado JÁ merece — desbloqueado é para sempre,
   * então quem chama só precisa comparar com o que já tinha.
   */
  function conquistasMerecidas(estado, hojeChave) {
    var hoje = hojeChave || chaveDia();
    var registros = estado.registros || {};
    var ganhas = {};
    function marca(id) { ganhas[id] = true; }

    var totalItens = 0, totalAgua = 0, diasComRegistro = 0;
    var chaves = Object.keys(registros);

    for (var i = 0; i < chaves.length; i++) {
      var chave = chaves[i];
      var dia = registros[chave];
      var t = totaisDoDia(dia);

      if (t.itens > 0 || t.agua > 0) diasComRegistro++;
      totalItens += t.itens;
      totalAgua += t.agua;

      if (t.agua > 0) marca('primeira-gota');
      if (t.itens > 0) marca('primeiro-prato');

      var painel = painelDeMetas(estado, t, 'dia');
      for (var j = 0; j < painel.length; j++) {
        var m = painel[j];
        if (!m.prog.batida) continue;
        if (m.id === 'agua') marca('hidratado');
        if (m.id === 'kcal') marca('no-alvo');
        if (m.id === 'prot') marca('forca-total');
      }
      if (diaPerfeito(painel)) marca('dia-perfeito');

      var macros = painel.filter(function (m2) {
        return m2.id === 'prot' || m2.id === 'carb' || m2.id === 'gord';
      });
      if (macros.length === 3 && macros.every(function (m3) { return m3.prog.batida; })) {
        marca('equilibrio');
      }

      var horas = []
        .concat(dia && dia.refeicoes || [], dia && dia.agua || [])
        .map(function (r) { return String(r.hora || '').split(':')[0]; })
        .filter(function (h) { return h !== ''; })
        .map(Number);
      for (var h = 0; h < horas.length; h++) {
        if (horas[h] < 7) marca('madrugador');
        if (horas[h] >= 23) marca('coruja');
      }
    }

    var seq = Math.max(sequencia(estado, hoje), melhorSequencia(estado));
    if (seq >= 3) marca('trinca');
    if (seq >= 7) marca('semana-firme');
    if (seq >= 14) marca('quinzena');
    if (seq >= 30) marca('mes-inteiro');

    if (totalItens >= 100) marca('centuria');
    if (totalAgua >= 50000) marca('mar-de-agua');
    if (diasComRegistro >= 30) marca('constancia');
    if ((estado.meusAlimentos || []).length > 0) marca('catalogo');

    // ─── Treino ──────────────────────────────────────────────────────
    var treino = estado.treino || {};
    if (treino.plano && (treino.plano.sessoes || []).length) marca('plano-montado');

    var feitosTreino = Object.keys(treino.feitos || {}).filter(function (c) {
      return treino.feitos[c] && treino.feitos[c].concluido;
    });
    if (feitosTreino.length >= 1) marca('primeiro-treino');
    if (feitosTreino.length >= 10) marca('dez-treinos');
    if (feitosTreino.length >= 50) marca('cinquenta-treinos');

    // Carga: quantos exercícios distintos já têm peso anotado, e se algum
    // subiu de uma vez para a outra.
    var exComCarga = {}, subiu = false;
    feitosTreino.sort().forEach(function (c) {
      var cargas = (treino.feitos[c].cargas) || {};
      for (var ex in cargas) {
        if (!Object.prototype.hasOwnProperty.call(cargas, ex)) continue;
        var v = numero(cargas[ex], 0);
        if (v <= 0) continue;
        if (exComCarga[ex] !== undefined && v > exComCarga[ex]) subiu = true;
        exComCarga[ex] = v;
      }
    });
    if (Object.keys(exComCarga).length >= 10) marca('ficha-cheia');
    if (subiu) marca('mais-forte');

    // Água batida E treino feito no mesmo dia.
    for (var cd = 0; cd < feitosTreino.length; cd++) {
      var diaT = feitosTreino[cd];
      var alvoAgua = alvoPara(estado.metas || {}, 'agua', 'dia');
      if (alvoAgua > 0 && totaisDoDia(registros[diaT]).agua >= alvoAgua) { marca('corpo-e-prato'); break; }
    }

    // Semana completa: todos os treinos previstos de alguma semana feitos.
    var semanasTreino = {};
    for (var st = 0; st < feitosTreino.length; st++) {
      var semT = diasDaSemana(feitosTreino[st])[0];
      if (semanasTreino[semT]) continue;
      semanasTreino[semT] = true;
      var a = adesao(estado, diasDaSemana(feitosTreino[st]));
      if (a.previstos > 0 && a.feitos >= a.previstos) { marca('semana-completa'); break; }
    }

    // Semana fechada: alguma semana com todas as metas semanais batidas.
    var semanasVistas = {};
    for (var s = 0; s < chaves.length; s++) {
      var dias = diasDaSemana(chaves[s]);
      var idSemana = dias[0];
      if (semanasVistas[idSemana]) continue;
      semanasVistas[idSemana] = true;
      var tSemana = totaisDoPeriodo(registros, dias);
      var painelSemana = painelDeMetas(estado, tSemana, 'semana');
      if (diaPerfeito(painelSemana)) { marca('semana-fechada'); break; }
    }

    return Object.keys(ganhas);
  }

  /** Definição de uma conquista pelo id (para renderizar). */
  function conquistaPorId(id) {
    for (var i = 0; i < CONQUISTAS.length; i++) if (CONQUISTAS[i].id === id) return CONQUISTAS[i];
    return null;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Lembrete de água
  // ══════════════════════════════════════════════════════════════════════

  /**
   * Quando toca o próximo lembrete, em milissegundos epoch.
   *
   * A conta parte do último gole (não do relógio): quem acabou de beber
   * ganha o intervalo inteiro de silêncio. Fora da janela de horário o
   * alarme pula para a abertura do dia seguinte — ninguém quer ser
   * acordado às 3h para beber água.
   *
   * Devolve null quando o lembrete está desligado.
   */
  function proximoLembrete(cfg, agora, ultimoGoleMs) {
    if (!cfg || !cfg.ativo) return null;

    var intervalo = Math.max(5, numero(cfg.intervaloMin, 60)) * 60000;
    var agoraMs = (agora || new Date()).getTime();
    var base = ultimoGoleMs ? numero(ultimoGoleMs, agoraMs) : agoraMs;

    var alvo = base + intervalo;
    if (alvo < agoraMs) alvo = agoraMs + intervalo;

    var inicio = minutosDe(cfg.inicio || '08:00');
    var fim = minutosDe(cfg.fim || '22:00');

    // Janela inválida (fim <= início) → trata como o dia inteiro.
    if (fim <= inicio) return alvo;

    var teto = 8;                       // no máximo uma semana à frente
    while (teto-- > 0) {
      var d = new Date(alvo);
      var min = d.getHours() * 60 + d.getMinutes();
      if (min >= inicio && min <= fim) return alvo;

      var abertura = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(inicio / 60), inicio % 60, 0, 0);
      if (min < inicio) { alvo = abertura.getTime(); }
      else { abertura.setDate(abertura.getDate() + 1); alvo = abertura.getTime(); }
    }
    return alvo;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  RELATÓRIO — devolver o que foi capturado
  //
  //  O app pede registro todo dia; isto é a prestação de contas. Duas
  //  regras que governam tudo aqui:
  //
  //  1. MÉDIA SÓ SOBRE DIA REGISTRADO. Dividir o total pelos 31 dias do
  //     mês quando você registrou 12 devolve "690 kcal por dia" e faz o
  //     app parecer quebrado. Dia sem registro é dia sem dado, não dia
  //     com zero.
  //  2. NENHUMA CAUSA INVENTADA. As comparações dizem o que aconteceu
  //     junto, nunca por quê. "Nos dias em que treinou, bebeu mais" é
  //     observação; "treinar faz beber mais" seria invenção.
  // ══════════════════════════════════════════════════════════════════════

  /** As chaves de um mês, do dia 1 ao último. */
  function diasDoMes(mesChave) {
    var p = String(mesChave).split('-');
    var ano = +p[0], mes = +p[1];
    var quantos = new Date(ano, mes, 0).getDate();
    var dias = [];
    for (var d = 1; d <= quantos; d++) dias.push(ano + '-' + dois(mes) + '-' + dois(d));
    return dias;
  }

  function temRegistro(estado, chave) {
    var t = totaisDoDia((estado.registros || {})[chave]);
    return t.itens > 0 || t.agua > 0;
  }

  /**
   * O retrato de um período.
   *
   * `chaves` é a lista de dias. Devolve médias, dias batidos, adesão do
   * treino, variação de peso e os extremos — tudo sobre os dias que
   * existem, nunca sobre os que ficaram em branco.
   */
  function relatorio(estado, chaves) {
    var hoje = chaveDia();
    var passados = chaves.filter(function (c) { return c <= hoje; });

    var comRegistro = passados.filter(function (c) { return temRegistro(estado, c); });
    var totais = totaisDoPeriodo(estado.registros || {}, passados);

    var n = comRegistro.length || 1;
    var medias = {
      kcal: totais.kcal / n,
      prot: totais.prot / n,
      carb: totais.carb / n,
      gord: totais.gord / n,
      agua: totais.agua / n
    };

    // Dias em que a meta principal foi batida
    var batidos = passados.filter(function (c) { return bateuPrincipal(estado, c); });

    // Dia perfeito = todas as metas ativas
    var perfeitos = passados.filter(function (c) {
      return diaPerfeito(painelDeMetas(estado, totaisDoDia((estado.registros || {})[c]), 'dia'));
    });

    // Extremos, pelo progresso na meta principal
    var principal = (estado.metas || {}).principal || 'agua';
    var alvoPrincipal = alvoPara(estado.metas || {}, principal, 'dia');
    var melhor = null, pior = null;
    comRegistro.forEach(function (c) {
      var t = totaisDoDia((estado.registros || {})[c]);
      var v = numero(t[principal], 0);
      if (!melhor || v > melhor.valor) melhor = { chave: c, valor: v };
      if (!pior || v < pior.valor) pior = { chave: c, valor: v };
    });

    var ades = adesao(estado, passados);

    // Peso: primeira e última pesagem DENTRO do período
    var pesagens = historicoDePeso(estado).filter(function (x) {
      return chaves.indexOf(x.chave) !== -1;
    });
    var peso = pesagens.length >= 2
      ? { de: pesagens[0], ate: pesagens[pesagens.length - 1],
          variacao: pesagens[pesagens.length - 1].kg - pesagens[0].kg, pesagens: pesagens.length }
      : null;

    return {
      dias: passados.length,
      diasComRegistro: comRegistro.length,
      cobertura: passados.length ? comRegistro.length / passados.length : 0,
      totais: totais,
      medias: medias,
      batidos: batidos.length,
      perfeitos: perfeitos.length,
      melhor: melhor, pior: pior,
      principal: principal, alvoPrincipal: alvoPrincipal,
      treino: ades,
      peso: peso
    };
  }

  function relatorioDaSemana(estado, chave) { return relatorio(estado, diasDaSemana(chave || chaveDia())); }
  function relatorioDoMes(estado, mesChave) { return relatorio(estado, diasDoMes(mesChave || chaveDia().slice(0, 7))); }

  /** A semana ou o mês anterior ao informado. */
  function periodoAnterior(tipo, chave) {
    if (tipo === 'mes') {
      var p = String(chave).split('-');
      var d = new Date(+p[0], +p[1] - 2, 1);
      return d.getFullYear() + '-' + dois(d.getMonth() + 1);
    }
    return somarDias(diasDaSemana(chave)[0], -7);
  }

  /**
   * Compara dois relatórios campo a campo.
   *
   * Devolve `null` no campo quando não há base de comparação — período
   * anterior sem registro nenhum não vale "melhorou 100%".
   */
  function comparar(agora, antes) {
    function delta(a, b) {
      if (!antes || !antes.diasComRegistro) return null;
      if (!(b > 0)) return null;
      return { de: b, para: a, variacao: a - b, pct: (a - b) / b };
    }
    return {
      kcal: delta(agora.medias.kcal, antes && antes.medias.kcal),
      prot: delta(agora.medias.prot, antes && antes.medias.prot),
      agua: delta(agora.medias.agua, antes && antes.medias.agua),
      batidos: delta(agora.batidos, antes && antes.batidos),
      treinos: delta(agora.treino.feitos, antes && antes.treino.feitos),
      temBase: !!(antes && antes.diasComRegistro)
    };
  }

  /**
   * Observações que o dado sustenta — e só elas.
   *
   * Cada frase precisa de amostra mínima dos DOIS lados e de uma diferença
   * que não seja ruído. Sem isso o app vira aquele aplicativo que diz
   * "você bebe 3% mais água às terças" e perde a credibilidade inteira.
   */
  function observacoes(estado, chaves) {
    var hoje = chaveDia();
    var saida = [];
    var dias = chaves.filter(function (c) { return c <= hoje && temRegistro(estado, c); });
    if (dias.length < 6) return saida;

    var comTreino = [], semTreino = [];
    dias.forEach(function (c) {
      (treinouEm(estado, c) ? comTreino : semTreino).push(totaisDoDia((estado.registros || {})[c]));
    });

    function media(lista, campo) {
      if (!lista.length) return 0;
      var s = 0;
      for (var i = 0; i < lista.length; i++) s += numero(lista[i][campo], 0);
      return s / lista.length;
    }

    if (comTreino.length >= 3 && semTreino.length >= 3) {
      var aCom = media(comTreino, 'agua'), aSem = media(semTreino, 'agua');
      if (aSem > 0 && Math.abs(aCom - aSem) / aSem >= 0.15) {
        saida.push('Nos dias em que você treinou, bebeu ' +
          Math.round(Math.abs(aCom - aSem) / aSem * 100) + '% ' +
          (aCom > aSem ? 'mais' : 'menos') + ' água.');
      }
      var kCom = media(comTreino, 'kcal'), kSem = media(semTreino, 'kcal');
      if (kSem > 0 && Math.abs(kCom - kSem) / kSem >= 0.12) {
        saida.push('E comeu ' + Math.round(Math.abs(kCom - kSem) / kSem * 100) + '% ' +
          (kCom > kSem ? 'mais' : 'menos') + ' calorias.');
      }
    }

    // Fim de semana × dias úteis
    var fds = [], uteis = [];
    dias.forEach(function (c) {
      var d = deChave(c).getDay();
      (d === 0 || d === 6 ? fds : uteis).push(totaisDoDia((estado.registros || {})[c]));
    });
    if (fds.length >= 2 && uteis.length >= 4) {
      var kf = media(fds, 'kcal'), ku = media(uteis, 'kcal');
      if (ku > 0 && Math.abs(kf - ku) / ku >= 0.15) {
        saida.push('No fim de semana você come ' + Math.round(Math.abs(kf - ku) / ku * 100) + '% ' +
          (kf > ku ? 'mais' : 'menos') + ' que nos dias úteis.');
      }
    }

    return saida;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  PESO CORPORAL
  //
  //  O número que a pessoa realmente quer ver mexer. Guardado por dia, com
  //  no máximo um valor: pesar duas vezes no mesmo dia substitui, não
  //  empilha — peso oscila com hidratação e horário, e guardar as duas
  //  medidas sugere uma precisão que a balança não tem.
  // ══════════════════════════════════════════════════════════════════════

  /** As pesagens em ordem, da mais antiga à mais nova. */
  function historicoDePeso(estado) {
    var mapa = (estado && estado.peso) || {};
    return Object.keys(mapa).sort().map(function (c) {
      return { chave: c, kg: numero(mapa[c], 0) };
    }).filter(function (x) { return x.kg > 0; });
  }

  /**
   * A tendência entre as duas pontas de uma janela de dias.
   *
   * Compara MÉDIAS das pontas, não pesagens isoladas: o peso oscila até
   * 2 kg num mesmo dia por hidratação e horário, e comparar dois pontos
   * soltos transforma esse ruído em "engordei 800 g".
   */
  function tendenciaDePeso(estado, dias) {
    var h = historicoDePeso(estado);
    if (h.length < 2) return null;

    var janela = dias || 30;
    var limite = somarDias(chaveDia(), -janela);
    var dentro = h.filter(function (x) { return x.chave >= limite; });
    if (dentro.length < 2) dentro = h.slice(-2);

    var lote = Math.max(1, Math.min(3, Math.floor(dentro.length / 2)));
    function media(lista) {
      var soma = 0;
      for (var i = 0; i < lista.length; i++) soma += lista[i].kg;
      return soma / lista.length;
    }
    var inicio = media(dentro.slice(0, lote));
    var fim = media(dentro.slice(-lote));

    return {
      variacao: fim - inicio,
      atual: h[h.length - 1].kg,
      primeiro: dentro[0],
      ultimo: dentro[dentro.length - 1],
      pesagens: dentro.length,
      dias: diasEntre(dentro[0].chave, dentro[dentro.length - 1].chave)
    };
  }

  // ══════════════════════════════════════════════════════════════════════
  //  PLANO DE GOLES — dividir a meta pelo dia
  //
  //  A decisão que define tudo aqui: o plano NÃO é guardado. Ele é
  //  recalculado a cada consulta, a partir de (meta, janela, quanto já foi
  //  bebido, que horas são).
  //
  //  É isso que faz o "agora não" funcionar sem uma linha de código extra:
  //  quem pula um copo não perde o volume — ele reaparece redistribuído
  //  nos copos seguintes, porque o cálculo parte do que FALTA. E quem bebe
  //  a mais vê os próximos encolherem. Um plano gravado precisaria de
  //  estado por dose, remarcação e reconciliação; este não precisa de nada.
  // ══════════════════════════════════════════════════════════════════════

  var MAX_GOLE = 400;        // ml de uma vez: acima disso incomoda e passa direto
  var MIN_GOLE = 150;        // menos que isto não vale uma notificação
  var MIN_INTERVALO = 45;    // minutos entre um copo e outro
  var FOLGA_NOITE = 90;      // minutos antes do fim da janela: ninguém quer acordar à noite
  var MARGEM_INICIAL = 10;   // o primeiro copo não é "daqui a 1 minuto"
  var PESO_MAIOR = 1.15;     // o pico da curva; ver o cálculo de `quantos`
  var PESO_MENOR = 0.85;     // o vale, no fim do dia

  function arredondar50(ml) { return Math.round(ml / 50) * 50; }

  /**
   * Os copos que ainda faltam hoje, com horário e volume.
   *
   * Devolve [] quando não há o que planejar: sem meta, meta já batida, ou
   * a janela do dia já fechou.
   *
   * O volume declina de leve do primeiro ao último (peso 1,15 → 0,85). Não
   * é enfeite: concentrar mais cedo e afinar perto de dormir é o que evita
   * a pessoa ter de escolher entre bater a meta e não acordar de noite.
   */
  function planoDeGoles(estado, agora) {
    var d = agora || new Date();
    var chave = chaveDia(d);
    var alvo = alvoPara((estado && estado.metas) || {}, 'agua', 'dia');
    if (alvo <= 0) return [];

    var bebido = totaisDoDia(((estado && estado.registros) || {})[chave]).agua;
    var restante = alvo - bebido;
    if (restante < MIN_GOLE / 2) return [];      // batida, ou falta um gole ínfimo

    var cfg = (estado && estado.lembrete) || {};
    var abre = minutosDe(cfg.inicio || '08:00');
    var fecha = minutosDe(cfg.fim || '22:00');
    if (fecha <= abre) { abre = 0; fecha = 24 * 60; }     // janela invertida = dia todo

    var agoraMin = d.getHours() * 60 + d.getMinutes();
    var primeiro = Math.max(agoraMin + MARGEM_INICIAL, abre);
    var ultimo = fecha - FOLGA_NOITE;

    // A folga da noite afasta o ÚLTIMO copo da hora de dormir — não é
    // desculpa para desistir do dia. Quem está atrasado e ainda tem tempo
    // antes de a janela fechar recebe uma última chamada, com o volume que
    // falta, em vez de um "o dia acabou" às 21h com 200 ml pendentes.
    if (primeiro > ultimo) {
      if (agoraMin >= fecha) return [];                      // a janela fechou de fato
      ultimo = Math.min(fecha, primeiro);                     // última chamada
      primeiro = ultimo;
    }

    var minutosUteis = Math.max(0, ultimo - primeiro);

    // Quantos copos. O `PESO_MAIOR` entra na conta de propósito: sem ele o
    // primeiro copo — o mais cheio da curva — estoura o teto confortável.
    // Com teto de 400 ml e pico de 1,15, dividir por 400 daria 450 ml.
    var porVolume = Math.ceil((restante * PESO_MAIOR) / MAX_GOLE);
    var porTempo = Math.floor(minutosUteis / MIN_INTERVALO) + 1;
    var quantos = Math.max(1, Math.min(porVolume, porTempo));

    // Se o tempo apertou e cada copo ficaria grande demais, o plano diz a
    // verdade em vez de fingir: os copos ficam maiores e o app avisa.
    var pesos = [];
    var soma = 0;
    for (var i = 0; i < quantos; i++) {
      var p = quantos === 1 ? 1 : PESO_MAIOR - ((PESO_MAIOR - PESO_MENOR) * i / (quantos - 1));
      pesos.push(p);
      soma += p;
    }

    var goles = [];
    var distribuido = 0;
    for (var j = 0; j < quantos; j++) {
      var ml = arredondar50(restante * pesos[j] / soma);
      if (ml < MIN_GOLE) ml = MIN_GOLE;
      distribuido += ml;

      var minuto = quantos === 1
        ? Math.min(ultimo, primeiro + Math.round(minutosUteis / 2))
        : Math.round(primeiro + (minutosUteis * j / (quantos - 1)));

      var quando = new Date(d.getFullYear(), d.getMonth(), d.getDate(),
                            Math.floor(minuto / 60), minuto % 60, 0, 0);

      goles.push({
        id: chave + '#' + j,
        indice: j,
        ml: ml,
        minuto: minuto,
        hora: dois(Math.floor(minuto / 60)) + ':' + dois(minuto % 60),
        ms: quando.getTime(),
        grande: ml > MAX_GOLE            // o tempo apertou; a tela avisa
      });
    }

    // O arredondamento de 50 em 50 sobra ou falta: o ajuste vai no último,
    // que é o mais fácil de mexer sem estragar o ritmo do resto.
    var erro = restante - distribuido;
    if (goles.length && Math.abs(erro) >= 50) {
      var ultimoGole = goles[goles.length - 1];
      ultimoGole.ml = Math.max(MIN_GOLE, arredondar50(ultimoGole.ml + erro));
      ultimoGole.grande = ultimoGole.ml > MAX_GOLE;
    }

    return goles;
  }

  /** O próximo copo, ou null. */
  function proximoGole(estado, agora) {
    var plano = planoDeGoles(estado, agora);
    return plano.length ? plano[0] : null;
  }

  /**
   * Resumo em uma frase, para a tela e para a notificação.
   * Devolve null quando não há nada a dizer.
   */
  function resumoDoPlano(estado, agora) {
    var d = agora || new Date();
    var alvo = alvoPara((estado && estado.metas) || {}, 'agua', 'dia');
    if (alvo <= 0) return null;

    var bebido = totaisDoDia(((estado && estado.registros) || {})[chaveDia(d)]).agua;
    if (bebido >= alvo) return 'Meta batida. Nenhum copo pendente hoje.';

    var plano = planoDeGoles(estado, d);
    if (!plano.length) {
      return 'A janela de hoje fechou — faltaram ' + fmtMl(alvo - bebido) + '.';
    }

    var prox = plano[0];
    var frase = 'Próximo copo às ' + prox.hora + ' · ' + fmtMl(prox.ml);
    if (plano.length > 1) {
      frase += ' · faltam ' + plano.length + ' copos até ' + plano[plano.length - 1].hora;
    }
    if (prox.grande) {
      frase += '. Os copos ficaram grandes porque sobrou pouco tempo.';
    }
    return frase;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  TREINO — o plano do mês
  //
  //  O plano não guarda uma lista de datas. Guarda a REGRA: quais dias da
  //  semana e em que ordem as sessões giram, ancoradas numa data de início.
  //  Qualquer dia — passado, hoje ou de outubro do ano que vem — é derivado
  //  na hora. Isso evita o mês inteiro virar dado morto no disco, e faz
  //  "mudar de ABC para ABCD" ser trocar um campo, não regerar 30 registros.
  // ══════════════════════════════════════════════════════════════════════

  /** Dias inteiros entre duas chaves. `round` porque horário de verão desloca 1 h. */
  function diasEntre(de, ate) {
    return Math.round((deChave(ate).getTime() - deChave(de).getTime()) / 86400000);
  }

  /**
   * Quantos dias de treino existiram no intervalo [de, ate).
   *
   * Feito por aritmética, não caminhando dia a dia: um plano ancorado há
   * dois anos daria 700 voltas de laço a cada quadro de tela.
   */
  function contarDiasDeTreino(diasDaSemana, de, ate) {
    var total = diasEntre(de, ate);
    if (total <= 0 || !diasDaSemana || !diasDaSemana.length) return 0;

    var semanas = Math.floor(total / 7);
    var resto = total % 7;
    var conta = semanas * diasDaSemana.length;

    var inicio = deChave(de).getDay();
    for (var i = 0; i < resto; i++) {
      if (diasDaSemana.indexOf((inicio + i) % 7) !== -1) conta++;
    }
    return conta;
  }

  /**
   * O dia conta como TREINADO?
   *
   * O registro nasce assim que a pessoa anota a primeira carga — ainda no
   * meio do treino, ou até só de olhar a ficha. Sem o `concluido`, digitar
   * "60 kg" já marcaria o dia como feito, inflando adesão e sequência com
   * treino que não aconteceu.
   */
  function treinouEm(estado, chave) {
    var reg = ((estado.treino || {}).feitos || {})[chave];
    return !!(reg && reg.concluido);
  }

  function ehDiaDeTreino(plano, chave) {
    if (!plano || !plano.diasDaSemana || !plano.diasDaSemana.length) return false;
    return plano.diasDaSemana.indexOf(deChave(chave).getDay()) !== -1;
  }

  /** Qual sessão cai neste dia, ou null se for descanso / sem plano. */
  function sessaoDoDia(plano, chave) {
    if (!plano || !plano.sessoes || !plano.sessoes.length) return null;
    if (!ehDiaDeTreino(plano, chave)) return null;
    if (chave < plano.inicio) return null;

    var n = contarDiasDeTreino(plano.diasDaSemana, plano.inicio, chave);
    return plano.sessoes[n % plano.sessoes.length];
  }

  /**
   * A sessão que vale de fato naquele dia.
   *
   * É a da rotação, a menos que a pessoa tenha trocado o treino daquela
   * data ("hoje eu não quero perna"). A troca fica no registro do dia, não
   * no plano — o giro continua o mesmo daí em diante, e uma exceção não
   * reescreve o mês inteiro.
   */
  function sessaoEfetiva(estado, chave) {
    var plano = (estado.treino || {}).plano;
    var padrao = sessaoDoDia(plano, chave);
    if (!padrao) return null;

    var troca = (((estado.treino || {}).feitos || {})[chave] || {}).trocaSessao;
    if (!troca) return padrao;

    var sessoes = plano.sessoes || [];
    for (var i = 0; i < sessoes.length; i++) if (sessoes[i].chave === troca) return sessoes[i];
    return padrao;
  }

  /** Próximo dia de treino a partir de `chave` (inclusive). null se não houver plano. */
  function proximoDiaDeTreino(plano, chave) {
    if (!plano || !plano.diasDaSemana || !plano.diasDaSemana.length) return null;
    var c = chave;
    for (var i = 0; i < 14; i++) {
      if (ehDiaDeTreino(plano, c) && c >= plano.inicio) return c;
      c = somarDias(c, 1);
    }
    return null;
  }

  /** Um plano novo a partir de um modelo da biblioteca. */
  function criarPlano(divisao, opcoes) {
    var o = opcoes || {};
    var sessoes = (divisao.sessoes || []).map(function (s) {
      return {
        chave: s.chave,
        nome: s.nome,
        grupos: (s.grupos || []).slice(),
        exercicios: (s.ex || []).map(function (e) {
          return { id: e[0], series: e[1], reps: e[2] };
        })
      };
    });

    return {
      divisao: divisao.id,
      nome: o.nome || divisao.nome,
      emoji: divisao.emoji || '💪',
      objetivo: o.objetivo || 'hipertrofia',
      diasDaSemana: (o.diasDaSemana || divisao.dias || [1, 3, 5]).slice().sort(),
      inicio: o.inicio || chaveDia(),
      horario: o.horario || '18:00',
      sessoes: sessoes
    };
  }

  /**
   * Reescreve séries e repetições conforme o objetivo.
   *
   * Hipertrofia devolve o modelo como veio: é para ela que os modelos
   * foram escritos. Cardio e prancha ficam de fora — "4-6 repetições de
   * esteira" não quer dizer nada.
   */
  function aplicarObjetivo(plano, objetivo, OBJETIVOS) {
    var alvo = (OBJETIVOS || {})[objetivo];
    if (!plano || !alvo) return plano;
    plano.objetivo = objetivo;
    if (!alvo.reps) return plano;   // hipertrofia: mantém o modelo

    (plano.sessoes || []).forEach(function (s) {
      (s.exercicios || []).forEach(function (e) {
        var r = String(e.reps || '');
        if (/min|s$|máx|cada/.test(r)) return;    // tempo, isometria ou unilateral
        e.reps = alvo.reps;
        e.series = alvo.series;
      });
    });
    return plano;
  }

  /** O mês inteiro derivado da regra: cada dia com sua sessão e situação. */
  function calendarioDoMes(estado, mesChave) {
    var treino = estado.treino || {};
    var plano = treino.plano;
    var feitos = treino.feitos || {};
    var hoje = chaveDia();

    var partes = String(mesChave).split('-');
    var ano = +partes[0], mes = +partes[1];
    var quantos = new Date(ano, mes, 0).getDate();

    var dias = [];
    for (var d = 1; d <= quantos; d++) {
      var chave = ano + '-' + dois(mes) + '-' + dois(d);
      var sessao = sessaoEfetiva(estado, chave);
      var reg = feitos[chave] || null;
      var feito = (reg && reg.concluido) ? reg : null;
      dias.push({
        chave: chave,
        dia: d,
        semana: deChave(chave).getDay(),
        sessao: sessao,
        registro: reg,
        feito: feito,
        hoje: chave === hoje,
        futuro: chave > hoje,
        // perdido = era dia de treino, já passou, e não foi feito
        perdido: !!sessao && !feito && chave < hoje
      });
    }
    return dias;
  }

  /** Previstos × feitos num intervalo de chaves. */
  function adesao(estado, chaves) {
    var treino = estado.treino || {};
    var plano = treino.plano;
    var feitos = treino.feitos || {};
    var hoje = chaveDia();
    var previstos = 0, realizados = 0, previstosAteHoje = 0;

    for (var i = 0; i < chaves.length; i++) {
      var c = chaves[i];
      if (sessaoDoDia(plano, c)) {
        previstos++;
        if (c <= hoje) previstosAteHoje++;
      }
      if (feitos[c] && feitos[c].concluido) realizados++;
    }

    return {
      previstos: previstos,
      previstosAteHoje: previstosAteHoje,
      feitos: realizados,
      pct: previstos > 0 ? realizados / previstos : 0,
      emDia: realizados >= previstosAteHoje
    };
  }

  function adesaoDaSemana(estado, chave) { return adesao(estado, diasDaSemana(chave || chaveDia())); }

  function adesaoDoMes(estado, mesChave) {
    return adesao(estado, calendarioDoMes(estado, mesChave).map(function (d) { return d.chave; }));
  }

  /**
   * Dias de treino seguidos cumpridos, contando para trás.
   *
   * Só conta dia PREVISTO: descanso não quebra sequência (é parte do
   * plano), mas dia previsto e não feito quebra. Hoje só entra se já foi
   * feito — treino do fim da tarde não pode zerar a conta de manhã.
   */
  function sequenciaDeTreino(estado, hojeChave) {
    var treino = estado.treino || {};
    var plano = treino.plano;
    var feitos = treino.feitos || {};
    if (!plano || !plano.sessoes || !plano.sessoes.length) return 0;

    var chave = hojeChave || chaveDia();
    var conta = 0;
    var teto = 400;

    while (teto-- > 0 && chave >= plano.inicio) {
      if (sessaoDoDia(plano, chave)) {
        if (feitos[chave] && feitos[chave].concluido) conta++;
        else if (chave !== (hojeChave || chaveDia())) break;   // faltou num dia passado
      }
      chave = somarDias(chave, -1);
    }
    return conta;
  }

  /** A última carga registrada num exercício, para o app já vir preenchido. */
  function ultimaCarga(estado, exId) {
    var feitos = (estado.treino || {}).feitos || {};
    var chaves = Object.keys(feitos).sort().reverse();
    for (var i = 0; i < chaves.length; i++) {
      var cargas = feitos[chaves[i]].cargas || {};
      if (cargas[exId] !== undefined && numero(cargas[exId], 0) > 0) {
        return { carga: numero(cargas[exId], 0), quando: chaves[i] };
      }
    }
    return null;
  }

  /** Histórico de carga de um exercício, do mais antigo ao mais novo. */
  function historicoDeCarga(estado, exId) {
    var feitos = (estado.treino || {}).feitos || {};
    var saida = [];
    Object.keys(feitos).sort().forEach(function (c) {
      var v = numero((feitos[c].cargas || {})[exId], 0);
      if (v > 0) saida.push({ chave: c, carga: v });
    });
    return saida;
  }

  // ══════════════════════════════════════════════════════════════════════
  //  MENSAGENS — o que a notificação diz
  //
  //  "Inteligente" aqui quer dizer três coisas concretas:
  //    1. sabe seu nome;
  //    2. sabe o CONTEXTO (quanto falta, se está atrasado, qual é o treino
  //       de hoje, quantos dias de sequência você tem);
  //    3. não repete a mesma frase — mas varia de forma DETERMINÍSTICA,
  //       pelo dia e pela hora, e não por sorteio. Sorteio dentro do núcleo
  //       tornaria a bancada instável, e teste que às vezes passa não serve.
  // ══════════════════════════════════════════════════════════════════════

  function primeiroNome(nome) {
    var n = String(nome || '').trim().split(/\s+/)[0] || '';
    if (!n) return '';
    return n.charAt(0).toUpperCase() + n.slice(1);
  }

  /** Substitui os campos e garante maiúscula no começo quando não há nome. */
  function montarFrase(molde, dados) {
    var texto = String(molde);
    for (var k in dados) {
      if (Object.prototype.hasOwnProperty.call(dados, k)) {
        texto = texto.split('{' + k + '}').join(dados[k]);
      }
    }
    texto = texto.replace(/\s+/g, ' ').trim();
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  /** Índice estável no dia+hora: varia ao longo do tempo, nunca ao acaso. */
  function variante(agora, quantas) {
    if (quantas <= 0) return 0;
    var d = agora || new Date();
    var semente = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate() + d.getHours();
    return semente % quantas;
  }

  var FRASES_AGUA = {
    primeira: [
      '{nome}bora começar o dia com água 💧',
      '{nome}primeiro copo do dia — o resto fica mais fácil 💧',
      '{nome}nada de água ainda hoje. Vamos? 💧'
    ],
    emdia: [
      '{nome}hora de beber água 💧',
      '{nome}um copo agora e você segue no ritmo 💧',
      '{nome}pausa para a água 💧',
      '{nome}bora, mais um copo 💧'
    ],
    atrasado: [
      '{nome}a água está atrasada hoje — faltam {falta} 💧',
      '{nome}ainda faltam {falta} para fechar o dia. Dá tempo 💧',
      '{nome}bora recuperar a água: {falta} restantes 💧'
    ],
    reta: [
      '{nome}falta pouco: {falta} para fechar o dia 💧',
      '{nome}último empurrão — {falta} e a meta é sua 💧',
      '{nome}{falta} para bater a meta de hoje 💧'
    ]
  };

  var FRASES_TREINO = {
    normal: [
      '{nome}não esquece do treino hoje 💪 — {sessao}',
      '{nome}hoje é dia de {sessao} 💪',
      '{nome}o treino de hoje é {sessao}. Bora? 💪',
      '{nome}seu treino está esperando 💪 — {sessao}'
    ],
    sequencia: [
      '{nome}são {seq} treinos seguidos. Não quebra hoje 🔥 — {sessao}',
      '{nome}{seq} em sequência — hoje é {sessao} 🔥',
      '{nome}mantém a sequência de {seq}: hoje é {sessao} 🔥'
    ],
    tarde: [
      '{nome}o dia está acabando e o {sessao} ainda não foi 💪',
      '{nome}última chamada para o treino de hoje: {sessao} 💪',
      '{nome}ainda dá tempo do {sessao} hoje 💪'
    ],
    volta: [
      '{nome}faz um tempo que você não treina. Hoje é {sessao} — começa leve 💪',
      '{nome}bora retomar? Hoje é {sessao} 💪',
      '{nome}o plano continua de pé: hoje é {sessao} 💪'
    ]
  };

  /**
   * O texto do lembrete de água, ou null quando não há nada a dizer
   * (meta já batida — app que avisa depois de pronto vira barulho).
   */
  function mensagemDeAgua(estado, agora) {
    var d = agora || new Date();
    var chave = chaveDia(d);
    var totais = totaisDoDia((estado.registros || {})[chave]);
    var alvo = alvoPara(estado.metas || {}, 'agua', 'dia');
    var nome = primeiroNome((estado.perfil || {}).nome);
    var saudacao = nome ? nome + ', ' : '';

    if (alvo > 0 && totais.agua >= alvo) return null;

    var falta = alvo > 0 ? fmtMl(alvo - totais.agua) : '';
    var grupo;

    if (totais.agua <= 0) {
      grupo = 'primeira';
    } else if (alvo > 0 && (alvo - totais.agua) <= alvo * 0.25) {
      grupo = 'reta';
    } else if (alvo > 0) {
      // Esperado a esta altura do dia, dentro da janela do lembrete.
      var cfg = estado.lembrete || {};
      var inicio = minutosDe(cfg.inicio || '08:00');
      var fim = minutosDe(cfg.fim || '22:00');
      var min = d.getHours() * 60 + d.getMinutes();
      var fracao = fim > inicio ? Math.max(0, Math.min(1, (min - inicio) / (fim - inicio))) : 0.5;
      grupo = totais.agua < alvo * fracao * 0.7 ? 'atrasado' : 'emdia';
    } else {
      grupo = 'emdia';
    }

    var lista = FRASES_AGUA[grupo];
    return montarFrase(lista[variante(d, lista.length)], { nome: saudacao, falta: falta });
  }

  /**
   * O texto do lembrete de treino, ou null quando não cabe lembrete:
   * dia de descanso, sem plano, ou treino já marcado como feito.
   */
  function mensagemDeTreino(estado, agora) {
    var d = agora || new Date();
    var chave = chaveDia(d);
    var treino = estado.treino || {};
    var plano = treino.plano;
    if (!plano) return null;

    var sessao = sessaoEfetiva(estado, chave);
    if (!sessao) return null;                            // descanso
    if (treinouEm(estado, chave)) return null;           // já treinou hoje

    var nome = primeiroNome((estado.perfil || {}).nome);
    var saudacao = nome ? nome + ', ' : '';
    var seq = sequenciaDeTreino(estado, chave);

    // `diasSemTreinar` devolve 999 para quem NUNCA treinou. Dizer "faz um
    // tempo que você não treina" para quem acabou de montar o plano é o
    // app inventando um passado que não existe.
    var parado = diasSemTreinar(estado, chave);
    var jaTreinou = parado < 999;

    var grupo;
    if (d.getHours() >= 20) grupo = 'tarde';
    else if (seq >= 3) grupo = 'sequencia';
    else if (jaTreinou && parado >= 10) grupo = 'volta';
    else grupo = 'normal';

    var lista = FRASES_TREINO[grupo];
    return montarFrase(lista[variante(d, lista.length)], {
      nome: saudacao,
      sessao: sessao.nome,
      seq: seq
    });
  }

  /** Há quantos dias não há registro de treino. 999 se nunca houve. */
  function diasSemTreinar(estado, hojeChave) {
    var feitos = (estado.treino || {}).feitos || {};
    var chaves = Object.keys(feitos).sort();
    if (!chaves.length) return 999;
    return diasEntre(chaves[chaves.length - 1], hojeChave || chaveDia());
  }

  // ══════════════════════════════════════════════════════════════════════
  //  Estado
  // ══════════════════════════════════════════════════════════════════════

  var VERSAO_ESTADO = 1;

  function estadoInicial() {
    return {
      versao: VERSAO_ESTADO,
      perfil: { nome: '', peso: 0, altura: 0, idade: 0, sexo: 'm', atividade: 'leve', objetivo: 'manter' },
      metas: {
        periodo: 'dia',
        principal: 'agua',
        kcal: 2000, prot: 120, carb: 220, gord: 65, agua: 2500,
        personalizadas: []
      },
      garrafa: 500,
      lembrete: { ativo: false, intervaloMin: 60, inicio: '08:00', fim: '22:00', som: true },
      registros: {},
      treino: {
        plano: null,           // null = ainda não montou o treino
        feitos: {},            // 'AAAA-MM-DD' -> {sessao, hora, duracao, nota, cargas:{exId:kg}}
        metaSemanal: 0,        // 0 = usa a frequência do próprio plano
        lembrete: { ativo: false, antecedenciaMin: 0 }
      },
      meusAlimentos: [],
      recentes: [],
      porcoesUsadas: {},       // 'Ovo cozido' -> {qtd, unidade} — a última que você usou
      refeicoesSalvas: [],     // [{id, nome, emoji, itens:[...]}]
      peso: {},                // 'AAAA-MM-DD' -> kg
      backup: { ativo: true, cadaDias: 7, ultimo: '' },
      // A porta de saída do app. Desligada por padrão: ligar é decisão
      // consciente do usuário, com o aviso na tela.
      rede: { codigoBarras: false },
      avisouBateria: false,
      apresentado: false,      // a primeira abertura já foi feita?
      conquistas: [],
      tema: 'escuro',
      fundo: true
    };
  }

  /**
   * Repara um estado vindo do disco: preenche campo que faltou, descarta
   * lixo. Nunca lança — um estado velho ou meio corrompido tem de abrir
   * o app, não travar na tela branca.
   */
  function migrar(bruto) {
    var padrao = estadoInicial();
    if (!bruto || typeof bruto !== 'object') return padrao;

    var e = padrao;
    if (bruto.perfil && typeof bruto.perfil === 'object') {
      for (var kp in padrao.perfil) {
        if (Object.prototype.hasOwnProperty.call(bruto.perfil, kp)) e.perfil[kp] = bruto.perfil[kp];
      }
    }
    if (bruto.metas && typeof bruto.metas === 'object') {
      for (var km in padrao.metas) {
        if (Object.prototype.hasOwnProperty.call(bruto.metas, km)) e.metas[km] = bruto.metas[km];
      }
      if (!Array.isArray(e.metas.personalizadas)) e.metas.personalizadas = [];
      if (e.metas.periodo !== 'semana') e.metas.periodo = 'dia';
    }
    if (bruto.lembrete && typeof bruto.lembrete === 'object') {
      for (var kl in padrao.lembrete) {
        if (Object.prototype.hasOwnProperty.call(bruto.lembrete, kl)) e.lembrete[kl] = bruto.lembrete[kl];
      }
    }
    // `typeof [] === 'object'` — sem a checagem de Array, um registro
    // corrompido em lista entraria como mapa de dias e produziria chaves
    // "0", "1", "2" no lugar de datas.
    if (bruto.registros && typeof bruto.registros === 'object' && !Array.isArray(bruto.registros)) {
      e.registros = {};
      for (var chave in bruto.registros) {
        if (!Object.prototype.hasOwnProperty.call(bruto.registros, chave)) continue;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(chave)) continue;      // só chave de data entra
        var dia = bruto.registros[chave];
        if (!dia || typeof dia !== 'object' || Array.isArray(dia)) continue;
        e.registros[chave] = {
          refeicoes: Array.isArray(dia.refeicoes) ? dia.refeicoes : [],
          agua: Array.isArray(dia.agua) ? dia.agua : [],
          personalizadas: (dia.personalizadas && typeof dia.personalizadas === 'object' && !Array.isArray(dia.personalizadas))
            ? dia.personalizadas : {}
        };
      }
    }
    if (bruto.treino && typeof bruto.treino === 'object' && !Array.isArray(bruto.treino)) {
      var t = bruto.treino;
      e.treino.plano = (t.plano && typeof t.plano === 'object' && !Array.isArray(t.plano)) ? t.plano : null;

      // Plano sem sessão ou sem dia da semana não é plano: é um objeto que
      // faria `sessaoDoDia` devolver lixo em toda tela do app.
      if (e.treino.plano) {
        if (!Array.isArray(e.treino.plano.sessoes)) e.treino.plano.sessoes = [];
        if (!Array.isArray(e.treino.plano.diasDaSemana)) e.treino.plano.diasDaSemana = [];
        e.treino.plano.diasDaSemana = e.treino.plano.diasDaSemana
          .map(function (d) { return numero(d, -1); })
          .filter(function (d) { return d >= 0 && d <= 6; });
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.treino.plano.inicio))) {
          e.treino.plano.inicio = chaveDia();
        }
      }

      if (t.feitos && typeof t.feitos === 'object' && !Array.isArray(t.feitos)) {
        e.treino.feitos = {};
        for (var ct in t.feitos) {
          if (!Object.prototype.hasOwnProperty.call(t.feitos, ct)) continue;
          if (!/^\d{4}-\d{2}-\d{2}$/.test(ct)) continue;
          var reg = t.feitos[ct];
          if (!reg || typeof reg !== 'object' || Array.isArray(reg)) continue;
          e.treino.feitos[ct] = {
            sessao: reg.sessao || '',
            concluido: !!reg.concluido,
            hora: reg.hora || '',
            duracao: numero(reg.duracao, 0),
            nota: String(reg.nota || ''),
            cargas: (reg.cargas && typeof reg.cargas === 'object' && !Array.isArray(reg.cargas)) ? reg.cargas : {}
          };
        }
      }
      e.treino.metaSemanal = numero(t.metaSemanal, 0);
      if (t.lembrete && typeof t.lembrete === 'object') {
        e.treino.lembrete.ativo = !!t.lembrete.ativo;
        e.treino.lembrete.antecedenciaMin = numero(t.lembrete.antecedenciaMin, 0);
      }
    }
    if (Array.isArray(bruto.meusAlimentos)) e.meusAlimentos = bruto.meusAlimentos;
    if (Array.isArray(bruto.refeicoesSalvas)) {
      e.refeicoesSalvas = bruto.refeicoesSalvas.filter(function (r) {
        return r && typeof r === 'object' && Array.isArray(r.itens);
      });
    }
    if (bruto.porcoesUsadas && typeof bruto.porcoesUsadas === 'object' && !Array.isArray(bruto.porcoesUsadas)) {
      e.porcoesUsadas = bruto.porcoesUsadas;
    }
    if (bruto.peso && typeof bruto.peso === 'object' && !Array.isArray(bruto.peso)) {
      e.peso = {};
      for (var cp in bruto.peso) {
        if (!Object.prototype.hasOwnProperty.call(bruto.peso, cp)) continue;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cp)) continue;
        var kg = numero(bruto.peso[cp], 0);
        if (kg > 0 && kg < 500) e.peso[cp] = kg;      // fora disso é dado corrompido
      }
    }
    if (Array.isArray(bruto.recentes)) e.recentes = bruto.recentes;
    if (Array.isArray(bruto.conquistas)) e.conquistas = bruto.conquistas;
    if (numero(bruto.garrafa, 0) > 0) e.garrafa = numero(bruto.garrafa, 500);
    if (bruto.tema === 'claro' || bruto.tema === 'escuro') e.tema = bruto.tema;
    if (bruto.backup && typeof bruto.backup === 'object' && !Array.isArray(bruto.backup)) {
      e.backup.ativo = bruto.backup.ativo !== false;
      e.backup.cadaDias = Math.max(1, numero(bruto.backup.cadaDias, 7));
      e.backup.ultimo = /^\d{4}-\d{2}-\d{2}$/.test(String(bruto.backup.ultimo)) ? bruto.backup.ultimo : '';
    }
    if (bruto.rede && typeof bruto.rede === 'object') e.rede.codigoBarras = !!bruto.rede.codigoBarras;
    if (typeof bruto.avisouBateria === 'boolean') e.avisouBateria = bruto.avisouBateria;
    if (typeof bruto.apresentado === 'boolean') e.apresentado = bruto.apresentado;
    if (typeof bruto.fundo === 'boolean') e.fundo = bruto.fundo;
    e.versao = VERSAO_ESTADO;
    return e;
  }

  // ══════════════════════════════════════════════════════════════════════

  return {
    // texto e número
    normalizar: normalizar, numero: numero, fmt: fmt, fmtMl: fmtMl, plural: plural,
    // datas
    chaveDia: chaveDia, deChave: deChave, somarDias: somarDias,
    diasDaSemana: diasDaSemana, rotuloDia: rotuloDia, minutosDe: minutosDe,
    // alimentos
    buscar: buscar, frequenciaDeUso: frequenciaDeUso, expandirApelido: expandirApelido,
    APELIDOS: APELIDOS, unidadeBase: unidadeBase, unidadesDe: unidadesDe,
    porcaoEmGramas: porcaoEmGramas, nutrientes: nutrientes,
    // totais e metas
    zerado: zerado, totaisDoDia: totaisDoDia, totaisDoPeriodo: totaisDoPeriodo,
    METAS_FIXAS: METAS_FIXAS, alvoPara: alvoPara, progresso: progresso,
    painelDeMetas: painelDeMetas, diaPerfeito: diaPerfeito,
    // relatorio
    diasDoMes: diasDoMes, temRegistro: temRegistro, relatorio: relatorio,
    relatorioDaSemana: relatorioDaSemana, relatorioDoMes: relatorioDoMes,
    periodoAnterior: periodoAnterior, comparar: comparar, observacoes: observacoes,
    // peso
    historicoDePeso: historicoDePeso, tendenciaDePeso: tendenciaDePeso,
    // água
    garrafas: garrafas,
    MAX_GOLE: MAX_GOLE, MIN_GOLE: MIN_GOLE, FOLGA_NOITE: FOLGA_NOITE,
    planoDeGoles: planoDeGoles, proximoGole: proximoGole, resumoDoPlano: resumoDoPlano,
    // calculadora
    gastoEstimado: gastoEstimado, aguaSugerida: aguaSugerida, macrosDe: macrosDe,
    FATOR_ATIVIDADE: FATOR_ATIVIDADE, PRESETS_MACRO: PRESETS_MACRO,
    // sequência e conquistas
    bateuPrincipal: bateuPrincipal, sequencia: sequencia, melhorSequencia: melhorSequencia,
    CONQUISTAS: CONQUISTAS, conquistasMerecidas: conquistasMerecidas, conquistaPorId: conquistaPorId,
    // treino
    diasEntre: diasEntre, contarDiasDeTreino: contarDiasDeTreino,
    treinouEm: treinouEm, ehDiaDeTreino: ehDiaDeTreino, sessaoDoDia: sessaoDoDia,
    sessaoEfetiva: sessaoEfetiva, proximoDiaDeTreino: proximoDiaDeTreino,
    criarPlano: criarPlano, aplicarObjetivo: aplicarObjetivo,
    calendarioDoMes: calendarioDoMes, adesao: adesao,
    adesaoDaSemana: adesaoDaSemana, adesaoDoMes: adesaoDoMes,
    sequenciaDeTreino: sequenciaDeTreino, diasSemTreinar: diasSemTreinar,
    ultimaCarga: ultimaCarga, historicoDeCarga: historicoDeCarga,
    // mensagens
    primeiroNome: primeiroNome, montarFrase: montarFrase, variante: variante,
    mensagemDeAgua: mensagemDeAgua, mensagemDeTreino: mensagemDeTreino,
    // lembrete
    proximoLembrete: proximoLembrete,
    // estado
    VERSAO_ESTADO: VERSAO_ESTADO, estadoInicial: estadoInicial, migrar: migrar
  };
});
