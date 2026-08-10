/* Prato — servidor local para testar no celular
 *
 * Abre a pasta do app na rede da casa e mostra o endereço para digitar
 * no celular. Só a biblioteca padrão do Node — nada para instalar.
 *
 *   node ferramentas/servir.js          porta 8080
 *   node ferramentas/servir.js 3000     outra porta
 */
'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');
var os = require('os');

var RAIZ = path.resolve(__dirname, '..');
var PORTA = parseInt(process.argv[2], 10) || 8080;

var TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function enderecosDaRede() {
  var lista = [];
  var interfaces = os.networkInterfaces();
  for (var nome in interfaces) {
    (interfaces[nome] || []).forEach(function (i) {
      if (i.family === 'IPv4' && !i.internal) lista.push({ nome: nome, ip: i.address });
    });
  }
  // IP de rede doméstica primeiro (192.168.x / 10.x / 172.16-31.x)
  lista.sort(function (a, b) { return (caseiro(b.ip) ? 1 : 0) - (caseiro(a.ip) ? 1 : 0); });
  return lista;
}

function caseiro(ip) {
  return /^192\.168\./.test(ip) || /^10\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}

var servidor = http.createServer(function (req, res) {
  var caminho = decodeURIComponent(req.url.split('?')[0]);
  if (caminho === '/') caminho = '/index.html';

  // path.join devolve "\" no Windows: resolver os dois lados é o que
  // impede o startsWith de falhar e devolver 404 em tudo.
  var arquivo = path.resolve(RAIZ, '.' + caminho);
  if (arquivo.indexOf(RAIZ) !== 0) { res.writeHead(403); res.end('fora da pasta'); return; }

  fs.stat(arquivo, function (erro, info) {
    if (erro || info.isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('não encontrado: ' + caminho);
      return;
    }
    res.writeHead(200, {
      'Content-Type': TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': '/'
    });
    fs.createReadStream(arquivo).pipe(res);
  });
});

servidor.on('error', function (e) {
  if (e.code === 'EADDRINUSE') {
    console.error('\n  A porta ' + PORTA + ' já está ocupada.');
    console.error('  Tente outra:  node ferramentas/servir.js 8081\n');
  } else {
    console.error('\n  Não consegui subir o servidor: ' + e.message + '\n');
  }
  process.exit(1);
});

servidor.listen(PORTA, '0.0.0.0', function () {
  var enderecos = enderecosDaRede();
  var linha = '─'.repeat(58);

  console.log('\n' + linha);
  console.log('  PRATO  ·  servindo para a rede');
  console.log(linha);
  console.log('\n  Neste computador:');
  console.log('     http://localhost:' + PORTA);

  if (enderecos.length) {
    console.log('\n  No celular (mesmo Wi-Fi), digite no navegador:');
    enderecos.forEach(function (e, i) {
      console.log('     http://' + e.ip + ':' + PORTA + (i === 0 ? '   ←  tente este' : '   (' + e.nome + ')'));
    });
  } else {
    console.log('\n  Nenhuma rede encontrada — o computador está conectado ao Wi-Fi?');
  }

  console.log('\n' + linha);
  console.log('  Para INSTALAR o app na tela de início do celular, leia o');
  console.log('  arquivo COMO INSTALAR NO CELULAR.txt — o navegador exige');
  console.log('  um passo a mais em endereço http de rede local.');
  console.log(linha);
  console.log('\n  Ctrl+C para parar.\n');
});
