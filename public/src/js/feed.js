/* ================================
   CONFIGURACIÓN
================================ */

console.log('FEED.JS SE ESTÁ EJECUTANDO');

var url =
  // CORRECCIÓN: 'post' y 'post1' son nodos hermanos en la raíz, así que
// se lee la raíz (/.json) para traer TODAS las publicaciones.
  'https://awp-15-knfg-31981-default-rtdb.firebaseio.com/.json';

// CORRECCIÓN: esta variable no existía y provocaba un ReferenceError
// al leer IndexedDB, por eso los datos offline nunca se pintaban.
var networkDataReceived = false;


/* ================================
   REFERENCIA AL CONTENEDOR
================================ */

var sharedMomentsArea = document.getElementById('shared-moments');


/* ================================
   FORMULARIO PARA CREAR PUBLICACIÓN
================================ */

// Busca el botón que permite abrir el formulario para crear una publicación.
var shareImageButton = document.querySelector('#share-image-button');

// Busca el área del formulario para crear una publicación.
var createPostArea = document.querySelector('#create-post');

// Busca el botón que cierra el formulario.
var closeCreatePostModalButton = document.querySelector('#close-create-post-modal-btn');

// Formulario y campos para crear una publicación.
var form = document.querySelector('form');
var titleInput = document.querySelector('#title');
var locationInput = document.querySelector('#location');

// Abre el formulario (lo desliza hacia arriba).
function openCreatePostModal() {

  // CORRECCIÓN: el CSS ahora oculta el formulario con translateY(100vh),
  // así que basta con regresarlo a translateY(0) para mostrarlo.
  createPostArea.style.transform = 'translateY(0)';

  // CORRECCIÓN: se usa window.deferredPrompt (definido en app.js).
  // Antes "deferredPrompt" no existía y lanzaba un ReferenceError.
  if (window.deferredPrompt) {

    // Muestra el aviso de instalación de la aplicación.
    window.deferredPrompt.prompt();

    // Espera a que el usuario acepte o rechace la instalación.
    window.deferredPrompt.userChoice.then(function(choiceResult) {
      console.log(choiceResult.outcome);

      if (choiceResult.outcome === 'dismissed') {
        console.log('User cancelled installation');
      } else {
        console.log('User added to home screen');
      }
    });

    // Limpia la referencia para no reutilizar la solicitud.
    window.deferredPrompt = null;
  }
}

// Cierra el formulario (lo desliza hacia abajo, fuera de la pantalla).
function closeCreatePostModal() {
  createPostArea.style.transform = 'translateY(100vh)';
}

// Escucha los clics en los botones de abrir y cerrar.
if (shareImageButton && createPostArea) {
  shareImageButton.addEventListener('click', openCreatePostModal);
}
if (closeCreatePostModalButton && createPostArea) {
  closeCreatePostModalButton.addEventListener('click', closeCreatePostModal);
}


/* ================================
   LIMPIAR LAS TARJETAS
================================ */

function clearCards() {
  if (sharedMomentsArea) {
    sharedMomentsArea.innerHTML = '';
  }
}


/* ================================
   NORMALIZAR PUBLICACIONES
================================ */

// CORRECCIÓN: antes, si el objeto raíz tenía "id", "image", "title" o
// "location", se trataba TODO como una sola publicación y se ignoraban las
// demás (por eso solo aparecía una). Ahora se recorren todas.
function isPost(obj) {
  return obj && typeof obj === 'object' && (obj.title || obj.image);
}

function normalizePosts(data) {
  if (!data || typeof data !== 'object') {
    return [];
  }

  // IndexedDB devuelve un arreglo.
  if (Array.isArray(data)) {
    return data.filter(isPost);
  }

  var posts = [];

  // Caso raro: el nodo "post" de Firebase es en sí una publicación.
  if (isPost(data) && typeof data.title !== 'object') {
    posts.push(data);
  }

  // Caso normal: { clave1: {...}, clave2: {...}, ... }
  Object.keys(data).forEach(function(key) {
    var item = data[key];
    if (isPost(item)) {
      if (!item.id) {
        item.id = key;
      }
      posts.push(item);
    }
  });

  return posts;
}


