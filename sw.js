/* Corpo — service worker
 *
 * ╔══════════════════════════════════════════════════════════════════════╗
 * ║  MEXEU EM QUALQUER ARQUIVO DA LISTA `ARQUIVOS` ABAIXO                ║
 * ║  →  SUBA O `VERSAO`.                                                 ║
 * ║                                                                      ║
 * ║  Este app é cache-primeiro: quem já instalou abre a cópia guardada e ║
 * ║  só vai à rede quando falta arquivo. Publicar sem trocar o `VERSAO`  ║
 * ║  publica PARA NINGUÉM — todo aparelho instalado fica na versão velha ║
 * ║  para sempre, porque o navegador só busca um worker novo quando os   ║
 * ║  BYTES DELE mudam.                                                   ║
 * ╚══════════════════════════════════════════════════════════════════════╝
 */
'use strict';

var VERSAO = 'corpo-v1.5.0';

var ARQUIVOS = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'nucleo.js',
  'alimentos.js',
  'treinos.js',
  'fundo.js',
  'manifest.webmanifest',
  'icones/icone-192.png',
  'icones/icone-512.png',
  'icones/icone-maskable-512.png'
];

// ─── Instalação: guarda a casca inteira ────────────────────────────────
self.addEventListener('install', function (evento) {
  evento.waitUntil(
    caches.open(VERSAO)
      .then(function (cache) { return cache.addAll(ARQUIVOS); })
      .then(function () { return self.skipWaiting(); })
  );
});

// ─── Ativação: joga fora as versões anteriores ─────────────────────────
self.addEventListener('activate', function (evento) {
  evento.waitUntil(
    caches.keys()
      .then(function (nomes) {
        return Promise.all(nomes.map(function (nome) {
          return nome === VERSAO ? null : caches.delete(nome);
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

// ─── Busca: cache primeiro, rede como reserva ──────────────────────────
self.addEventListener('fetch', function (evento) {
  var pedido = evento.request;

  if (pedido.method !== 'GET') return;
  if (new URL(pedido.url).origin !== self.location.origin) return;

  // Navegação (abrir o app, recarregar): se a rede falhar, serve a casca.
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido).catch(function () {
        return caches.match('index.html', { ignoreSearch: true })
          .then(function (r) { return r || caches.match('./'); });
      })
    );
    return;
  }

  evento.respondWith(
    caches.match(pedido, { ignoreSearch: true }).then(function (guardado) {
      if (guardado) return guardado;
      return fetch(pedido).then(function (resposta) {
        // só guarda resposta boa e do mesmo domínio
        if (resposta && resposta.status === 200 && resposta.type === 'basic') {
          var copia = resposta.clone();
          caches.open(VERSAO).then(function (c) { c.put(pedido, copia); });
        }
        return resposta;
      });
    })
  );
});

// ─── Notificação: a página pede, o worker mostra ───────────────────────
//
// No Chrome do Android `new Notification()` é proibido — só o service
// worker pode mostrar aviso. A página manda a mensagem, este trecho exibe.
self.addEventListener('message', function (evento) {
  var dados = evento.data || {};
  if (dados.tipo !== 'lembrete') return;

  var opcoes = {
    body: dados.texto || 'Hora de beber água 💧',
    icon: 'icones/icone-192.png',
    badge: 'icones/icone-192.png',
    tag: dados.marca || 'prato-agua',
    renotify: true,
    vibrate: [90, 60, 90],
    data: { url: './', ml: dados.ml || 0 }
  };

  // Botões de resposta: os mesmos do APK. Aqui eles não escapam de o app
  // estar instalado — sem service worker registrado não há notificação
  // nenhuma —, mas quem instalou o PWA responde sem abrir a tela.
  if (dados.ml > 0) {
    opcoes.actions = [
      { action: 'bebi', title: '✓ Bebi' },
      { action: 'pulei', title: 'Agora não' }
    ];
  }

  evento.waitUntil(self.registration.showNotification(dados.titulo || 'Corpo', opcoes));
});

// ─── Clique na notificação: traz o app para a frente ───────────────────
self.addEventListener('notificationclick', function (evento) {
  evento.notification.close();

  var acao = evento.action || '';
  var ml = (evento.notification.data && evento.notification.data.ml) || 0;

  // "Agora não" resolve ali mesmo: nada é gravado de propósito, porque o
  // plano de goles é recalculado a partir do que FALTA — o volume pulado
  // reaparece sozinho nos copos seguintes.
  if (acao === 'pulei') return;

  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (janelas) {
      // Com a página viva, ela mesma registra e desenha na hora.
      if (janelas.length) {
        if (acao === 'bebi' && ml > 0) {
          janelas[0].postMessage({ tipo: 'gole', ml: ml, quando: Date.now() });
        }
        return ('focus' in janelas[0]) ? janelas[0].focus() : null;
      }

      // Sem página aberta, abrir o app já carregando o gole na URL: é o
      // único canal que sobrevive ao app fechado sem servidor nem banco
      // compartilhado entre worker e página.
      if (!self.clients.openWindow) return null;
      var alvo = (acao === 'bebi' && ml > 0)
        ? './?gole=' + encodeURIComponent(ml) + '&ts=' + Date.now()
        : './';
      return self.clients.openWindow(alvo);
    })
  );
});
