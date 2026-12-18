# A Dúo

Una sala privada para escuchar música de a dos. Cada persona entra con su correo mediante Cloudflare Access y puede manejar la reproducción desde su teléfono o computadora.

![Dos gatos con auriculares frente al atardecer](public/atardecer.svg)

## Escuchar juntos

1. Abran la misma dirección. **Copiar enlace** copia la URL de la sala sin datos de sesión.
2. Peguen una canción de YouTube, YouTube Music o Spotify. También se puede pegar el enlace de una playlist pública o no listada de YouTube o YouTube Music.
3. La primera canción empieza automáticamente. Si el navegador bloquea el sonido, pulsen **Activar audio en este dispositivo**. Con una lista en curso, los nuevos temas quedan al final.
4. Usen los controles compartidos para cambiar de canción, pausar o adelantar. En una transmisión de YouTube, **Ir al vivo** vuelve al directo. La papelera quita un tema de la lista.
5. Escriban en **Notitas**. Cada persona puede borrar sus propios mensajes. La campana activa o silencia el sonido de los mensajes nuevos en ese dispositivo. Para habilitar el audio, primero hay que tocar la página o usar el teclado. Se conservan las últimas 100 notas y hasta 500 canciones en la cola.
6. **Nuestras playlists** guarda las listas importadas. Pulsá **+** para guardar la cola con un nombre. Al abrir una lista, se reproduce desde el comienzo. Si ya está completa en la cola, se reutiliza. Al quitar una playlist guardada, las canciones de la cola se conservan.
7. **Lo más reproducido** reúne los cinco temas con más escuchas de la sala desde la incorporación de esta función. La misma reproducción en dos equipos cuenta una vez. Las pausas y los saltos mantienen la cuenta. Tocá un tema para volver a escucharlo.
8. Tocá **Actualizar** arriba a la derecha y confirmá para recargar las dos pantallas conectadas. Cada pestaña recupera sus propios borradores y la sala mantiene la posición de la canción mientras se reconectan. Cuando hay una versión nueva, aparece un aviso. Podés elegir **Más tarde** y volver a abrirlo con el mismo botón.

Los [reproductores de YouTube](https://developers.google.com/youtube/iframe_api_reference) y [Spotify](https://developer.spotify.com/documentation/embeds/references/iframe-api) entregan el audio en cada dispositivo. La sincronización es aproximada y depende de la conexión, la disponibilidad, la publicidad y los permisos del navegador. Algunos videos impiden la reproducción insertada y [Spotify puede limitar la escucha a una muestra](https://developer.spotify.com/documentation/embeds/tutorials/troubleshooting).

Las playlists se leen desde la página pública de YouTube. Se omiten los videos ocultos y se avisa cuando la plataforma solo entrega parte de la lista. El formato de esa página puede cambiar. No se importan playlists de Spotify.

## Desarrollo local

Con Node.js 26, ejecutá `npm ci`. Para el desarrollo local, creá un archivo `.dev.vars` con `ACCESO=local` y ejecutá `npm run dev`. Abrí `http://127.0.0.1:5196/` y `http://127.0.0.1:5196/?prueba=2` para probar dos identidades ficticias. El modo local está limitado al desarrollo en la interfaz de bucle local y se elimina de la compilación de producción.

Ejecutá `npm test` y `npm run build` para verificar los cambios.

## Publicación

El Worker valida la firma, la audiencia, el emisor, el vencimiento y el correo de cada sesión. Un Durable Object mantiene la cola, las playlists guardadas, las reproducciones y las notas en SQLite y actualiza las dos pantallas por WebSocket. Los correos se mantienen en la configuración privada. El servicio guarda el nombre del remitente con cada nota.

Para desplegar una copia, elegí un nombre de Worker propio en `cloudflare.config.ts` y protegé el dominio con una aplicación de Cloudflare Access que admita solamente los dos correos elegidos. En GitHub Actions configurá la variable `CLOUDFLARE_ACCOUNT_ID`, el secreto `CLOUDFLARE_API_TOKEN` y el secreto `CONFIGURACION_SALA`. Este último contiene un objeto JSON con el emisor HTTPS de Access en `emisor`, el identificador de la aplicación en `audiencia` y dos objetos con `correo` y `nombre` en el arreglo `usuarios`.

Cada push a `main` verifica el proyecto y publica la compilación con la configuración como secreto del Worker. No incluyas credenciales ni datos personales en los archivos versionados.
