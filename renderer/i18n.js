/* Traducción es → en. El código está en español; con idioma "en" se traducen los textos exactos del DOM. */
(function () {
  const D = {
    'Instalar las actualizaciones solas': 'Install updates automatically', 'Instalar ahora': 'Install now',
    'No encuentro ninguna versión publicada. Si el repositorio es privado, hazlo público.': 'No published release found. If the repository is private, make it public.',
    'Descargando e instalando…': 'Downloading and installing…', 'Instalada. Boya se reinicia en unos segundos.': 'Installed. Boya restarts in a few seconds.',
    'Descarga la última versión de tu repositorio de GitHub (el zip, o el instalador si Boya está instalada), comprueba su huella SHA-256 y reinicia Boya. Solo se instalan versiones de ese repositorio: protege tu cuenta de GitHub con verificación en dos pasos.': 'Downloads the latest version from your GitHub repository (the zip, or the installer if Boya is installed), checks its SHA-256 fingerprint and restarts Boya. Only versions from that repository are installed: protect your GitHub account with two-step verification.',
    'esta versión no trae lo necesario para instalarse sola.': 'this version does not include what it needs to install itself.',
    'Hacer sonar': 'Ring phone', 'Parar sonido': 'Stop sound', 'Enviar': 'Send', 'Abrir': 'Open', 'Mostrar ntfy': 'Show ntfy', 'Ocultar ntfy': 'Hide ntfy',
    'Enviar un texto o enlace al móvil': 'Send a text or link to the phone', 'Tu respuesta…': 'Your reply…', 'Responder': 'Reply', 'Descartar': 'Dismiss',
    'Descartar en el móvil': 'Dismiss on the phone', 'Esperando a Boya Móvil 1.1 o superior…': 'Waiting for Boya Móvil 1.1 or later…',
    'El móvil no está conectado ahora.': 'The phone is not connected right now.', 'Ese aviso ya no está.': 'That alert is gone.',
    'No se pudo enviar la orden.': 'Could not send the command.', 'Enviado al móvil.': 'Sent to the phone.', 'Respuesta enviada.': 'Reply sent.',
    'Copiado.': 'Copied.', 'Texto del móvil copiado': 'Phone text copied',
    'Abrir WhatsApp': 'Open WhatsApp', 'Abrir descarga': 'Open download', 'Abrir el lanzador': 'Open the launcher', 'Abrir la isla': 'Open the island',
    'Actualizaciones': 'Updates', 'Ajustes': 'Settings', 'Ajustes de pantalla': 'Display settings', 'Ajustes de sonido': 'Sound settings',
    'Ajustes importados.': 'Settings imported.', 'Al hacer clic': 'On click', 'Al pasar el ratón': 'On hover', 'Al pausar la música': 'When music is paused',
    'Al tocar un aviso de WhatsApp se abre WhatsApp. Guía de MacroDroid en el LEEME.': 'Tapping a WhatsApp alert opens WhatsApp. MacroDroid guide in the README.',
    'Ancha': 'Wide', 'Ancho': 'Width', 'Animaciones': 'Animations', 'Anterior': 'Previous', 'Apps': 'Apps', 'Apps (volumen por aplicación)': 'Apps (per-app volume)',
    'Apps ocultas (pulsa para volver a mostrarlas):': 'Hidden apps (click to show again):', 'Arrancando…': 'Starting…', 'Artista': 'Artist', 'Aspecto': 'Appearance',
    'Atajos de teclado': 'Keyboard shortcuts', 'Avisar al cambiar de canción': 'Notify on song change', 'Avisar al cambiar de salida de audio': 'Notify when audio output changes',
    'Avisar de batería baja': 'Notify on low battery', 'Avisar de versiones nuevas': 'Notify about new versions', 'Avisos del móvil': 'Phone alerts',
    'Avisos y sistema': 'Alerts and system', 'Azul': 'Blue', 'Añade Ctrl, Alt, Mayús o Win a la combinación.': 'Add Ctrl, Alt, Shift or Win to the combination.',
    'Añadir app': 'Add app', 'Añadir carpeta': 'Add folder', 'Barra al cambiar el brillo': 'Bar when brightness changes', 'Barra al cambiar el volumen': 'Bar when volume changes',
    'Batería': 'Battery', 'Batería (si no está enchufado)': 'Battery (when unplugged)', 'Batería del móvil': 'Phone battery', 'Dock': 'Dock', 'Dock (apps fijadas)': 'Dock (pinned apps)', 'Auto-ocultar': 'Auto-hide', 'Tamaño del dock': 'Dock size', 'Pequeño': 'Small',
    'El dock sale abajo, sobre la barra de Windows (que no se toca). Con «Auto-ocultar» aparece al llevar el ratón al borde inferior. Muestra las mismas apps que el Lanzador y, debajo de cada una, puntos por cada ventana abierta (clic: abrir, traer o minimizar). Añade con «+», reordena arrastrando y usa el clic derecho para ver ventanas, cerrar o quitar.': 'The dock sits at the bottom, above the Windows taskbar (which is left untouched). With «Auto-hide» it appears when you move the mouse to the bottom edge. It shows the same apps as the Launcher and, under each one, a dot per open window (click: open, bring to front or minimize). Add with «+», reorder by dragging, and right-click to see windows, close or remove.', 'Mostrar las apps abiertas': 'Show open apps', 'Zona Wi-Fi del móvil': 'Phone hotspot', 'Permitido en cualquier red': 'Allowed on any network', 'Solo en las redes que Windows marcó como privadas': 'Only on networks Windows marked as private', 'Permitir en cualquier red': 'Allow on any network',
    'Windows pedirá permiso de administrador…': 'Windows will ask for administrator permission…', 'Listo: Boya Móvil ya puede conectar desde la zona Wi-Fi.': 'Done: Boya Mobile can now connect from the hotspot.', 'No se cambió nada (permiso denegado).': 'Nothing changed (permission denied).', 'No se pudo crear la regla.': 'Could not create the rule.',
    'Si usas el móvil como router y el PC está conectado a su zona Wi-Fi, Windows suele bloquear la conexión. Este botón crea una regla que solo deja entrar a tu red local y solo en el puerto de Boya Móvil.': 'If you use your phone as a router and the PC is on its hotspot, Windows usually blocks the connection. This button creates a rule that only lets your local network in, only on the Boya Mobile port.', 'Vista previa de las ventanas': 'Window previews', 'Dock en las otras pantallas': 'Dock on other screens', 'En las otras pantallas mostrar': 'On other screens show', 'Solo apps de esa pantalla': 'Only apps on that screen', 'Todas las del dock': 'All dock apps', 'Batería baja': 'Low battery', 'Batería muy baja': 'Very low battery', 'Bordes': 'Corners',
    'Boya: música y volumen sin respuesta': 'Boya: music and volume not responding', 'Brillo': 'Brightness', 'Buscando…': 'Checking…', 'Buscar ahora': 'Check now',
    'Buscar aplicaciones… (Enter abre la primera)': 'Search apps… (Enter opens the first)', 'Cargando': 'Charging', 'Centro': 'Center', 'Claro': 'Light',
    'Clic derecho en un favorito para quitarlo.': 'Right-click a favorite to remove it.', 'Color': 'Color', 'Color propio': 'Custom color', 'Como Windows': 'Like Windows',
    'Comportamiento': 'Behavior', 'Con batería': 'On battery',
    'Con «Nunca» la isla se cierra con el atajo (Ctrl+Alt+T por defecto) o desde la bandeja. La batería solo sale en portátiles.': 'With “Never” the island closes with the shortcut (Ctrl+Alt+T by default) or from the tray. Battery only shows on laptops.',
    'Conectado': 'Connected', 'Conectado: esperando avisos del móvil': 'Connected: waiting for phone alerts', 'Contraste': 'Contrast', 'Copia de seguridad': 'Backup', 'Copiar': 'Copy',
    'Copiar diagnóstico': 'Copy diagnostics', 'Cuadrados': 'Squares', 'Derecha': 'Right', 'Diagnóstico copiado: pégalo donde lo necesites.': 'Diagnostics copied: paste it wherever you need.',
    'Distancia al borde de arriba': 'Distance from top edge', 'Duración de los avisos': 'Alert duration', 'Ecualizador animado': 'Animated equalizer', 'El puente se ha reiniciado': 'The bridge restarted',
    'En pausa': 'Paused', 'Encoger al sacar el ratón': 'Shrink when the mouse leaves', 'Enter abre la primera · ↑ ↓ para elegir': 'Enter opens the first · ↑ ↓ to choose',
    'Enviando prueba…': 'Sending test…', 'Enviar prueba': 'Send test', 'Equipo': 'System', 'Esa tecla no se puede usar como atajo.': 'That key can’t be used as a shortcut.',
    'Escribe un repositorio válido, por ejemplo usuario/boya.': 'Enter a valid repository, e.g. user/boya.', 'Escribe el repositorio así: usuario/nombre (por ejemplo KobaraKun/Boya-Movil).': 'Write the repository like this: user/name (for example KobaraKun/Boya-Movil).', 'Estado': 'Status', 'Estrecha': 'Narrow', 'Explorador de Windows': 'Windows Explorer',
    'Exportar ajustes…': 'Export settings…', 'Formato de hora': 'Time format', 'Funcionando': 'Running', 'Generar otro': 'Generate new', 'Grande': 'Large', 'Hasta clic': 'Until click',
    'Iconos reales de cada programa': 'Real icon of each program', 'Idioma': 'Language', 'Idioma de la interfaz': 'Interface language', 'Importar ajustes…': 'Import settings…',
    'Iniciar con Windows': 'Start with Windows', 'Intro': 'Enter', 'Isla compacta': 'Compact island', 'Izquierda': 'Left', 'Lanzador': 'Launcher',
    'La rueda actúa sobre la isla cerrada. Si la ocultas, vuelve con los avisos o con el atajo.': 'The wheel acts on the closed island. If hidden, it returns with alerts or the shortcut.',
    'Los cambios se guardan al momento.': 'Changes are saved instantly.', 'Memoria': 'Memory', 'Mezclador de Windows': 'Windows mixer', 'Mostrar / ocultar la isla': 'Show / hide the island',
    'Mostrar canción': 'Show song', 'Mostrar el reloj': 'Show the clock', 'Mostrar la portada': 'Show the cover', 'Mostrar letra de canciones': 'Show song lyrics', 'Mostrar segundos': 'Show seconds',
    'Mostrar solo las que suenan': 'Show only apps playing sound', 'Muy separada': 'Far', 'Móvil': 'Phone', 'Música': 'Music', 'Música y Ajustes siempre se ven.': 'Music and Settings are always visible.',
    'Música y volumen': 'Music and volume', 'Nada sonando': 'Nothing playing', 'Naranja': 'Orange', 'Ninguna': 'None', 'Ninguna aplicación está usando audio ahora.': 'No app is using audio right now.',
    'No se pudo enviar. ¿Hay internet?': 'Could not send. Is there internet?', 'No se pudo guardar el cambio.': 'Could not save the change.', 'Normales': 'Normal', 'Nunca': 'Never',
    'Esconder con apps a pantalla completa': 'Hide with fullscreen apps',
    'Con un juego, un vídeo o F11 a pantalla completa, la isla y el dock de esa pantalla se esconden y vuelven solos al salir.': 'With a game, video or F11 fullscreen, the island and the dock on that screen hide and come back by themselves when you leave.',
    'Estilo del panel de música': 'Music panel style', 'Clásico': 'Classic',
    'Dejar que el móvil cambie estos ajustes': 'Let the phone change these settings',
    'Desde Boya Móvil (pantalla «Control remoto»). No puede tocar atajos, repositorios de actualización, rutas de apps ni la clave del enlace.': 'From Boya Mobile ("Remote control" screen). It cannot touch shortcuts, update repositories, app paths or the link key.',
    'Fuente': 'Font', 'Iconos de las pestañas': 'Tab icons', 'Al abrir y cerrar la isla': 'When opening and closing', 'Al cambiar de pestaña': 'When switching tabs',
    'Color de fondo': 'Background color', 'Color del texto': 'Text color', 'Fondo de la isla': 'Island background', 'Oscurecer la imagen': 'Darken the image', 'Desenfoque de la imagen': 'Image blur', 'Aceptar archivos del móvil': 'Accept files from the phone', 'Menú «Enviar a» del Explorador (Boya → móvil)': 'Explorer “Send to” menu (Boya → phone)', 'Bloquear, suspender y apagar desde el móvil': 'Lock, sleep and shut down from the phone', 'Ninguno': 'None',
    'Avisar al móvil: PC suspendido o apagado': 'Alert the phone: PC suspended or shut down', 'Portapapeles: enviar al móvil lo que copio': 'Clipboard: send what I copy to the phone', 'Portapapeles: no enviar lo que parezca contraseña': 'Clipboard: skip anything that looks like a password',
    'Esconder / mostrar Boya del todo': 'Hide / show Boya completely',
    'Dejar que el móvil controle el PC': 'Let the phone control the PC',
    'Avisar al móvil: batería del PC baja': 'Alert the phone: PC battery low',
    'Avisar al móvil: temperatura alta': 'Alert the phone: high temperature',
    'Avisar al móvil: descarga terminada': 'Alert the phone: download finished',
    'Gráfica': 'Graphics',
    'Controlando desde el móvil': 'Controlled from the phone', 'En pausa: estás usando tú el PC': 'Paused: you are using the PC', 'En pausa: usas tú el PC': 'Paused: you are using it', 'Cortar control': 'Stop control', 'Usar el ratón y el teclado desde el móvil (lo aceptas aquí cada vez)': 'Use the mouse and keyboard from the phone (you accept it here every time)',
    'Ver pantalla': 'View screen', 'Petición enviada: acéptala en el móvil.': 'Request sent: accept it on the phone.', 'Está desactivado en Ajustes → Pantalla y control.': 'It is turned off in Settings → Screen and control.', 'Dejar que el móvil enseñe su pantalla en este PC': 'Let the phone show its screen on this PC',
    'Compartiendo pantalla': 'Sharing screen', 'Compartiendo la pantalla': 'Sharing the screen', 'Dejar de compartir': 'Stop sharing', 'Gráfica que codifica': 'Encoding GPU',
    'Fluidez': 'Smoothness', 'Vídeo': 'Video', 'El procesador': 'The processor', 'Por hardware': 'Hardware', 'Sin datos': 'No data', 'Sin gráfica: gasta más': 'No GPU: uses more power',
    'Windows no dice cuál': 'Windows doesn’t say which', 'Midiendo…': 'Measuring…', 'Pantalla quieta': 'Screen is still',
    'Dejar que el móvil vea la pantalla del PC (pide permiso cada vez)': 'Let the phone view the PC screen (asks every time)',
    'Compartir pantalla: codificar con la gráfica NVIDIA si el PC la tiene': 'Screen sharing: encode with the NVIDIA GPU if the PC has one',
    'Temperatura': 'Temperature',
    'Encogerse con una ventana debajo': 'Shrink when a window is underneath', 'La isla se queda en una pastillita que el ratón atraviesa, para poder agarrar la ventana. Deja el ratón quieto encima y vuelve a salir. En ella se ven la canción, la batería si queda menos del 20 % y cuántos avisos del móvil no has visto.': 'The island becomes a tiny pill the mouse goes through, so you can grab the window. Rest the mouse on it and it comes back. It shows the song, the battery when it is below 20% and how many phone notifications you have not seen.',
    'Segunda pantalla': 'Second screen', 'Usar el móvil como otra pantalla': 'Use the phone as another screen',
    'Hay que instalar un monitor virtual, una sola vez. Se enciende al usarlo y se apaga al salir.': 'A virtual monitor has to be installed, just once. It turns on when you use it and off when you leave.', 'Si vas a actualizar la gráfica, quítala antes': 'Remove it before updating your graphics driver',
    'Si la pantalla se queda en negro': 'If the screen stays black', 'Ver guía': 'View guide', 'Instalar': 'Install', 'Instalando…': 'Installing…', 'Quitando…': 'Removing…',
    'Lista. Ábrela desde el móvil: Ver el PC → Ampliar.': 'Ready. Open it from the phone: View the PC → Extend.', 'Quitada. El PC está como antes.': 'Removed. The PC is as it was.',
    'No se ha podido instalar. El PC está como antes.': 'Could not install it. The PC is as it was.', 'No has confirmado que veías la pantalla, así que se ha quitado.': 'You did not confirm you could see the screen, so it was removed.',
    'No se ha podido preparar la carpeta del controlador.': 'Could not prepare the driver folder.', 'No se ha podido descargar. Mira si hay internet.': 'Could not download it. Check your internet connection.',
    'La descarga no es la original. No se ha instalado nada.': 'The download is not the original. Nothing was installed.', 'Windows no da por buena la firma. No se ha instalado nada.': 'Windows does not accept the signature. Nothing was installed.',
    'Windows no lo ha instalado.': 'Windows did not install it.', 'No se ha quitado del todo. Reinicia el PC y vuelve a probar.': 'It was not fully removed. Restart the PC and try again.',
    'Solo funciona en Windows de 64 bits (Intel o AMD).': 'Only works on 64-bit Windows (Intel or AMD).', 'No se ha cambiado nada (permiso denegado).': 'Nothing changed (permission denied).',
    'Pantalla y control': 'Screen and control', 'Cuando el móvil ve este PC': 'When the phone views this PC', 'Cortar si no se usa': 'Stop when idle', 'Ventana del móvil': 'Phone window', 'Tamaño al abrir': 'Size when opening', 'Mediana': 'Medium', 'La última': 'Last used', 'Abrir siempre encima': 'Always open on top', 'Botones de la barra': 'Bar buttons', 'Recientes': 'Recents', 'Encima': 'On top', 'Completa': 'Full screen', '«Dejar de controlar» sale siempre.': '“Stop controlling” is always shown.', 'Ratón sobre el móvil': 'Mouse over the phone', 'Velocidad de la rueda': 'Wheel speed', 'Clic derecho': 'Right click', 'Pulsación larga': 'Long press', 'Botón central': 'Middle button', 'Nada': 'Nothing', 'Atrás': 'Back', 'Inicio': 'Home', 'Avisos': 'Notifications', 'Siempre activo, no se puede quitar: permiso en cada sesión, Ctrl + Alt + F12 para cortar y corte al bloquear el PC. Estos ajustes solo se cambian aquí, no desde el móvil.': 'Always on, it can’t be removed: permission in every session, Ctrl + Alt + F12 to stop, and it stops when the PC is locked. These settings can only be changed here, not from the phone.',
    'Música, volumen, brillo, abrir la isla, cambiar de pestaña y abrir las apps que tengas fijadas en Boya. Nada de apagar, borrar ni abrir otras rutas.': 'Music, volume, brightness, opening the island, switching tabs and opening the apps pinned in Boya. No shutting down, deleting or opening other paths.',
    'Estilo de las pestañas': 'Tab style', 'Círculos': 'Circles', 'Subrayado': 'Underline',
    'Ocultar esta app': 'Hide this app', 'Ocultar la isla si no suena nada': 'Hide the island when nothing is playing', 'Opacidad del fondo': 'Background opacity', 'Orden de las pestañas': 'Tab order',
    'Oscuro': 'Dark', 'Pantalla': 'Display', 'Para ocultar una app (por ejemplo «Sonidos del sistema»), pulsa la ✕ que sale al pasar el ratón por su fila.': 'To hide an app (e.g. “System sounds”), click the ✕ that appears when hovering its row.',
    'Parado por un fallo': 'Stopped by an error', 'Pegada': 'Flush', 'Pequeña': 'Small', 'Pestañas visibles': 'Visible tabs', 'Portada': 'Cover', 'Posición': 'Position', 'Principal': 'Primary',
    'Procesador': 'Processor', 'Prueba enviada: debería salir como aviso en unos segundos.': 'Test sent: it should appear as an alert in a few seconds.', 'Pulsa la combinación…': 'Press the combination…',
    'Pulsa un atajo y escribe la nueva combinación. Retroceso lo quita, Esc cancela.': 'Click a shortcut and type the new combination. Backspace removes it, Esc cancels.',
    'Redonda': 'Round', 'Redondeados': 'Rounded', 'Reiniciando…': 'Restarting…', 'Reiniciar': 'Restart', 'Repositorio de GitHub': 'GitHub repository',
    'Reproduce algo en Spotify, YouTube…': 'Play something on Spotify, YouTube…', 'Reproducir / pausar': 'Play / pause', 'Rojo': 'Red', 'Rosa': 'Pink', 'Rueda del ratón = volumen': 'Mouse wheel = volume',
    'Rápidas': 'Fast', 'Salida': 'Output', 'Salida de audio': 'Audio output', 'Secundaria': 'Secondary', 'Según la hora': 'By time of day', 'Según la portada': 'From the cover', 'Separada': 'Spaced',
    'Siempre': 'Always', 'Siguiente': 'Next', 'Silenciar': 'Mute', 'Silenciar / activar sonido': 'Mute / unmute', 'Sin atajo': 'No shortcut', 'Sin conexión': 'Offline',
    'Sin conexión con ntfy': 'No connection to ntfy', 'Sin letra sincronizada': 'No synced lyrics', 'Sin portada': 'No cover', 'Sin resultados': 'No results', 'Sin título': 'Untitled', 'Solo la hora': 'Time only',
    'Solo mira la última versión publicada en GitHub; no descarga nada solo.': 'It only checks the latest version published on GitHub; it never downloads anything by itself.',
    'Sonido': 'Sound', 'Sonidos del sistema': 'System sounds', 'Tamaño': 'Size', 'Tema': 'Theme', 'Tema automático': 'Automatic theme', 'Tema copiado al portapapeles.': 'Topic copied to clipboard.',
    'Tema guardado. Pon el mismo en la app ntfy del móvil.': 'Topic saved. Use the same one in the ntfy phone app.', 'Tema nuevo. Cámbialo también en la app ntfy del móvil.': 'New topic. Change it in the ntfy phone app too.',
    'Texto mientras suena': 'Text while playing', 'Toca aquí para reiniciar': 'Click here to restart', 'Todo vuelve a funcionar': 'Everything works again', 'Tono': 'Hue', 'Tono del color': 'Color hue',
    'Translúcido': 'Translucent', 'Transparencia': 'Transparency', 'Tu tema privado: ponlo en la app ntfy del móvil': 'Your private topic: set it in the ntfy phone app', 'Título': 'Title',
    'Título y artista': 'Title and artist', 'Verde': 'Green', 'Violeta': 'Purple', 'Volumen por aplicación': 'Per-app volume', 'Volumen por app': 'Per-app volume', 'Volver a mostrar': 'Show again',
    'Boya Móvil (por Wi-Fi)': 'Boya Mobile (over Wi-Fi)', 'Boya Móvil: sin vincular': 'Boya Mobile: not linked', 'Boya Móvil: vinculado, esperando avisos': 'Boya Mobile: linked, waiting for alerts',
    'Boya Móvil: iniciando…': 'Boya Mobile: starting…', 'Vincular…': 'Link…', 'Ver QR…': 'Show QR…', 'Vincular móvil': 'Link phone', 'Mostrar QR': 'Show QR', 'Ocultar QR': 'Hide QR',
    'Desvincular': 'Unlink', '¿Seguro? Pulsa otra vez': 'Sure? Click again', 'Copiar código': 'Copy code', 'Móvil vinculado.': 'Phone linked.',
    'Código copiado: pégalo en Boya Móvil si no puedes escanear.': 'Code copied: paste it into Boya Mobile if you can’t scan.',
    'Instala Boya Móvil en el teléfono.': 'Install Boya Mobile on the phone.', 'Ábrela y pulsa «Escanear QR».': 'Open it and tap “Scan QR”.',
    'Móvil y PC en la misma red Wi-Fi.': 'Phone and PC on the same Wi-Fi network.',
    'El QR contiene la clave: no lo compartas. Se oculta solo a los 2 minutos.': 'The QR contains the key: don’t share it. It hides itself after 2 minutes.',
    'Los avisos viajan cifrados dentro de tu red; no pasan por internet. Windows puede pedir permiso en el cortafuegos la primera vez: acepta en «Redes privadas».': 'Alerts travel encrypted inside your network; they never go over the internet. Windows may ask for firewall permission the first time: allow it on “Private networks”.',
    'Repositorio de Boya Móvil': 'Boya Mobile repository', 'QR para descargar Boya Móvil': 'QR to download Boya Mobile', 'Ocultar QR de descarga': 'Hide download QR',
    'Escanéalo con la cámara del móvil: descarga el APK de Boya Móvil.': 'Scan it with the phone camera: it downloads the Boya Mobile APK.',
    'Al abrirlo, Android pedirá permitir instalar desde el navegador.': 'When opening it, Android will ask to allow installing from the browser.',
    'No encuentro tu red Wi-Fi: conecta el PC a ella para poder vincular.': 'I can’t find your Wi-Fi network: connect the PC to it to link.',
    'Conexiones': 'Connections', 'Comprobando…': 'Checking…', 'No disponible': 'Not available', 'Apagado': 'Off', 'Activado': 'On',
    'Ocultar este botón': 'Hide this button', 'Ocultar el botón de Wi-Fi': 'Hide the Wi-Fi button', 'Ocultar el botón de Bluetooth': 'Hide the Bluetooth button',
    'Los botones están ocultos. Vuelve a mostrarlos en Ajustes → Conexiones.': 'The buttons are hidden. Show them again in Settings → Connections.',
    'Ajustes de Wi-Fi': 'Wi-Fi settings', 'Ajustes de Bluetooth': 'Bluetooth settings',
    'Mostrar el botón de Wi-Fi': 'Show the Wi-Fi button', 'Mostrar el botón de Bluetooth': 'Show the Bluetooth button',
    'Los botones están en la pestaña Conexiones. Si no la quieres, ocúltala en «Pestañas visibles».': 'The buttons are in the Connections tab. If you don’t want it, hide it under “Visible tabs”.',
    'Avisar al conectar o desconectar dispositivos': 'Notify when devices connect or disconnect', 'Brillo en los bordes de la isla': 'Glow on the island edges',
    'Filtro de avisos del móvil': 'Phone alert filter', 'Pausar los avisos del móvil': 'Pause phone alerts', 'Pausar 1 hora': 'Pause 1 hour', 'Hasta mañana': 'Until tomorrow', 'Reanudar': 'Resume',
    'Cuando lleguen avisos del móvil, aquí aparecerán sus apps para que elijas cuáles mostrar.': 'When phone alerts arrive, their apps will appear here so you can choose which to show.',
    'Ocultar avisos con estas palabras': 'Hide alerts containing these words', 'Palabras que ocultan un aviso': 'Words that hide an alert',
    'Separa las palabras con comas. Con MacroDroid/ntfy el filtro por app funciona si el título del aviso es el nombre de la app.': 'Separate words with commas. With MacroDroid/ntfy the per-app filter works if the alert title is the app name.',
    'Ocultar': 'Hide', 'Añadir': 'Add', 'Quitar': 'Remove', 'Pequeña ': 'Small', 'Normal': 'Normal', 'Pantalla ': 'Display ', 'Subir': 'Move up', 'Bajar': 'Move down',
    'Reproduciendo': 'Playing', 'Nunca ': 'Never', 'Brillo de pantalla': 'Screen brightness', 'Volumen': 'Volume', 'Cerrar': 'Close'
  };
  const R = [
    [/^Hay una versión nueva: (.+) \(tienes la (.+)\)\.$/, 'New version available: $1 (you have $2).'],
    [/^Estás al día \((.+)\)\.$/, 'You are up to date ($1).'],
    [/^No se pudo instalar: (.*)$/, 'Could not install: $1'],
    [/^Móvil: (.+)$/, 'Phone: $1'],
    [/^Codificador al (\d+) %$/, 'Encoder at $1%'],
    [/^Capturador rápido no disponible · (.+)$/, 'Fast capture unavailable · $1'],
    [/^móvil: (\d+) de (\d+)$/, 'phone: $1 of $2'],
    [/^pedidos: (\d+)$/, 'requested: $1'],
    [/^(.+) · Pantalla (\d+)( \(principal\))? · desde (?:hace (.+)|ahora)$/, (m, a, n, pr, t) => a + ' · Screen ' + n + (pr ? ' (main)' : '') + ' · ' + (t ? 'for ' + t : 'just now')],
    [/^No se pudo comprobar \((.+)\)\.$/, 'Could not check ($1).'],
    [/^Boya (.+) disponible$/, 'Boya $1 available'],
    [/^Abre Ajustes → Actualizaciones para descargarla$/, 'Open Settings → Updates to download it'],
    [/^Guardado en (.+)\. Incluye tu tema de ntfy: no lo compartas\.$/, 'Saved to $1. It includes your ntfy topic: don’t share it.'],
    [/^Quedan (\d+) h (\d+) min$/, '$1 h $2 min left'],
    [/^Ajustes importados\. (\d+) favorito\(s\) no existen en este PC\.$/, 'Settings imported. $1 favorite(s) don’t exist on this PC.'],
    [/^(Silenciar|Ocultar|Subir|Bajar) (.+)$/, (m, a, b) => ({ Silenciar: 'Mute', Ocultar: 'Hide', Subir: 'Move up', Bajar: 'Move down' }[a]) + ' ' + b],
    [/^(\d)\. (.+)$/, (m, n, name) => n + '. ' + (Object.prototype.hasOwnProperty.call(D, name) ? D[name] : name)],
    [/^Boya Móvil: el puerto (\d+) está ocupado$/, 'Boya Mobile: port $1 is in use'],
    [/^Boya Móvil: último aviso hace un momento$/, 'Boya Mobile: last alert just now'],
    [/^Boya Móvil: último aviso hace (\d+) (min|h)$/, 'Boya Mobile: last alert $1 $2 ago'],
    [/^Avisos del móvil en pausa hasta las (.+)\.$/, 'Phone alerts paused until $1.'],
    [/^Encendido: (.+)$/, 'Plugged in: $1']
  ];
  let lang = 'es';
  const ATTRS = ['title', 'placeholder', 'aria-label'];
  function tr(s) {
    const k = s.trim(); if (!k) return s;
    const lead = s.slice(0, s.indexOf(k)), trail = s.slice(s.indexOf(k) + k.length);
    if (Object.prototype.hasOwnProperty.call(D, k)) return lead + D[k] + trail;
    for (const [re, to] of R) if (re.test(k)) return lead + k.replace(re, to) + trail;
    return s;
  }
  const origT = new WeakMap(), origA = new WeakMap();
  function node(n) {
    if (n.nodeType === 3) {
      const o = origT.get(n);
      if (o !== undefined && n.nodeValue === o.en) return;     // ya traducido por nosotros
      if (lang !== 'en') { origT.delete(n); return; }
      const en = tr(n.nodeValue); if (en !== n.nodeValue) { origT.set(n, { es: n.nodeValue, en }); n.nodeValue = en; }
    } else if (n.nodeType === 1) {
      if (n.tagName === 'SCRIPT' || n.tagName === 'STYLE') return;
      for (const a of ATTRS) if (n.hasAttribute(a)) {
        const m = origA.get(n) || {}, cur = n.getAttribute(a);
        if (m[a] && m[a].en === cur) continue;
        if (lang !== 'en') { delete m[a]; continue; }
        const en = tr(cur); if (en !== cur) { m[a] = { es: cur, en }; n.setAttribute(a, en); origA.set(n, m); }
      }
      for (const c of n.childNodes) node(c);
    }
  }
  function restore(n) {
    if (n.nodeType === 3) { const o = origT.get(n); if (o && n.nodeValue === o.en) n.nodeValue = o.es; origT.delete(n); }
    else if (n.nodeType === 1) {
      const m = origA.get(n);
      if (m) for (const a in m) if (n.getAttribute(a) === m[a].en) n.setAttribute(a, m[a].es);
      origA.delete(n);
      for (const c of n.childNodes) restore(c);
    }
  }
  let obs = null;
  function start() {
    if (obs) return;
    obs = new MutationObserver(list => {
      obs.disconnect();
      for (const m of list) {
        if (m.type === 'characterData') node(m.target);
        else if (m.type === 'childList') m.addedNodes.forEach(node);
        else if (m.type === 'attributes') { const mm = origA.get(m.target); if (!mm || !mm[m.attributeName] || mm[m.attributeName].en !== m.target.getAttribute(m.attributeName)) node(m.target); }
      }
      watch();
    });
    watch();
  }
  function watch() { obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); }
  function setLang(l) {
    l = l === 'en' ? 'en' : 'es';
    if (l === lang && (l === 'es' || obs)) { if (l === 'en') node(document.body); return; }
    lang = l;
    if (obs) obs.disconnect();
    if (l === 'en') { node(document.body); document.documentElement.lang = 'en'; }
    else { restore(document.body); document.documentElement.lang = 'es'; }
    if (!obs) start(); else watch();
  }
  window.I18N = { setLang, tr, apply: root => { if (lang === 'en') { if (obs) obs.disconnect(); node(root || document.body); if (obs) watch(); } }, get lang() { return lang; } };
})();
