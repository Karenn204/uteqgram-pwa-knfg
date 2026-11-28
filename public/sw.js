// CORRECCIÓN: se suben las versiones para que el navegador instale el SW nuevo
// y borre las cachés viejas (que no tenían utility.js ni idb.js).
var CACHE_STATIC_NAME = 'static-v15';
var CACHE_DYNAMIC_NAME = 'dynamic-v14';

// CORRECCIÓN: el orden importa. Primero idb.js (define "idb") y después
// utility.js (usa idb.open). Antes decía '/src/js/utils.js', un archivo que
// NO existe: importScripts fallaba y el Service Worker nunca se instalaba,
// por eso no había nada en modo offline.
importScripts('/src/js/idb.js');
importScripts('/src/js/utility.js');

// CORRECCIÓN: todas las rutas con "/" inicial (isInArray compara la ruta
// completa), sin duplicados, con idb.js/utility.js y la imagen que de verdad
// usa index.html (main-imagen-lg.jpg).
var STATIC_FILES = [
  '/',
  '/index.html',
  '/offline.html',
  '/src/js/app.js',
  '/src/js/feed.js',
  '/src/js/idb.js',
  '/src/js/utility.js',
  '/src/js/material.min.js',
  '/src/css/app.css',
  '/src/css/feed.css',
  '/src/css/material.indigo-pink.min.css',
  // CORRECCIÓN: las 3 versiones de la imagen principal (srcset), para que
  // offline se vea la que el navegador elija según el tamaño de pantalla.
  '/src/images/main-image.jpg',
  '/src/images/main-imagen-lg.jpg',
  '/src/images/main-image-sm.jpg',
  // Imagen provisional de las publicaciones nuevas (ver DEFAULT_IMAGE en feed.js).
  '/src/images/sf-boat.jpg',
  // PWA en el celular: manifest e íconos, para que la app instalada abra sin internet.
  '/manifest.json',
  '/src/images/icons/app-icon-96x96.png',
  '/src/images/icons/app-icon-144x144.png',
  '/src/images/icons/app-icon-192x192.png',
  '/src/images/icons/app-icon-512x512.png',
  '/src/images/icons/apple-icon-180x180.png'
];

var FIREBASE_URL =
  // CORRECCIÓN: 'post' y 'post1' son nodos hermanos en la raíz, así que
// se lee la raíz (/.json) para traer TODAS las publicaciones.
  'https://awp-15-knfg-31981-default-rtdb.firebaseio.com/.json';