/* ================================
   ACTUALIZAR LA INTERFAZ
================================ */

function updateUI(data) {
  if (!sharedMomentsArea) {
    console.error('No existe el elemento #shared-moments');
    return;
  }

  var posts = normalizePosts(data);
  lastPosts = posts;
  console.log('Publicaciones a mostrar:', posts.length, posts);

  clearCards();

  posts.forEach(function(post) {
    createCard(post);
  });

  // Después de las publicaciones de Firebase, se agregan las que siguen
  // esperando en la cola (hechas sin internet).
  showPendingPosts(posts);
}

// Últimas publicaciones pintadas (sirve para no duplicar las pendientes).
var lastPosts = [];

// Muestra las publicaciones de 'sync-posts' como tarjetas "pendientes".
// NUEVO: así el post hecho sin internet se ve de inmediato, y al
// sincronizarse se reemplaza por el que ya está en Firebase.
function showPendingPosts(firebasePosts) {
  if (typeof readAllData !== 'function') {
    return;
  }

  readAllData('sync-posts')
    .then(function(pending) {
      // Quita las tarjetas pendientes que ya estaban pintadas.
      document.querySelectorAll('.pending-card').forEach(function(card) {
        card.remove();
      });

      // ids de lo que ya está en Firebase, para no pintarlo dos veces.
      var ids = (firebasePosts || []).map(function(p) { return p.id; });

      pending.forEach(function(post) {
        if (ids.indexOf(post.id) === -1) {
          createCard(post, true);
        }
      });
    })
    .catch(function(err) {
      console.error('Error al leer sync-posts:', err);
    });
}


/* ================================
   CREAR UNA TARJETA
================================ */

// "pending" = true cuando la publicación aún no se envía a Firebase.
function createCard(data, pending) {
  var cardWrapper = document.createElement('div');

  cardWrapper.className =
    'shared-moment-card mdl-card mdl-shadow--2dp' + (pending ? ' pending-card' : '');

  if (pending) {
    cardWrapper.style.opacity = '0.6';
  }

  // Imagen.
  var cardTitle = document.createElement('div');

  cardTitle.className = 'mdl-card__title';
  if (data.image) {
    cardTitle.style.backgroundImage = 'url("' + data.image + '")';
  }
  cardTitle.style.backgroundSize = 'cover';
  cardTitle.style.backgroundPosition = 'center';
  // CORRECCIÓN: se quitó la altura fija (180px) en línea, porque anulaba
  // las alturas responsivas (140/160/200px) definidas en feed.css.
  cardTitle.style.boxSizing = 'border-box';

  // Título.
  var cardTitleText = document.createElement('h2');

  cardTitleText.className = 'mdl-card__title-text';
  cardTitleText.style.color = '#ffffff';
  cardTitleText.textContent = data.title || '';

  cardTitle.appendChild(cardTitleText);
  cardWrapper.appendChild(cardTitle);

  // Ubicación.
  var cardLocation = document.createElement('div');

  cardLocation.className = 'mdl-card__supporting-text';
  cardLocation.textContent = data.location || 'Sin ubicación';
  if (pending) {
    cardLocation.textContent += ' · Pendiente de enviar (sin conexión)';
  }

  cardWrapper.appendChild(cardLocation);

  sharedMomentsArea.appendChild(cardWrapper);

  if (
    window.componentHandler &&
    typeof window.componentHandler.upgradeElement === 'function'
  ) {
    window.componentHandler.upgradeElement(cardWrapper);
  }
}


/* ================================
   1) CARGAR DESDE FIREBASE (RED)
================================ */

