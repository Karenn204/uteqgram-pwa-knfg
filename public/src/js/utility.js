// Abre la base de datos llamada 'posts-store'.
// La función se ejecuta cuando se necesita crear o actualizar la estructura.
// CORRECCIÓN: la librería idb.js se expone como "idb" (self.idb), no como "db".
//
// CORRECCIÓN (Background Sync): el almacén 'sync-posts' se crea AQUÍ y no en
// feed.js, porque este archivo lo usan tanto la página como el Service Worker
// (sw.js hace importScripts de utility.js). Además se sube la versión a 2:
// tu navegador ya tiene 'posts-store' en versión 1, y con la misma versión
// la función de abajo NO se vuelve a ejecutar, así que 'sync-posts' nunca
// se habría creado.
var dbPromise = idb.open('posts-store', 2, function(db) {

    // Almacén con las publicaciones descargadas de Firebase (para offline).
    if (!db.objectStoreNames.contains('posts')) {
        db.createObjectStore('posts', { keyPath: 'id' });
    }

    // Almacén con las publicaciones nuevas que esperan enviarse a Firebase.
    if (!db.objectStoreNames.contains('sync-posts')) {
        db.createObjectStore('sync-posts', { keyPath: 'id' });
    }
});

// Función para guardar información en un almacén de objetos.
// 'st' representa el nombre del almacén (por ejemplo, 'posts').
// 'data' es el objeto con los datos que se quieren guardar.
function writeData(st, data) {

    // Espera a que la base de datos se abra correctamente.
    return dbPromise.then(function(db) {

        // Crea una transacción de tipo 'readwrite',
        // que permite leer y modificar los datos.
        var tx = db.transaction(st, 'readwrite');

        // Obtiene el almacén de objetos especificado en 'st'.
        var store = tx.objectStore(st);

        // Guarda el objeto 'data' en el almacén.
        // Si ya existe un registro con el mismo id, lo actualiza.
        store.put(data);

        // Devuelve una promesa que se resuelve cuando
        // la transacción se completa correctamente.
        return tx.complete;
    });
}

// Función para leer todos los datos de un almacén de objetos.
// 'st' representa el nombre del almacén que queremos consultar,
// por ejemplo, 'posts'.
function readAllData(st) {

    // Espera a que la base de datos se abra correctamente.
    return dbPromise.then(function(db) {

        // Crea una transacción de solo lectura ('readonly').
        // Esto permite consultar datos sin modificarlos.
        var tx = db.transaction(st, 'readonly');

        // Obtiene el almacén de objetos especificado en 'st'.
        var store = tx.objectStore(st);

        // Obtiene todos los registros almacenados
        // y devuelve una promesa con los resultados.
        return store.getAll();
    });
}

// Función para eliminar todos los datos de un almacén de objetos.
// 'st' representa el nombre del almacén cuyos datos queremos borrar.
function clearAllData(st) {

    // Espera a que la base de datos se abra correctamente.
    return dbPromise.then(function(db) {

        // Crea una transacción de lectura y escritura ('readwrite'),
        // necesaria porque se van a eliminar datos.
        var tx = db.transaction(st, 'readwrite');

        // Obtiene el almacén de objetos especificado en 'st'.
        var store = tx.objectStore(st);

        // Elimina todos los registros del almacén,
        // pero conserva el almacén y su estructura.
        store.clear();

        // Devuelve una promesa que se resuelve cuando
        // la transacción termina correctamente.
        return tx.complete;
    });
}

// Función para eliminar un registro específico de un almacén de objetos.
// 'st' representa el nombre del almacén (por ejemplo, 'posts').
// 'id' representa el identificador del registro que queremos eliminar.
function deleteItemFromData(st, id) {

    // Espera a que la base de datos se abra correctamente.
    return dbPromise.then(function(db) {

        // Crea una transacción de lectura y escritura ('readwrite'),
        // necesaria para poder eliminar datos.
        var tx = db.transaction(st, 'readwrite');

        // Obtiene el almacén de objetos especificado en 'st'.
        var store = tx.objectStore(st);

        // Elimina el registro cuyo identificador coincide con 'id'.
        store.delete(id);

        // Devuelve una promesa que se resuelve cuando
        // la transacción termina correctamente.
        return tx.complete;

    // Se ejecuta cuando la transacción finaliza correctamente.
    }).then(function() {

        // Muestra un mensaje en la consola indicando que el registro
        // se eliminó correctamente.
        console.log('Item deleted!');
    });
}