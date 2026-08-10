/* Gera os ícones do launcher a partir do mesmo desenho do ícone web.
 *
 *   node ferramentas/gerar_icones_android.js
 *
 * Reaproveita o desenho de `gerar_icones.js` — mesmo rosto no navegador e
 * na tela de início. Densidades do Android: mdpi 48 … xxxhdpi 192.
 */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');

var DENSIDADES = [
  { pasta: 'mipmap-mdpi',    lado: 48 },
  { pasta: 'mipmap-hdpi',    lado: 72 },
  { pasta: 'mipmap-xhdpi',   lado: 96 },
  { pasta: 'mipmap-xxhdpi',  lado: 144 },
  { pasta: 'mipmap-xxxhdpi', lado: 192 }
];

// O gerador web é um script, não um módulo. Rodá-lo por fora seria montar
// um processo por densidade; em vez disso, lê-se o arquivo e usa-se a
// mesma função de desenho num contexto próprio.
var fonte = fs.readFileSync(path.join(__dirname, 'gerar_icones.js'), 'utf8');
var corpo = fonte.slice(0, fonte.indexOf('// ─── Saída'));
var modulo = { exports: {} };
new Function('module', 'exports', 'require', '__dirname',
             corpo + '\nmodule.exports = { png: png, desenhar: desenhar };')
    (modulo, modulo.exports, require, __dirname);

var res = path.join(__dirname, '..', 'android', 'projeto', 'app', 'src', 'main', 'res');

DENSIDADES.forEach(function (d) {
  var pasta = path.join(res, d.pasta);
  if (!fs.existsSync(pasta)) fs.mkdirSync(pasta, { recursive: true });
  var dados = modulo.exports.png(d.lado, d.lado, modulo.exports.desenhar(d.lado, 0));
  fs.writeFileSync(path.join(pasta, 'ic_launcher.png'), dados);
  console.log('  ' + d.pasta + '/ic_launcher.png  ' + d.lado + '×' + d.lado);
});

console.log('\nÍcones do launcher gerados.');