// EVENTO INSTALL
// CORRECCIÓN: el precacheo va en "install", no en "activate".
self.addEventListener('install', function (event) {
  console.log('[Service Worker] Installing Service Worker ...', event);

  event.waitUntil(
    caches.open(CACHE_STATIC_NAME)
      .then(function (cache) {
        console.log('[Service Worker] Precaching App Shell');
        return cache.addAll(STATIC_FILES);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

// EVENTO ACTIVATE: borra cachés viejas y toma el control de la página.
self.addEventListener('activate', function (event) {
  console.log('[Service Worker] Activating Service Worker ....', event);

  event.waitUntil(
    caches.keys()
      .then(function (keyList) {
        return Promise.all(keyList.map(function (key) {
          if (key !== CACHE_STATIC_NAME && key !== CACHE_DYNAMIC_NAME) {
            console.log('[Service Worker] Removing old cache.', key);
            return caches.delete(key);
          }
        }));
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

// VERIFICAR SI UN ARCHIVO ESTÁ EN EL ARRAY
function isInArray(string, array) {
  var cachePath;

  if (string.indexOf(self.location.origin) === 0) {
    cachePath = string.substring(self.location.origin.length);
  } else {
    cachePath = string;
  }

  return array.indexOf(cachePath) > -1;
}

// RESPUESTA DE RESPALDO
function respuestaDeRespaldo(event) {
  return caches.open(CACHE_STATIC_NAME)
    .then(function (cache) {
      return cache.match('/offline.html');
    })
    .then(function (offlinePage) {
      var accept = event.request.headers.get('accept') || '';

      if (offlinePage && accept.indexOf('text/html') > -1) {
        return offlinePage;
      }

      if (accept.indexOf('text/html') > -1) {
        return new Response(
          '<h1>Sin conexión</h1><p>No hay conexión y la página no está en caché.</p>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }

      return new Response('', { status: 503 });
    });
}

// EVENTO FETCH
self.addEventListener('fetch', function (event) {

  // Solo manejamos peticiones GET.
  if (event.request.method !== 'GET') {
    return;
  }

  // CORRECCIÓN: ignorar peticiones que no son http/https (por ejemplo las de
  // extensiones de Chrome, "chrome-extension://..."). La Cache API no puede
  // guardarlas y provocaban el error "Request scheme 'chrome-extension' is
  // unsupported". Al hacer "return" el navegador las maneja normalmente.
  if (event.request.url.indexOf('http') !== 0) {
    return;
  }

  // SOLICITUDES A FIREBASE: red primero y se guarda TODO en IndexedDB.
  if (event.request.url.indexOf(FIREBASE_URL) > -1) {

    event.respondWith(
      fetch(event.request)
        .then(function (res) {
          if (!res.ok) {
            return res;
          }

          var clonedRes = res.clone();

          // CORRECCIÓN: se espera a que se guarden TODAS las publicaciones
          // (antes writeData se lanzaba sin esperar y podía quedar a medias).
          event.waitUntil(
            clearAllData('posts')
              .then(function () {
                return clonedRes.json();
              })
              .then(function (data) {
                var writes = [];

                for (var key in data) {
                  if (Object.prototype.hasOwnProperty.call(data, key)) {
                    var item = data[key];

                    // Solo se guardan objetos (publicaciones), no textos sueltos.
                    if (item && typeof item === 'object') {
                      item.id = key;
                      writes.push(writeData('posts', item));
                    }
                  }
                }

                return Promise.all(writes);
              })
              .catch(function (err) {
                console.error('[Service Worker] Error guardando en IndexedDB:', err);
              })
          );

          return res;
        })
        .catch(function (err) {
          // Sin conexión: feed.js ya muestra los datos de IndexedDB.
          console.warn('[Service Worker] Firebase sin conexión:', err);
          return new Response('null', {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        })
    );

  // ARCHIVOS ESTÁTICOS: caché primero.
  } else if (isInArray(event.request.url, STATIC_FILES)) {

    event.respondWith(
      caches.match(event.request)
        .then(function (response) {
          return response || fetch(event.request);
        })
    );

  // RESTO DE SOLICITUDES: caché y si no, red (guardando en caché dinámica).
  } else {

    event.respondWith(
      caches.match(event.request)
        .then(function (response) {
          if (response) {
            return response;
          }

          return fetch(event.request)
            .then(function (res) {
              // NUEVO: las fotos de Firebase Storage llegan como respuesta
              // "opaca" (otro dominio). Antes no se guardaban y sin internet
              // las tarjetas salían sin imagen; ahora las imágenes sí se guardan.
              var isImage = event.request.destination === 'image';
              if (!res || (res.type === 'opaque' && !isImage) ||
                  (res.type !== 'opaque' && !res.ok)) {
                return res;
              }

              var responseToCache = res.clone();

              return caches.open(CACHE_DYNAMIC_NAME)
                .then(function (cache) {
                  return cache.put(event.request, responseToCache);
                })
                .then(function () {
                  return res;
                });
            });
        })
        .catch(function (err) {
          console.error('[Service Worker] Error de red:', err);
          return respuestaDeRespaldo(event);
        })
    );

  }
});

// ENVIAR LA COLA 'sync-posts' A FIREBASE
// Se usa desde el evento 'sync' y también cuando la página lo pide
// (mensaje 'flush-posts'), porque si un sync falla Chrome lo deja en espera
// varios minutos y no lo repite aunque se vuelva a registrar.
var syncing = null;

function syncNewPosts() {
  // Evita enviar lo mismo dos veces si se llama mientras ya está enviando.
  if (syncing) {
    return syncing;
  }

  syncing = readAllData('sync-posts')
    .then(function (data) {
      if (data.length === 0) {
        return;
      }

      // CORRECCIÓN: se usa map() + Promise.all en lugar de un for con "var dt".
      // Con el for, waitUntil terminaba ANTES de que se enviaran los datos,
      // y como "var dt" es la misma variable para todas las vueltas, al
      // terminar los fetch se borraba siempre la ÚLTIMA publicación.
      return Promise.all(data.map(function (dt) {

        // CORRECCIÓN: se publica en la raíz (/.json), igual que en feed.js.
        return fetch('https://awp-15-knfg-31981-default-rtdb.firebaseio.com/.json', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({
            id: dt.id,
            title: dt.title,
            location: dt.location,
            // CORRECCIÓN: la publicación guarda "image", no "picture".
            image: dt.image
          })
        })
          .then(function (res) {
            console.log('[Service Worker] Sent data', res);

            // Solo si Firebase la recibió se borra de la cola.
            if (res.ok) {
              return deleteItemFromData('sync-posts', dt.id);
            }
            // (401 = las reglas de Firebase no permiten escribir)
            throw new Error('Firebase respondió ' + res.status +
              (res.status === 401 ? ' (Permission denied: revisa las reglas ".write")' : ''));
          });
      }))
        .then(function () {
          // Avisa a la página para que recargue las tarjetas.
          return notifyClients({ type: 'posts-synced' });
        });
    })
    .catch(function (err) {
      console.log('[Service Worker] Error sending data', err);
      // Avisa a la página para que muestre el error y reintente.
      notifyClients({ type: 'sync-error', message: String(err && err.message || err) });
      throw err;
    })
    .then(function (r) { syncing = null; return r; },
          function (e) { syncing = null; throw e; });

  return syncing;
}

function notifyClients(msg) {
  return self.clients.matchAll().then(function (clients) {
    clients.forEach(function (client) {
      client.postMessage(msg);
    });
  });
}

// EVENTO SYNC (BACKGROUND SYNC)
// Se dispara cuando feed.js hace sw.sync.register('sync-new-posts') y hay
// conexión. Si no hay internet, el navegador espera y lo dispara al volver.
// Funciona aunque la página esté cerrada.
self.addEventListener('sync', function (event) {
  console.log('[Service Worker] Background syncing', event);

  if (event.tag === 'sync-new-posts') {
    console.log('[Service Worker] Syncing new posts');
    // Si syncNewPosts falla, el navegador lo reintenta más tarde.
    event.waitUntil(syncNewPosts());
  }
});

// MENSAJE DESDE LA PÁGINA: "envía ya lo pendiente" (al reconectar).
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'flush-posts') {
    console.log('[Service Worker] La página pidió enviar los pendientes');
    event.waitUntil(syncNewPosts().catch(function () {}));
  }
});




/*
// Nombre y versión de la caché estática.
var CACHE_STATIC_NAME = 'static-v2';

// Nombre y versión de la caché dinámica.
var CACHE_DYNAMIC_NAME = 'dynamic-v3';

// Escucha el evento de instalación del Service Worker.
self.addEventListener('install', function(event) {

  // Muestra un mensaje en la consola cuando comienza la instalación.
  console.log('[Service Worker] Installing Service Worker ...', event);

  // Mantiene la instalación activa hasta que termine la precarga.
  event.waitUntil(

    // Abre la caché estática o la crea si todavía no existe.
    caches.open(CACHE_STATIC_NAME)

      // Ejecuta esta función cuando la caché esté disponible.
      .then(function(cache) {

        // Informa que se guardarán los archivos principales.
        console.log('[Service Worker] Precaching App Shell');

        // Agrega todos los recursos indicados a la caché.
        return cache.addAll([

          // Guarda la ruta principal de la aplicación.
          '/',

          // Guarda el archivo HTML principal.
          '/index.html',

          // Guarda el archivo JavaScript de la aplicación.
          '/src/js/app.js',

          // Guarda el archivo JavaScript del contenido.
          '/src/js/feed.js',

          // Estas líneas están comentadas y no se ejecutan.
          // '/src/js/promise.js',
          // '/src/js/fetch.js',

          // Guarda la biblioteca JavaScript de Material Design Lite.
          '/src/js/material.min.js',

          // Guarda los estilos CSS generales.
          '/src/css/app.css',

          // Guarda los estilos CSS del contenido.
          '/src/css/feed.css',

          // Guarda la imagen principal.
          '/src/images/main-imagen-lg.jpg',

          // Guarda la hoja de estilos de la fuente Roboto.
          'https://fonts.googleapis.com/css?family=Roboto:400,700',

          // Guarda la hoja de estilos de los iconos Material Icons.
          'https://fonts.googleapis.com/icon?family=Material+Icons',

          // Guarda los estilos de Material Design Lite.
          'https://cdnjs.cloudflare.com/ajax/libs/material-design-lite/1.3.0/material.indigo-pink.min.css'

        ]); // Finaliza la lista de recursos que se guardarán.
      }) // Finaliza la función que trabaja con la caché.
  ); // Finaliza la espera de la instalación.
}); // Finaliza el evento install.


// Escucha el evento de activación del Service Worker.
self.addEventListener('activate', function(event) {

  // Muestra un mensaje cuando comienza la activación.
  console.log('[Service Worker] Activating Service Worker ....', event);

  // Espera a que termine la limpieza de las cachés antiguas.
  event.waitUntil(

    // Obtiene una lista con los nombres de todas las cachés.
    caches.keys()

      // Recibe la lista de nombres de caché.
      .then(function(keyList) {

        // Espera a que terminen todas las operaciones de limpieza.
        return Promise.all(

          // Recorre cada nombre de caché de la lista.
          keyList.map(function(key) {

            // Comprueba si la caché no pertenece a las versiones actuales.
            if (
              key !== CACHE_STATIC_NAME &&
              key !== CACHE_DYNAMIC_NAME
            ) {

              // Informa qué caché antigua se va a eliminar.
              console.log('[Service Worker] Removing old cache.', key);

              // Elimina la caché que ya no se necesita.
              return caches.delete(key);
            } // Finaliza la comprobación de la versión.
          }) // Finaliza el recorrido de las cachés.
        ); // Finaliza Promise.all().
      }) // Finaliza la obtención y limpieza de las cachés.

      // Se ejecuta después de completar la limpieza.
      .then(function() {

        // Permite que el Service Worker controle las páginas abiertas.
        return self.clients.claim();

      }) // Finaliza la función de control de páginas.
  ); // Finaliza la espera de la activación.
}); // Finaliza el evento activate.


// Escucha las peticiones de recursos realizadas por la aplicación.
self.addEventListener('fetch', function(event) {

  // Permite controlar la respuesta de cada petición.
  event.respondWith(

    // Busca el recurso solicitado en las cachés disponibles.
    caches.match(event.request)

      // Recibe el resultado de la búsqueda en caché.
      .then(function(response) {

        // Comprueba si el recurso ya está guardado.
        if (response) {

          // Devuelve el recurso almacenado sin solicitarlo a la red.
          return response;
        } // Finaliza la condición de recurso encontrado.

        // Si no existe en caché, intenta obtenerlo de la red.
        return fetch(event.request)

          // Recibe la respuesta de la petición de red.
          .then(function(res) {

            // Comprueba si no hay respuesta, si falló HTTP
            // o si la respuesta es opaca y no puede inspeccionarse.
            if (!res || !res.ok || res.type === 'opaque') {

              // Devuelve la respuesta sin guardarla en caché.
              return res;
            } // Finaliza la comprobación de la respuesta.

            // Abre o crea la caché dinámica.
            return caches.open(CACHE_DYNAMIC_NAME)

              // Continúa cuando la caché dinámica está disponible.
              .then(function(cache) {

                // Clona la respuesta para guardar una copia en caché.
                cache.put(event.request, res.clone());

                // Devuelve la respuesta original al navegador.
                return res;

              }); // Finaliza la operación de guardado.
          }) // Finaliza el procesamiento de la respuesta de red.
      }) // Finaliza la búsqueda en caché.

      // Captura errores durante la búsqueda o la petición.
      .catch(function(err) {

        // Muestra el error en la consola para facilitar su diagnóstico.
        console.error('[Service Worker] Fetch failed:', err);

        // Propaga el error para que el fallo no quede oculto.
        throw err;

      }) // Finaliza el manejo del error.
  ); // Finaliza el control de la respuesta.
}); // Finaliza el evento fetch.
*/