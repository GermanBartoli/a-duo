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

## Nosotros

La página **Nosotros** (`/#nosotros`) mantiene el mismo reproductor que la sala. El contador suma días completos del calendario argentino. **Nuestra canción** inicia la reproducción compartida. Si YouTube rechaza el video configurado y hay una versión alternativa, la sala puede pasar a esa interpretación para los dos.

**Abrazo** y **Besito** muestran animaciones mientras los dos están conectados. El abrazo solicita una vibración cuando la página está visible y el dispositivo la permite. **Te extraño** deja además un sticker en el chat y muestra un aviso especial dentro de la sala. La campana controla el sonido.

En **Cartitas sorpresa**, elegí **Escribir**, una fecha y una hora de Argentina. El servidor guarda la carta y entrega al destinatario solamente los datos del sobre hasta que llegue la fecha. El remitente puede revisar sus envíos. La lectura se registra al abrirla.

## Música y notitas

- El corazón junto a una canción la guarda en las favoritas del usuario conectado. Los dos pueden escuchar ambas colecciones y cada persona edita la suya.
- **Para cada momento** incluye seis playlists compartidas. Usá el signo **+** de la fila de una canción para sumarla a una selección. Al abrir la selección podés quitar canciones o reproducirla.
- **Foto o GIF** admite JPG, PNG, WebP y GIF de hasta 8 MB. También se puede pegar una imagen en el campo de texto. **Voz** pide permiso para usar el micrófono y graba hasta tres minutos. Revisá la vista previa y elegí **Enviar** o **Cancelar**.
- Los archivos se guardan con la notita en la sala privada. Se quitan del almacenamiento activo junto con la notita al borrarla o salir del historial de 100 mensajes.

## Apariencia e instalación

Abrí el botón de apariencia de la cabecera para elegir tema claro, oscuro o del sistema, seleccionar un fondo o instalar A Dúo. Una foto de fondo queda guardada en el navegador de ese dispositivo. Elegir **Original** o **Atardecer** quita la foto local.

La aplicación instalada requiere conexión y una sesión válida. El servicio de instalación muestra un aviso si se pierde la red y no guarda copias de las páginas ni de los adjuntos. El aviso de versión incluye animaciones que respetan las preferencias de movimiento reducido.

## Pruebas y cobertura

Usá [Bun 1.5.0](https://bun.com/docs/installation) para las pruebas y conservá npm para los paquetes.

- `npm test` ejecuta las pruebas con Bun, aisladas por archivo. `npm run test:node` ejecuta los mismos casos con Node.js.
- `npm run lint` exige cero errores y advertencias.
- `npm run check` valida la configuración TypeScript de Cloudflare.
- `npm run fmt:check` revisa los archivos JavaScript y TypeScript nuevos o modificados desde `HEAD`. `npm run fmt` aplica el formato a esos archivos completos con finales CRLF.
- `npm run cobertura` exige un 100 % de líneas y funciones en los módulos medidos por Bun y genera `coverage/lcov.info`. Los archivos que no se cargan quedan fuera del cálculo.
- `npm run verificar` ejecuta en paralelo el análisis, los tipos y las pruebas con cobertura. GitHub Actions también verifica el formato antes de publicar.

En una copia nueva sin hooks previos, ejecutá `git config --local core.hooksPath .githooks` una vez. El control previo al commit comprueba el código y el formato de los archivos preparados sin modificar el índice. Si ya usás otros hooks, integrá `.githooks/pre-commit` en tu flujo.

## Desarrollo local

Con Node.js 26, ejecutá `npm ci`. Para el desarrollo local, creá un archivo `.dev.vars` con `ACCESO=local` y ejecutá `npm run dev`. Abrí `http://127.0.0.1:5196/` y `http://127.0.0.1:5196/?prueba=2` para probar dos identidades ficticias. El modo local está limitado al desarrollo en la interfaz de bucle local y se elimina de la compilación de producción.

Para personalizar **Nosotros**, agregá en `.dev.vars` una variable `HISTORIA` con un JSON entre comillas simples. Incluí `inicio` en formato AAAA-MM-DD, `titulo`, `artista` y `url`. Opcionalmente, `enVivo` admite una segunda URL de YouTube para la misma canción.

Ejecutá `npm test` y `npm run build` para verificar los cambios.

## Publicación

El Worker valida la firma, la audiencia, el emisor, el vencimiento y el correo de cada sesión. Un Durable Object mantiene la cola, las playlists guardadas, las reproducciones y las notas en SQLite y actualiza las dos pantallas por WebSocket. Los correos se mantienen en la configuración privada. El servicio guarda el nombre del remitente con cada nota.

Para desplegar una copia, elegí un nombre de Worker propio en `cloudflare.config.ts` y protegé el dominio con una aplicación de Cloudflare Access que admita solamente los dos correos elegidos. En GitHub Actions configurá la variable `CLOUDFLARE_ACCOUNT_ID`, el secreto `CLOUDFLARE_API_TOKEN` y el secreto `CONFIGURACION_SALA`. Este último contiene un objeto JSON con el emisor HTTPS de Access en `emisor`, el identificador de la aplicación en `audiencia` y dos objetos con `correo` y `nombre` en el arreglo `usuarios`.

Creá también el secreto `HISTORIA_SALA` en GitHub Actions con el JSON de `HISTORIA` sin las comillas exteriores. La fecha, los nombres y la canción elegida se envían únicamente a las sesiones autorizadas.

Cada push a `main` verifica el proyecto y publica la compilación con la configuración como secreto del Worker. No incluyas credenciales ni datos personales en los archivos versionados.
