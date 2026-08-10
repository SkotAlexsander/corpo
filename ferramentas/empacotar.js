/* Prato — monta a pasta pronta na Área de Trabalho
 *
 *   node ferramentas/empacotar.js
 *
 * Copia só o que o app precisa para rodar (sem testes, sem capturas, sem
 * ferramentas de desenvolvimento), acrescenta o servidor, o atalho .bat e
 * as instruções de instalação no celular.
 */
'use strict';

var fs = require('fs');
var path = require('path');
var os = require('os');

var RAIZ = path.resolve(__dirname, '..');

// A Área de Trabalho pode estar no OneDrive. Tenta as duas.
function acharAreaDeTrabalho() {
  var perfil = process.env.USERPROFILE || os.homedir();
  var candidatos = [
    process.env.OneDrive ? path.join(process.env.OneDrive, 'Desktop') : null,
    process.env.OneDrive ? path.join(process.env.OneDrive, 'Área de Trabalho') : null,
    path.join(perfil, 'OneDrive', 'Desktop'),
    path.join(perfil, 'Desktop'),
    path.join(perfil, 'Área de Trabalho')
  ].filter(Boolean);

  for (var i = 0; i < candidatos.length; i++) {
    if (fs.existsSync(candidatos[i])) return candidatos[i];
  }
  return null;
}

var ARQUIVOS_APP = [
  'index.html', 'style.css', 'app.js', 'nucleo.js', 'alimentos.js', 'treinos.js', 'fundo.js',
  'sw.js', 'manifest.webmanifest',
  'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-maskable-512.png'
];

function copiar(de, para) {
  var pasta = path.dirname(para);
  if (!fs.existsSync(pasta)) fs.mkdirSync(pasta, { recursive: true });
  fs.copyFileSync(de, para);
}

var areaTrabalho = acharAreaDeTrabalho();
if (!areaTrabalho) {
  console.error('\n  Não achei a Área de Trabalho. Copie a pasta à mão.\n');
  process.exit(1);
}

var destino = path.join(areaTrabalho, 'Prato - app de alimentacao');
if (!fs.existsSync(destino)) fs.mkdirSync(destino, { recursive: true });

console.log('\n  Montando em: ' + destino + '\n');

ARQUIVOS_APP.forEach(function (rel) {
  var origem = path.join(RAIZ, rel);
  if (!fs.existsSync(origem)) {
    console.error('  FALTA: ' + rel);
    process.exitCode = 1;
    return;
  }
  copiar(origem, path.join(destino, rel));
  console.log('  ✓ ' + rel);
});

// servidor + atalho
copiar(path.join(RAIZ, 'ferramentas', 'servir.js'), path.join(destino, 'servir.js'));
console.log('  ✓ servir.js');

// O .js do servidor sobe um nível quando fica solto na pasta: ajusta a raiz.
var servidor = fs.readFileSync(path.join(destino, 'servir.js'), 'utf8')
  .replace("path.resolve(__dirname, '..')", '__dirname')
  .replace("node ferramentas/servir.js", "node servir.js");
fs.writeFileSync(path.join(destino, 'servir.js'), servidor, 'utf8');

// .bat em CP-850 (o console do Windows não lê UTF-8 por padrão): sem
// acento no arquivo, os avisos saem legíveis em qualquer máquina.
var bat = [
  '@echo off',
  'title Prato - servidor para testar no celular',
  'cd /d "%~dp0"',
  'where node >nul 2>nul',
  'if errorlevel 1 (',
  '  echo.',
  '  echo   O Node.js nao foi encontrado neste computador.',
  '  echo   Baixe em https://nodejs.org e rode este arquivo de novo.',
  '  echo.',
  '  pause',
  '  exit /b 1',
  ')',
  'node servir.js %1',
  'pause'
].join('\r\n');
fs.writeFileSync(path.join(destino, 'ABRIR PARA O CELULAR.bat'), bat, 'latin1');
console.log('  ✓ ABRIR PARA O CELULAR.bat');

var instrucoes = fs.readFileSync(path.join(RAIZ, 'ferramentas', 'instrucoes-celular.txt'), 'utf8');
fs.writeFileSync(path.join(destino, 'COMO INSTALAR NO CELULAR.txt'), instrucoes, 'utf8');
console.log('  ✓ COMO INSTALAR NO CELULAR.txt');

var tamanho = 0;
(function medir(pasta) {
  fs.readdirSync(pasta).forEach(function (nome) {
    var alvo = path.join(pasta, nome);
    var info = fs.statSync(alvo);
    if (info.isDirectory()) medir(alvo); else tamanho += info.size;
  });
})(destino);

console.log('\n  Pronto — ' + (tamanho / 1024).toFixed(0) + ' kB no total.');
console.log('  Abra a pasta "Prato - app de alimentacao" na Area de Trabalho.\n');