// Se guarda en una función para poder volver a llamarla después de publicar.
function loadPostsFromNetwork() {
  return fetch(url)
    .then(function(response) {
      if (!response.ok) {
        throw new Error('Error HTTP: ' + response.status);
      }
      return response.json();
    })
    .then(function(data) {
      networkDataReceived = true;
      console.log('From web:', data);
      updateUI(data);
    })
    .catch(function(error) {
      console.warn('Sin conexión o error con Firebase, se usan los datos guardados.', error);
    });
}

loadPostsFromNetwork();


/* ================================
   2) CARGAR DESDE INDEXEDDB (OFFLINE)
================================ */

// Se lee de IndexedDB (ahí guarda el Service Worker las publicaciones).
if ('indexedDB' in window && typeof readAllData === 'function') {
  readAllData('posts')
    .then(function(data) {
      // Solo se usa si la red todavía no respondió (o no hay conexión).
      if (!networkDataReceived) {
        console.log('From IndexedDB:', data);
        updateUI(data);
      }
    })
    .catch(function(error) {
      console.error('Error al leer IndexedDB:', error);
    });
}


/* ================================
   3) CREAR PUBLICACIÓN (BACKGROUND SYNC)
================================ */

// CORRECCIÓN: se publica en la RAÍZ (/.json), la misma que se lee arriba.
// Si se publicara en /post.json, Firebase la guardaría DENTRO del nodo "post"
// (post/-Nabc...) y como ese nodo ya es una publicación, la nueva no se vería.
var POST_URL = 'https://awp-15-knfg-31981-default-rtdb.firebaseio.com/.json';

// Imagen provisional: todavía no hay forma de subir una foto desde el formulario.
// CORRECCIÓN: la URL de Firebase Storage que tenías no corresponde a tu bucket
// (awp-15-knfg-31981.firebasestorage.app) y se vería rota; se usa una local.
var DEFAULT_IMAGE = '/src/images/sf-boat.jpg';

// Muestra un mensaje abajo de la pantalla (snackbar de Material Design Lite).
function showMessage(text) {
  var snackbarContainer = document.querySelector('#confirmation-toast');
  if (snackbarContainer && snackbarContainer.MaterialSnackbar) {
    snackbarContainer.MaterialSnackbar.showSnackbar({ message: text, timeout: 4000 });
  } else {
    console.log(text);
  }
}

// Plan B: si el navegador NO soporta Background Sync, se envía directo.
function sendData(post) {
  fetch(POST_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify(post)
  })
    .then(function(res) {
      console.log('Sent data', res);

      if (!res.ok) {
        showMessage('Error al enviar: Firebase respondió ' + res.status);
      }

      // Si ya se había guardado en la cola de sincronización, se quita
      // para que el Service Worker no la vuelva a enviar (evita duplicados).
      if (res.ok && typeof deleteItemFromData === 'function') {
        deleteItemFromData('sync-posts', post.id).catch(function() {});
      }

      // CORRECCIÓN: antes se llamaba updateUI() sin datos, y eso BORRABA
      // todas las tarjetas. Ahora se vuelven a descargar las publicaciones.
      return loadPostsFromNetwork();
    })
    .catch(function(err) {
      console.log('Error sending data', err);
    });
}

