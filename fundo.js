/* Prato — fundo vivo
 *
 * A tela é um copo. O nível que sobe atrás do conteúdo É o seu progresso
 * de água do dia — o fundo não é enfeite solto, é a informação de novo,
 * em outra linguagem. Bolhas sobem dentro da parte cheia.
 *
 * Cuidados que valem mais que o efeito:
 *   · `prefers-reduced-motion` → desenha um quadro e para.
 *   · aba escondida → cancela o laço (celular no bolso não gasta bateria).
 *   · resolução limitada a 1.5× — é decorativo e desfocado, não precisa de retina.
 *   · o app funciona inteiro com isto desligado.
 */
(function (raiz) {
  'use strict';

  var LIMITE_DPR = 1.5;
  var ALTURA_MAX = 0.46;      // a água nunca passa de 46% da tela

  var tela = null, ctx = null;
  var largura = 0, altura = 0, dpr = 1;
  var laco = 0, tempo = 0;
  var ligado = true, pausado = false;

  var nivelAlvo = 0, nivelSuave = 0;
  var corBase = { r: 56, g: 189, b: 248 };
  var bolhas = [];
  var poucoMovimento = false;

  // ── util ────────────────────────────────────────────────────────────

  function lerCor(nome, alternativa) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
      return hexParaRgb(v) || alternativa;
    } catch (e) { return alternativa; }
  }

  function hexParaRgb(hex) {
    if (!hex) return null;
    var h = hex.replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }

  function rgba(c, a) { return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')'; }

  // ── dimensionamento ─────────────────────────────────────────────────

  function medir() {
    if (!tela) return;
    dpr = Math.min(window.devicePixelRatio || 1, LIMITE_DPR);
    largura = window.innerWidth;
    altura = window.innerHeight;
    tela.width = Math.max(1, Math.round(largura * dpr));
    tela.height = Math.max(1, Math.round(altura * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    semearBolhas();
  }

  function semearBolhas() {
    var quantas = Math.round(Math.min(22, Math.max(8, largura / 46)));
    bolhas = [];
    for (var i = 0; i < quantas; i++) bolhas.push(novaBolha(true));
  }

  function novaBolha(espalhada) {
    return {
      x: Math.random() * largura,
      y: espalhada ? Math.random() : 0,          // 0..1 dentro da faixa cheia
      r: 1.4 + Math.random() * 3.4,
      v: 0.0012 + Math.random() * 0.0032,
      balanco: Math.random() * Math.PI * 2,
      amp: 4 + Math.random() * 11
    };
  }

  // ── desenho ─────────────────────────────────────────────────────────

  function ondaEm(x, base, t) {
    return base
      + Math.sin(x * 0.0125 + t * 0.9) * 7
      + Math.sin(x * 0.0271 - t * 1.35) * 3.6
      + Math.sin(x * 0.0061 + t * 0.55) * 5;
  }

  function desenhar() {
    ctx.clearRect(0, 0, largura, altura);
    if (!ligado || nivelSuave <= 0.0005) return;

    var faixa = Math.min(nivelSuave, 1.35) * ALTURA_MAX;
    var base = altura - (altura * faixa);
    var t = tempo;

    // duas lâminas com defasagem dão sensação de volume
    var laminas = [
      { desloc: 0,    alfa: 0.10, fase: 0 },
      { desloc: 11,   alfa: 0.17, fase: 1.9 }
    ];

    for (var l = 0; l < laminas.length; l++) {
      var lam = laminas[l];
      ctx.beginPath();
      ctx.moveTo(0, altura);
      var passo = largura > 700 ? 12 : 8;
      for (var x = 0; x <= largura; x += passo) {
        ctx.lineTo(x, ondaEm(x, base + lam.desloc, t + lam.fase));
      }
      ctx.lineTo(largura, altura);
      ctx.closePath();

      var grad = ctx.createLinearGradient(0, base - 20, 0, altura);
      grad.addColorStop(0, rgba(corBase, lam.alfa * 1.5));
      grad.addColorStop(1, rgba(corBase, lam.alfa * 0.42));
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // linha d'água — o detalhe que faz parecer líquido
    ctx.beginPath();
    for (var x2 = 0; x2 <= largura; x2 += 8) {
      var y = ondaEm(x2, base, t);
      if (x2 === 0) ctx.moveTo(x2, y); else ctx.lineTo(x2, y);
    }
    ctx.strokeStyle = rgba(corBase, 0.34);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // bolhas, só dentro da água
    var alturaCheia = altura - base;
    for (var b = 0; b < bolhas.length; b++) {
      var bo = bolhas[b];
      var by = altura - (bo.y * alturaCheia);
      var bx = bo.x + Math.sin(bo.balanco + t * 1.7) * bo.amp;
      var topo = ondaEm(bx, base, t);
      if (by < topo + bo.r) continue;

      ctx.beginPath();
      ctx.arc(bx, by, bo.r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(corBase, 0.16 + (1 - bo.y) * 0.1);
      ctx.fill();
    }
  }

  function passo(agora) {
    laco = requestAnimationFrame(passo);
    tempo = (agora || 0) / 1000;

    nivelSuave += (nivelAlvo - nivelSuave) * 0.045;

    for (var i = 0; i < bolhas.length; i++) {
      bolhas[i].y += bolhas[i].v;
      if (bolhas[i].y > 1) {
        bolhas[i] = novaBolha(false);
        bolhas[i].y = 0;
      }
    }
    desenhar();
  }

  function tocar() {
    if (laco || pausado || poucoMovimento || !ligado) return;
    laco = requestAnimationFrame(passo);
  }

  function pararLaco() {
    if (laco) { cancelAnimationFrame(laco); laco = 0; }
  }

  // ── API ─────────────────────────────────────────────────────────────

  function iniciar(elemento) {
    tela = elemento;
    if (!tela || !tela.getContext) return false;
    ctx = tela.getContext('2d');
    if (!ctx) return false;

    try {
      poucoMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { poucoMovimento = false; }

    atualizarCor();
    medir();

    var esperando = 0;
    window.addEventListener('resize', function () {
      clearTimeout(esperando);
      esperando = setTimeout(function () { medir(); if (poucoMovimento) desenhar(); }, 140);
    });

    document.addEventListener('visibilitychange', function () {
      pausado = document.hidden;
      if (pausado) pararLaco(); else tocar();
    });

    if (poucoMovimento) { nivelSuave = nivelAlvo; desenhar(); }
    else tocar();
    return true;
  }

  /** `pct` de 0 a 1 (pode passar de 1 quando o dia excedeu a meta). */
  function definirNivel(pct) {
    nivelAlvo = Math.max(0, Math.min(1.35, Number(pct) || 0));
    if (poucoMovimento) { nivelSuave = nivelAlvo; desenhar(); }
  }

  /** Relê a cor dos tokens — chamar ao trocar de tema. */
  function atualizarCor() {
    corBase = lerCor('--agua', { r: 56, g: 189, b: 248 });
    if (poucoMovimento && ctx) desenhar();
  }

  function ligar(sim) {
    ligado = !!sim;
    if (!ligado) { pararLaco(); if (ctx) ctx.clearRect(0, 0, largura, altura); }
    else if (poucoMovimento) desenhar();
    else tocar();
  }

  // ── Confete da celebração ───────────────────────────────────────────

  var festaLaco = 0;

  /**
   * Chuva curta de confete. Roda no canvas da festa, morre sozinha e
   * limpa o laço — não fica girando atrás do cartão de parabéns.
   */
  function festejar(telaFesta, cores) {
    if (!telaFesta || !telaFesta.getContext) return;
    if (festaLaco) { cancelAnimationFrame(festaLaco); festaLaco = 0; }

    var c = telaFesta.getContext('2d');
    if (!c) return;

    var d = Math.min(window.devicePixelRatio || 1, 2);
    var l = telaFesta.clientWidth || window.innerWidth;
    var a = telaFesta.clientHeight || window.innerHeight;
    telaFesta.width = Math.round(l * d);
    telaFesta.height = Math.round(a * d);
    c.setTransform(d, 0, 0, d, 0, 0);

    if (poucoMovimento) { c.clearRect(0, 0, l, a); return; }

    var paleta = cores && cores.length ? cores : ['#38bdf8', '#fb923c', '#f472b6', '#fbbf24', '#4ade80', '#a78bfa'];
    var pedacos = [];
    var quantos = Math.round(Math.min(140, Math.max(60, l / 4)));

    for (var i = 0; i < quantos; i++) {
      pedacos.push({
        x: Math.random() * l,
        y: -20 - Math.random() * a * 0.5,
        larg: 5 + Math.random() * 7,
        alt: 8 + Math.random() * 10,
        vy: 1.9 + Math.random() * 3.4,
        vx: -1.3 + Math.random() * 2.6,
        giro: Math.random() * Math.PI * 2,
        vgiro: -0.14 + Math.random() * 0.28,
        cor: paleta[Math.floor(Math.random() * paleta.length)]
      });
    }

    var quadros = 0;
    function anima() {
      quadros++;
      c.clearRect(0, 0, l, a);
      var vivos = 0;

      for (var j = 0; j < pedacos.length; j++) {
        var p = pedacos[j];
        p.y += p.vy;
        p.x += p.vx;
        p.vy += 0.035;
        p.giro += p.vgiro;
        if (p.y < a + 30) vivos++;

        var some = quadros > 150 ? Math.max(0, 1 - (quadros - 150) / 50) : 1;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.giro);
        c.globalAlpha = some;
        c.fillStyle = p.cor;
        c.fillRect(-p.larg / 2, -p.alt / 2, p.larg, p.alt * Math.abs(Math.cos(p.giro)));
        c.restore();
      }

      if (vivos > 0 && quadros < 210) festaLaco = requestAnimationFrame(anima);
      else { c.clearRect(0, 0, l, a); festaLaco = 0; }
    }
    festaLaco = requestAnimationFrame(anima);
  }

  function pararFesta() {
    if (festaLaco) { cancelAnimationFrame(festaLaco); festaLaco = 0; }
  }

  raiz.Fundo = {
    iniciar: iniciar,
    definirNivel: definirNivel,
    atualizarCor: atualizarCor,
    ligar: ligar,
    festejar: festejar,
    pararFesta: pararFesta
  };
})(typeof self !== 'undefined' ? self : this);
