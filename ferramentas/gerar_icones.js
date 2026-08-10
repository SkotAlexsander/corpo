/* Gerador de ícones do Prato — PNG escrito na unha, só com `zlib` do Node.
 *
 * Por que não um .png solto no repo: ícone é o rosto do app na tela de
 * início. Gerado por código, ele é reprodutível, versionável em diff e
 * muda junto com a paleta. Nenhuma dependência, nenhum binário opaco.
 *
 * Uso:  node ferramentas/gerar_icones.js
 */
'use strict';

var zlib = require('zlib');
var fs = require('fs');
var path = require('path');

// ─── PNG ────────────────────────────────────────────────────────────────

var TABELA_CRC = (function () {
  var t = new Int32Array(256);
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  var c = 0xffffffff;
  for (var i = 0; i < buf.length; i++) c = TABELA_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pedaco(tipo, dados) {
  var tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length, 0);
  var corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  var crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo), 0);
  return Buffer.concat([tam, corpo, crc]);
}

function png(largura, altura, rgba) {
  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8;    // 8 bits por canal
  ihdr[9] = 6;    // RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  // cada linha leva um byte de filtro (0 = nenhum) na frente
  var linhas = Buffer.alloc(altura * (1 + largura * 4));
  for (var y = 0; y < altura; y++) {
    var destino = y * (1 + largura * 4);
    linhas[destino] = 0;
    rgba.copy(linhas, destino + 1, y * largura * 4, (y + 1) * largura * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pedaco('IHDR', ihdr),
    pedaco('IDAT', zlib.deflateSync(linhas, { level: 9 })),
    pedaco('IEND', Buffer.alloc(0))
  ]);
}

// ─── Desenho ────────────────────────────────────────────────────────────

function misturar(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
}

/**
 * Gota d'água = círculo ∪ triângulo tangente. Os pontos de tangência
 * saem da geometria (não do olho), então a emenda é lisa:
 * para um ponto a distância d acima do centro, tangência em
 * x = ±r·√(d²−r²)/d,  y = −r²/d.
 */
function dentroDaGota(x, y, cx, cy, r) {
  var dx = x - cx, dy = y - cy;
  if (dx * dx + dy * dy <= r * r) return true;

  var d = 2.05 * r;
  var apiceY = cy - d;
  var tx = r * Math.sqrt(d * d - r * r) / d;
  var ty = cy - (r * r) / d;

  return dentroDoTriangulo(x, y, cx, apiceY, cx + tx, ty, cx - tx, ty);
}

function dentroDoTriangulo(px, py, ax, ay, bx, by, cx2, cy2) {
  function lado(x1, y1, x2, y2) { return (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2); }
  var d1 = lado(ax, ay, bx, by);
  var d2 = lado(bx, by, cx2, cy2);
  var d3 = lado(cx2, cy2, ax, ay);
  var neg = (d1 < 0) || (d2 < 0) || (d3 < 0);
  var pos = (d1 > 0) || (d2 > 0) || (d3 > 0);
  return !(neg && pos);
}

function dentroDoQuadradoArredondado(x, y, lado, raio, margem) {
  var min = margem, max = lado - margem;
  if (x < min || y < min || x > max || y > max) return false;
  var cantos = [[min + raio, min + raio], [max - raio, min + raio], [min + raio, max - raio], [max - raio, max - raio]];
  for (var i = 0; i < 4; i++) {
    var cx = cantos[i][0], cy = cantos[i][1];
    var foraX = (i % 2 === 0) ? x < cx : x > cx;
    var foraY = (i < 2) ? y < cy : y > cy;
    if (foraX && foraY) {
      var dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > raio * raio) return false;
    }
  }
  return true;
}

/**
 * `preenchimento` de 0 a 1 = quanto da moldura é "casca" antes do desenho.
 * O ícone maskable precisa de 20% de folga em volta porque o Android
 * recorta a forma que quiser (círculo, squircle, gota).
 */
function desenhar(lado, folga) {
  var amostras = 3;                     // 3×3 por pixel = borda sem serrilha
  var rgba = Buffer.alloc(lado * lado * 4);

  var margem = Math.round(lado * folga);
  var raioCanto = Math.round((lado - margem * 2) * 0.235);

  var util = lado - margem * 2;
  var gotaR = util * 0.208;
  var gotaCx = lado / 2;
  var gotaCy = margem + util * 0.60;

  var pratoR = util * 0.398;
  var pratoY = margem + util * 0.545;

  var FUNDO_A = [11, 23, 42];
  var FUNDO_B = [26, 51, 89];
  var AGUA_A  = [125, 218, 255];
  var AGUA_B  = [30, 155, 226];
  var PRATO   = [233, 242, 252];

  for (var y = 0; y < lado; y++) {
    for (var x = 0; x < lado; x++) {
      var somaR = 0, somaG = 0, somaB = 0, somaA = 0;

      for (var sy = 0; sy < amostras; sy++) {
        for (var sx = 0; sx < amostras; sx++) {
          var px = x + (sx + 0.5) / amostras;
          var py = y + (sy + 0.5) / amostras;

          if (!dentroDoQuadradoArredondado(px, py, lado, raioCanto, margem)) continue;

          // fundo em degradê diagonal
          var t = ((px / lado) * 0.45 + (py / lado) * 0.55);
          var cor = misturar(FUNDO_A, FUNDO_B, t);
          var alfa = 255;

          // anel do prato
          var dPrato = Math.sqrt(Math.pow(px - lado / 2, 2) + Math.pow(py - pratoY, 2));
          var espessura = util * 0.035;
          if (Math.abs(dPrato - pratoR) < espessura) {
            cor = PRATO;
          }

          // gota por cima
          if (dentroDaGota(px, py, gotaCx, gotaCy, gotaR)) {
            var tg = (py - (gotaCy - gotaR * 2.05)) / (gotaR * 3.05);
            cor = misturar(AGUA_A, AGUA_B, Math.max(0, Math.min(1, tg)));
          }

          somaR += cor[0]; somaG += cor[1]; somaB += cor[2]; somaA += alfa;
        }
      }

      var total = amostras * amostras;
      var i = (y * lado + x) * 4;
      var a = somaA / total;
      if (a > 0) {
        // as cores acumuladas já vêm só dos sub-pixels opacos
        var opacos = somaA / 255;
        rgba[i]     = Math.round(somaR / opacos);
        rgba[i + 1] = Math.round(somaG / opacos);
        rgba[i + 2] = Math.round(somaB / opacos);
      }
      rgba[i + 3] = Math.round(a);
    }
  }
  return rgba;
}

// ─── Saída ──────────────────────────────────────────────────────────────

var destino = path.join(__dirname, '..', 'icones');
if (!fs.existsSync(destino)) fs.mkdirSync(destino, { recursive: true });

var pedidos = [
  { arquivo: 'icone-192.png', lado: 192, folga: 0.00 },
  { arquivo: 'icone-512.png', lado: 512, folga: 0.00 },
  { arquivo: 'icone-maskable-512.png', lado: 512, folga: 0.11 }
];

pedidos.forEach(function (p) {
  var dados = png(p.lado, p.lado, desenhar(p.lado, p.folga));
  var caminho = path.join(destino, p.arquivo);
  fs.writeFileSync(caminho, dados);
  console.log('  ' + p.arquivo + '  ' + p.lado + '×' + p.lado + '  ' + (dados.length / 1024).toFixed(1) + ' kB');
});

console.log('\nÍcones gerados em ' + destino);