if (form) {
  form.addEventListener('submit', function(event) {
    // Evita que el formulario recargue la página.
    event.preventDefault();

    // Validación: título y ubicación son obligatorios.
    if (titleInput.value.trim() === '' || locationInput.value.trim() === '') {
      alert('Please enter valid data!');
      return;
    }

    // Se arma UNA sola vez la publicación (antes se armaba distinta en cada camino).
    var post = {
      id: new Date().toISOString(),
      title: titleInput.value.trim(),
      location: locationInput.value.trim(),
      image: DEFAULT_IMAGE
    };

    closeCreatePostModal();
    form.reset();

    // Si hay Service Worker y Background Sync (Chrome / Edge):
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      navigator.serviceWorker.ready
        .then(function(sw) {
          // 1) Se guarda en IndexedDB, en el almacén 'sync-posts'.
          return writeData('sync-posts', post)
            .then(function() {
              // 2) Se le pide al navegador que dispare el evento 'sync'
              //    en cuanto haya conexión (si ya hay, lo dispara enseguida).
              return sw.sync.register('sync-new-posts');
            })
            .then(function() {
              // 3) Aviso al usuario y se pinta la tarjeta pendiente.
              console.log('Publicación guardada en sync-posts y sync registrado');
              showMessage(navigator.onLine
                ? 'Your Post was saved for syncing!'
                : 'Sin conexión: se publicará al volver el internet');
              showPendingPosts(lastPosts);
            });
        })
        .catch(function(err) {
          console.error('Falló Background Sync, se envía directo:', err);
          // Si algo falla con la sincronización, se intenta enviar directo.
          sendData(post);
        });
    } else {
      // Navegadores sin Background Sync (Firefox, Safari): envío directo.
      sendData(post);
    }
  });
}


/* ================================
   4) AVISO CUANDO EL SW TERMINA DE SINCRONIZAR
================================ */

// El Service Worker manda un mensaje al terminar de enviar las publicaciones
// pendientes; entonces se recargan las tarjetas para ver la nueva.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'posts-synced') {
      console.log('Publicaciones sincronizadas, recargando...');
      loadPostsFromNetwork();
    }

    // Si el Service Worker no pudo enviar, se muestra el motivo.
    if (event.data && event.data.type === 'sync-error') {
      console.error('No se pudo enviar la publicación:', event.data.message);
      // Sin internet es normal que falle: se reintentará al reconectar.
      if (navigator.onLine) {
        showMessage('Error al enviar: ' + event.data.message);
      }

      // NUEVO: si Chrome cree que hay internet pero no lo hay, el evento
      // 'online' nunca llega; por eso se reintenta cada 15 segundos.
      clearTimeout(retryTimer);
      retryTimer = setTimeout(function() {
        retryPendingSync('reintento');
      }, 15000);
    }
  });
}


/* ================================
   5) REINTENTAR AL RECUPERAR LA CONEXIÓN
================================ */

// NUEVO: Chrome a veces NO dispara el 'sync' al reconectar:
//  - Si desconectas el Wi-Fi/cable y Chrome no se da cuenta (pasa con
//    adaptadores virtuales: VPN, VirtualBox, Hyper-V, WSL), dispara el sync
//    sin internet, falla y el siguiente reintento tarda ~5 minutos o más.
//  - Con la casilla "Offline" de DevTools el sync a veces no se vuelve a disparar.
// Por eso, cuando la página detecta que volvió el internet (evento 'online'),
// al abrirla, o 15 s después de un error, si hay publicaciones en la cola se
// le pide al Service Worker que las envíe en ese momento.
function retryPendingSync(reason) {
  if (!('serviceWorker' in navigator) || !('SyncManager' in window) ||
      typeof readAllData !== 'function') {
    return;
  }

  readAllData('sync-posts')
    .then(function(pending) {
      if (pending.length === 0) {
        return;
      }
      console.log('[' + reason + '] Hay ' + pending.length +
        ' publicación(es) pendiente(s), se piden enviar');
      return navigator.serviceWorker.ready.then(function(sw) {
        // Se le pide al Service Worker que envíe la cola en este momento.
        sw.active.postMessage({ type: 'flush-posts' });
        // Y se deja registrado el sync por si la página se cierra antes.
        return sw.sync.register('sync-new-posts');
      });
    })
    .catch(function(err) {
      console.error('No se pudo reintentar la sincronización:', err);
    });
}

var retryTimer = null;

window.addEventListener('online', function() {
  showMessage('Conexión recuperada, sincronizando...');
  retryPendingSync('online');
});

window.addEventListener('offline', function() {
  showMessage('Sin conexión: los posts nuevos se enviarán al reconectar');
});

// Al abrir la página, por si quedó algo pendiente de una visita anterior.
if (navigator.onLine) {
  retryPendingSync('inicio');
}
