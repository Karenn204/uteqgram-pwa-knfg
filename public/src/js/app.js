// Guarda el aviso de instalación para mostrarlo cuando el usuario
// pulse el botón "+" (ver openCreatePostModal en feed.js).
// CORRECCIÓN: esta variable no existía; feed.js la usaba y fallaba.
window.deferredPrompt = null;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js')
    .then(function () {
      console.log('Service Worker registered!');
    });
}

// Chrome lanza este evento cuando la app se puede instalar.
window.addEventListener('beforeinstallprompt', function (event) {
  console.log('beforeinstallprompt fired');

  // Evita que Chrome muestre el aviso por su cuenta.
  event.preventDefault();

  // Lo guardamos para mostrarlo después.
  window.deferredPrompt = event;
  return false;
});
