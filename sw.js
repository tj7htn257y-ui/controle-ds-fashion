const CACHE = 'ds-fashion-v18';

const FILES = [
  './',
  './index.html',
  './app.js?v=18',
  './manifest.json',
  './sw.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key =>
            key.startsWith('ds-fashion-') &&
            key !== CACHE
          )
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Não intercepta requisições externas.
  if (url.origin !== self.location.origin) return;

  // Navegação: tenta a versão atual e usa o arquivo salvo offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copia = response.clone();

            caches.open(CACHE)
              .then(cache => cache.put('./index.html', copia));
          }

          return response;
        })
        .catch(async () => {
          const pagina = await caches.match('./index.html');

          return pagina || Response.error();
        })
    );

    return;
  }

  // Arquivos locais: busca atualização na rede e mantém cópia offline.
  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.ok) {
          const copia = response.clone();

          caches.open(CACHE)
            .then(cache => cache.put(request, copia));
        }

        return response;
      })
      .catch(async () => {
        const salvo = await caches.match(request);

        if (salvo) return salvo;

        return Response.error();
      })
  );
});
