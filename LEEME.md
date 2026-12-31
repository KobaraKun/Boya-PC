# Boya

Isla flotante para Windows 10/11, arriba y centrada en la pantalla. (Antes se llamaba Islet: al abrir Boya por primera vez copia tu configuración antigua, así que no pierdes ajustes ni favoritos.)

- **Música**: lee lo que suena en Windows (Spotify, YouTube en el navegador, etc.), muestra portada, el color de la isla sigue a la portada, y letra sincronizada (LRCLIB).
- **Sonido**: volumen maestro y silencio, con barra grande que aparece al cambiar el volumen. Botones para abrir los ajustes de sonido y el mezclador de Windows.
- **Atajos**: `Ctrl + Alt + T` abre o cierra la isla y `Ctrl + Alt + L` abre el lanzador (los dos se pueden cambiar en **Ajustes**). También puedes hacer clic en la isla. Salir: icono de la bandeja del sistema.

## 0.48.2 — la música, al día en el móvil
- Al cambiar de canción, de portada o al pausar, Boya avisa al móvil para que sus widgets se pongan al día solos (con Boya Móvil 1.29.1). El aviso no dice qué suena.
- Arreglo: al pausar en YouTube Music, la canción se quedaba sin título. Ahora sigue saliendo.

## 0.48.1 — la isla vuelve a salir al dejar el ratón encima
- Arreglo: con la isla encogida, dejar el ratón quieto encima no la sacaba. Ahora Boya mira ella misma dónde está el ratón (solo cuando anda por la isla) y no depende de que Windows se lo cuente.

## 0.48.0 — la pastillita cuenta más cosas
- Con la isla encogida, la pastillita enseña lo que pasa en ese momento. Si no pasa nada, se queda con la raya, como antes:
  - **Música**: se mueven unas barritas y la raya se va llenando con la canción.
  - **Batería**: solo si al portátil o al móvil le queda menos del 20 % y no está cargando. La del móvil tiene forma de móvil.
  - **Avisos del móvil sin ver**: solo el número, nunca de quién son ni qué dicen. Se quita al abrir la isla o al pulsar el aviso.
- Con el móvil como segunda pantalla, el botón **Inicio** abre el menú en la pantalla del móvil y no en la del portátil.
- Con la isla encogida, si alguien está viendo tu pantalla sale **un punto rojo que late** junto a la raya. Antes la raya se ponía roja, y con un color rojo elegido no se distinguía.

## 0.47.0 — la isla se aparta
- Cuando hay una ventana debajo, la isla cerrada se encoge a una **pastillita con una raya** que el ratón atraviesa: puedes hacer clic en las pestañas o agarrar la ventana por ahí y moverla.
- **Deja el ratón quieto encima** un momento y la isla vuelve a salir; al apartarlo, se encoge otra vez. Si haces clic o arrastras algo ahí, no se abre.
- Los avisos y el volumen siguen saliendo como siempre. Si alguien está viendo tu pantalla, también se nota.
- Se quita en *Ajustes → Comportamiento → Encogerse con una ventana debajo*, también desde el móvil.
- Para esto se mira solo dónde están las ventanas y si se pulsa el ratón en ese sitio; ni teclas ni contenido.

## 0.46.0 — el móvil como segunda pantalla
- **Ampliar**: el móvil puede ser otro monitor del PC. Arrastras una ventana hacia ese lado y se queda en el móvil; al salir, vuelve. Se abre desde Boya Móvil 1.27 → *Ver el PC* → *Ampliar*, y se acepta en el PC cada vez.
- Windows solo acepta un monitor nuevo si se lo da un controlador, así que hay que instalar uno, una sola vez: *Ajustes → Pantalla y control → Segunda pantalla*. Es [Virtual Display Driver](https://github.com/VirtualDrivers/Virtual-Display-Driver) 26.12.2 (licencia MIT, firmado por SignPath Foundation), que no es de Boya. Se descarga de su página oficial y solo se instala si su huella y su firma son las esperadas. Windows pide permiso de administrador para instalarlo y para quitarlo, no para usarlo.
- Solo está encendido mientras lo usas. Si Boya se cierra, se apaga solo.
- **Antes de actualizar la gráfica (AMD, NVIDIA o Intel), quítalo** desde el mismo sitio y vuelve a ponerlo después: si no, la pantalla puede quedarse en negro. Ahí mismo hay una guía para arreglarlo, y también está en el móvil. Al instalarlo, si no confirmas que ves la pantalla en 40 segundos, se quita solo.
- Si vas a desinstalar Boya, quita antes la segunda pantalla: el controlador no se va con ella.
- El controlador deja que cualquier programa del PC cambie los ajustes de ese monitor (no da acceso a tus archivos).

## 0.45.3 — el reproductor sale con su nombre
- Debajo del artista pone «Spotify» en vez de «SpotifyAB», y lo mismo con Edge, Firefox o el reproductor de Windows («Media Player»).

## 0.45.2 — se enseña el reproductor que suena de verdad
- Si hay varios reproductores abiertos, Boya elige el que está sonando, aunque Windows tenga marcado otro en pausa. Si no suena ninguno, se queda con el último, para que «seguir» no salte a otro.
- *Copiar diagnóstico* dice también qué reproductores ve Windows (solo el nombre de la app y si suena, nunca el título).

## 0.45.1 — la portada ya no se queda en la canción anterior
- Al pasar de canción, a veces se quedaba la portada de la anterior, en la isla, en el móvil y en el widget: Windows cambia el título antes que la imagen. Ahora Boya la vuelve a mirar durante unos segundos y la corrige.

## 0.45.0 — elegir la salida de sonido desde el móvil
- Con Boya Móvil 1.26, en «Ajustes del PC» se ve por dónde suena el PC y se puede cambiar de salida, igual que en la pestaña **Salida** de la isla. El móvil solo puede elegir una de las salidas que ya están activas, y respeta el interruptor «Dejar que el móvil controle el PC».

## 0.44.3 — «Equipo en vivo» sin huecos
- Al abrir «Equipo en vivo» en el móvil, la gráfica integrada, los GHz y la velocidad de internet desaparecían unos segundos: ahora se mantiene la última lectura hasta que llega la nueva.
- El procesador se mide más a menudo mientras miras «Equipo en vivo».

## 0.44.2 — frecuencia del procesador en el móvil
- «Equipo en vivo» de Boya Móvil 1.25 enseña también los GHz del procesador.

## 0.44.1 — datos del equipo completos en Windows en español
- La **velocidad de internet**, la temperatura del procesador y su frecuencia no salían si Windows no estaba en inglés: ahora se leen de una forma que no depende del idioma.
- En el móvil, «Equipo en vivo» recibe siempre las mismas gráficas: ya no pasa de dos a una y otra vez a dos. El procesador sale antes.

## 0.44.0 — ajustes de «Pantalla y control»
- Grupo nuevo en **Ajustes → Pantalla y control**, con lo de compartir pantalla que antes estaba mezclado en «Boya Móvil».
- **Ventana del móvil**: tamaño al abrir (pequeña, mediana, grande o la última que usaste), abrir siempre encima y qué botones salen en la barra.
- **Ratón sobre el móvil**: velocidad de la rueda, y qué hacen el clic derecho (atrás, pulsación larga o nada) y el botón central.
- **Cortar si no se usa**: 2, 5, 10 o 15 minutos cuando el móvil controla el PC. Solo se cambia en el PC.

## 0.43.0 — controlar el móvil desde el PC (con Boya Móvil 1.23)
- En la ventana de la pantalla del móvil hay un botón **Controlar**. El móvil pregunta cada vez y pide la huella o el PIN. Está **apagado de serie** y solo se enciende en el móvil.
- **Ratón**: clic es tocar, mantener es una pulsación larga, arrastrar desliza, la rueda mueve la página y el clic derecho es «Atrás». **Teclado**: escribe donde esté el cursor; `Ctrl + C` y `Ctrl + V` copian y pegan entre los dos, y `Esc` es «Atrás».
- Debajo de la imagen sale una barra con Atrás, Inicio, Recientes, Avisos, Siempre encima, Pantalla completa y Dejar de controlar.
- **Si tocas tú el móvil, el PC se queda en pausa**. Se corta al bloquear el móvil o el PC, al perder el Wi-Fi, tras 5 minutos sin usarlo o cuando quieras desde cualquiera de los dos.
- El PC no puede tocar los Ajustes del móvil, las instalaciones, las tiendas de apps, los pagos de Google y Samsung ni Boya Móvil, y no escribe en campos de contraseña. En las demás apps, quien use el PC puede hacer lo mismo que tú con el móvil en la mano.

## 0.42.1 — la pestaña Equipo ya no sale cortada
- La isla se adapta al contenido de **Equipo**: la segunda fila (temperatura e internet) se ve entera desde el principio.
- Las tarjetas de gráfica y temperatura están en su sitio al abrir, así que nada da saltos cuando llegan los datos. Boya recuerda cuáles tiene el PC.
- El procesador tarda menos de medio segundo en salir, y la gráfica NVIDIA no espera a los contadores lentos de Windows. Si vuelves a abrirla antes de un minuto, los datos ya están.

## 0.42.0 — más seguridad al ver y controlar el PC desde el móvil
- **Al bloquear o suspender el PC se corta todo**, también la imagen. Al volver hay que pedirlo y aceptarlo otra vez, y con el PC bloqueado no se puede empezar.
- «Controlando desde el móvil» se ve **siempre** en la isla mientras dura el control, aunque suene música. Si usas tú el PC, pone «En pausa: usas tú el PC».
- El aviso de que el control ha terminado sale el primero, sin esperar a otros.

## 0.41.1 — portada más nítida en los widgets del móvil
- La portada se amplía con mejor calidad y se comprime una sola vez con menos pérdida. Si Windows solo da una imagen pequeña, seguirá sin verse perfecta.

## 0.41.0 — la portada, en los widgets del móvil (con Boya Móvil 1.21)
- Cuando el widget de música del móvil lo pide, Boya le manda la portada de lo que suena, reducida a 400 px. Va por el enlace cifrado de siempre, solo si cambia, y se corta con el mismo interruptor que «Dejar que el móvil controle el PC».

## 0.40.0 — controlar el PC desde el móvil (con Boya Móvil 1.19)
- Mientras ves la pantalla del PC en el móvil puedes usar el ratón y el teclado. Está **apagado de serie**: se enciende en el PC, en Ajustes → Boya Móvil → «Usar el ratón y el teclado desde el móvil».
- El PC pregunta **cada vez**: «Ver y controlar», «Solo ver» o «Rechazar». «Ver y controlar» tarda 3 segundos en poder pulsarse, y cada permiso vale para una sola conexión. No hay modo desatendido.
- **Si usas tú el ratón o el teclado, mandas tú**: el móvil queda en pausa hasta que pares. Para cortarlo: `Ctrl + Alt + F12`, el botón «Cortar control» de la isla, el icono de Boya o el móvil. También se corta solo al bloquear o suspender el PC, al cambiar de pantalla, tras 5 minutos sin usarlo o si se pierde la conexión.
- El móvil no puede tocar las ventanas de Boya (ni sus permisos ni sus ajustes), ni la pantalla de bloqueo, ni las ventanas de administrador. Si Boya está abierta como administrador, el control no funciona.
- Ten en cuenta que, mientras dure, quien tenga el móvil en la mano puede hacer en el PC casi lo mismo que tú.
- El ratón y el teclado los mueve `bin/boya-control.exe`; su código y cómo compilarlo están en `control/`.

## 0.39.0 — ver la pantalla del móvil en el PC (con Boya Móvil 1.18)
- Pestaña Móvil → **Ver pantalla**: el móvil recibe un aviso, lo tocas, das el permiso de Android y se abre una ventana en el PC. También se puede empezar desde el móvil con «Enseñar mi móvil al PC».
- Solo se ve: desde el PC no se controla el móvil. La ventana tiene la forma del móvil, gira con él, y al pasar el ratón salen «Siempre encima» y «Pantalla completa» (F11). Al cerrarla, el móvil deja de compartir.
- Va cifrado (AES-256-GCM) con la clave del enlace, por tu red, y cada sesión lleva su propia etiqueta. Si el Wi-Fi se corta, reintenta unos segundos.
- Interruptor en Ajustes → Boya Móvil: «Dejar que el móvil enseñe su pantalla en este PC».
- Las apps protegidas (banca, vídeo con DRM) salen en negro: lo decide Android y Boya no lo esquiva.

## 0.38.1 — codificar sin quedarse en 60 FPS
- Las medidas de la 0.38 enseñaron que el límite era la espera de la NVIDIA: dormía a saltos del reloj de Windows y tardaba 16,7 ms por imagen aunque trabajara mucho menos. El capturador pide ahora un reloj de 1 ms mientras se comparte.
- El camino sin esperas usa un tipo de memoria más sencillo, para las gráficas que no admitían el anterior. Si aun así no arranca, la pestaña Móvil dice por qué.

## 0.38.0 — captura sin esperas y medidas de cada paso
- Al compartir pantalla, el capturador ya no se para tras cada imagen a esperar a la gráfica que la entrega: recoge la anterior mientras la siguiente se prepara. Si las imágenes llegan espaciadas, no retrasa ninguna. Si este método no arranca, usa el de la 0.37.
- La pestaña Móvil enseña las medidas de la captura (cuántas veces por segundo cambia la pantalla y los milisegundos de cada paso) para saber dónde está el límite en cada PC.

## 0.37.1 — compartir pantalla por encima de 64 FPS
- El capturador esperaba entre imagen e imagen a saltos de 15,6 ms (lo normal en Windows), así que se quedaba en unos 64–70 FPS aunque se pidieran 120. Ahora usa el temporizador exacto de Windows. También pide prioridad a la gráfica para que un juego no lo deje para el final.

## 0.37.0 — pantalla más fluida en el móvil (con Boya Móvil 1.17)
- El vídeo va por una sola conexión que se queda abierta, en vez de una petición por imagen, y lleva la hora exacta de cada captura para que el móvil lo pinte a su ritmo. Sigue cifrado (AES-256-GCM) y atado a cada sesión.
- Si el Wi-Fi no da abasto se saltan imágenes en vez de acumular retraso.
- En la pestaña Móvil, «Fluidez» dice cuántas imágenes por segundo se ven de verdad en el móvil. Con una Boya Móvil anterior todo sigue como antes.

## 0.36.0 — capturador rápido: más de 24 FPS y codificar con la NVIDIA
- Compartir pantalla usa un capturador propio (`bin/boya-captura.exe`, 2 MB, FFmpeg reducido) en vez del de Chromium, que solo dedica la mitad del tiempo a capturar y se quedaba en unos 24 FPS.
- Pide la **NVIDIA** directamente; si no hay o falla, la **AMD**; y si tampoco, vuelve solo al método de antes y la pestaña Móvil dice por qué. Con la pantalla girada se usa el método de antes.
- El ajuste pasa a ser «Compartir pantalla: codificar con la gráfica NVIDIA si el PC la tiene» y ya no hace falta reiniciar. Se quita el truco de las versiones 0.33–0.35 que ponía toda la isla en la gráfica dedicada: gastaba más batería y no servía para esto.
- El máximo de FPS es la frecuencia de la pantalla. Si aparece un aviso de Windows de administrador o se bloquea el PC, la imagen se congela y vuelve sola (hasta 1 minuto).
- El programa no está firmado, como Boya: algún antivirus puede avisar. Código y licencia en `captura/`.

## 0.35.0 — aviso en la isla mientras compartes la pantalla
- La isla enseña un punto rojo y «Compartiendo pantalla» mientras el móvil la está viendo (con música, solo el punto). Se ve aunque tengas la isla oculta en reposo.
- En la pestaña **Móvil**: botón «Dejar de compartir», qué gráfica codifica el vídeo y su carga, FPS reales y pedidos, resolución y Mbps. Con la pantalla quieta los FPS bajan a 1: es normal, no hay nada nuevo que mandar.
- El dato de la gráfica sale de los contadores de Windows (`ps/enc.ps1`), que solo se leen mientras compartes.
- Apagar «Dejar que el móvil vea la pantalla del PC» corta al momento lo que se esté compartiendo. Arreglado un temporizador que podía cortar una sesión recién empezada.

## 0.34.0 — FPS a medida al compartir pantalla
- El móvil elige la fluidez de 10 a 120 FPS (de 5 en 5). El caudal de vídeo sube solo con los FPS y el nivel de H.264 se ajusta (4.0, 4.2 o 5.1) para que la gráfica acepte 60 FPS o más. Los búferes también se adaptan.

## 0.33.0 — compartir pantalla (PC → móvil, solo ver)
- Desde Boya Móvil, «Ver la pantalla del PC»: eliges pantalla y calidad (baja, media o alta) y el PC te pide permiso en una ventana **cada vez**. Mientras dura, el icono de Boya en la bandeja lo indica y tiene «Dejar de compartir la pantalla».
- El vídeo (H.264, con la gráfica del PC si puede) va cifrado con la misma clave del enlace, solo por tu red. Se para solo si el móvil deja de responder.
- Interruptor en Ajustes → Boya Móvil «Dejar que el móvil vea la pantalla del PC» (activado; aun así pide permiso cada vez).
- Si el PC tiene gráfica dedicada (NVIDIA/AMD), Boya le pide a Windows que la use (así codifica con ella). Interruptor en Ajustes → Boya Móvil; se aplica al reiniciar Boya y gasta algo más de batería.
- Solo se ve: no se controla el PC desde el móvil. Las ventanas protegidas de Windows pueden verse en negro.

## 0.32.0 — energía desde el móvil, «Enviar a» y refuerzo de seguridad
- **Móvil → PC:** bloquear, suspender y apagar (en 1 min, 15, 30, 60 o 120 min, con cancelar). Interruptor en Ajustes → Boya Móvil «Bloquear, suspender y apagar desde el móvil» (activado).
- **Enviar a → Boya (enviar al móvil):** clic derecho sobre uno o varios archivos del Explorador → Enviar a. Se mandan al móvil de uno en uno. Se puede quitar en Ajustes. Solo en la versión instalada.
- «Archivo…» ahora admite varios archivos.
- **Seguridad** (revisión de lo nuevo): nombres de archivo con punto o espacio final ya no esconden extensiones; más tipos peligrosos bloqueados; los archivos recibidos del móvil llevan la marca de «descargado de internet» de Windows; subidas simultáneas ya no se pisan; las peticiones repetidas se rechazan aunque haya muchas seguidas; límite de peticiones grandes a la vez; rutas de red no aceptadas en «Enviar a».

## 0.31.0 — red en Equipo y menos gasto
- **Equipo**: la tarjeta Internet muestra velocidad de bajada y subida (Mb/s) y latencia. Con Boya Móvil 1.13 también sale en «Equipo en vivo».
- **Ajustes → Uso de Boya**: CPU, memoria y procesos de Boya en directo.
- Menos gasto: el dock solo recibe el ratón cuando se mueve y la isla compacta se repinta 2 veces por segundo en vez de ~7.

## 0.30.0 — recibir archivos del móvil (hasta 5 GB)
- Desde el móvil: Compartir → «Boya (enviar al PC)» con uno o varios archivos. Llegan a **Descargas\\Boya**, con barra de progreso en la pestaña Móvil, botón **Mostrar** y aviso en la isla. Reanuda si se corta el Wi-Fi. Necesita Boya Móvil 1.12.
- Por seguridad no se aceptan programas ni scripts (.exe, .bat, .ps1, .js, .lnk…). Interruptor **Aceptar archivos del móvil** en Ajustes → Boya Móvil (activado; solo se cambia desde el PC).

## 0.29.0 — varias gráficas y «Equipo en vivo» en el móvil
- Boya distingue la gráfica **integrada** y la **dedicada** (portátiles con dos) y le manda al móvil el uso, el nombre y, en NVIDIA, la memoria y la temperatura de cada una. Con una sola gráfica no cambia nada. Mientras el móvil mira «Equipo en vivo», se mide cada 3 s; al salir, deja de medir.

## 0.28.0 — los cambios de aspecto valen para los dos estilos
- El estilo «Actual» ahora se llama **Clásico**.
- Los **destellos** (color, posición, intensidad, reacción) también funcionan en el estilo Clásico; si no eliges ninguno, el Clásico se ve igual que siempre.
- Arreglado: el fondo **Dos colores** no se veía en el estilo Móvil.

## 0.27.0 — imagen de fondo más nítida
- Nuevo ajuste **Desenfoque de la imagen** (Ninguno / Poco / Medio / Mucho) en Ajustes → Fondo, junto a «Oscurecer la imagen». Las imágenes nuevas se guardan hasta 2000 px y mejor calidad: vuelve a elegir la tuya para notarlo.

## 0.26.1 — arreglo del widget «Equipo»
- El widget del móvil no mostraba procesador, memoria ni gráfica (Boya los mandaba en un sitio que el móvil no leía). Arreglado; no hace falta actualizar el móvil.

## 0.26.0 — enviar archivos al móvil (hasta 5 GB)
- En la pestaña **Móvil**, botón **Archivo…**: eliges un archivo (máx. 5 GB) y al móvil le llega un aviso; solo se descarga si pulsa «Descargar». Va por tu Wi-Fi, en trozos cifrados, con barra de progreso y botón Cancelar. Necesita Boya Móvil 1.10. La ruta de tu archivo nunca sale del PC y la oferta caduca a la hora.

## 0.25.0 — datos para los widgets del móvil
- Boya cuenta al móvil la **batería del PC** y, solo cuando un widget lo pide, el **uso de procesador, memoria y gráfica y la temperatura** (se mide durante 10 minutos desde la última petición y luego se para). Necesita Boya Móvil 1.8 y «Dejar que el móvil controle el PC» activado.

## 0.24.0 — portapapeles compartido y aviso de suspensión
- **Portapapeles compartido** (Ajustes → Boya Móvil; necesita Boya Móvil 1.7): lo que copias en el PC llega al portapapeles del móvil. Está **desactivado por defecto**. Solo se envía texto de hasta 4000 caracteres y nunca si lo copias desde un gestor de contraseñas (lista editable: KeePass, Bitwarden, 1Password…) ni si parece una contraseña. Del móvil al PC sigue siendo manual (compartir → Boya).
- **Aviso al móvil de PC suspendido o apagado** (desactivado por defecto; es «lo mejor posible»: si el PC corta la red antes, el aviso puede no llegar).

## 0.23.0 — destellos que reaccionan y estilo Móvil completo
- **Destellos → Reacción**: en Equipo (color según temperatura y carga), Sonido y Brillo (intensidad según el nivel), Móvil (color según su batería) y Conexiones (roja sin Internet).
- **Estilo Móvil** en el resto de la isla: barra de música con degradado, lanzador en tarjetas, avisos del móvil, deslizadores, interruptores en píldora, aviso emergente y dock.

## 0.22.0 — tema propio, fondos e isla compacta a medida
- **Tema → Propio**: eliges el color de fondo y el del texto; lo demás se deriva de ellos (el dock también).
- **Fondo de la isla**: Normal, Dos colores (acento + otro), Liso o una **imagen tuya** difuminada y oscurecida a tu gusto. La imagen se guarda reducida en tu PC y no sale de él.
- **Isla compacta**: la portada puede ir a la derecha, y el orden de batería del PC, batería del móvil, ecualizador y reloj se cambia con flechas.

## 0.21.0 — fuente, iconos y animaciones a elegir
- En **Ajustes → Aspecto**: **Fuente** (Windows, Redonda, Técnica, Mono, Clásica), **Iconos de las pestañas** (Finos, Normales, Gruesos, Rellenos), **Al abrir y cerrar la isla** (con rebote, suave, fundido) y **Al cambiar de pestaña** (deslizar, fundido, nada). Todo se puede cambiar también desde Boya Móvil.
- Las fuentes dependen de las que tenga tu Windows; si no está alguna, se usa la normal.

## 0.20.0 — esconder Boya con un atajo
- Nuevo atajo **`Ctrl + Alt + H`** (cambiable en Ajustes → Atajos): esconde la isla y el dock del todo, y al volver a pulsarlo reaparecen. También está en el menú de la bandeja («Esconder Boya» / «Mostrar Boya»). No se guarda: al reiniciar Boya vuelve a verse. Mientras está escondida no se ven los avisos.

## 0.19.1 — destellos a tu medida
- En **Destellos** eliges una pestaña y ajustas su destello viéndolo en directo: **color propio** (control de tono), **intensidad**, **tamaño** y **difusión** (de concentrado a esparcido), además del color y la posición de antes. Hay un botón para restablecer cada uno.

## 0.19.0 — estilo «Móvil» y destellos
- Nuevo en **Ajustes → Aspecto → «Estilo de la isla»**: **Actual** o **Móvil** (tarjetas redondeadas, barras con degradado, interruptores y pestaña activa como en Boya Móvil).
- Con el estilo Móvil aparece el apartado **«Destellos»**: cada pestaña (Música, Sonido, Equipo, Ajustes…) tiene su propio destello de color. Eliges el color (o «sin destello») y lo colocas tocando un punto de una rejilla 3×3. Por defecto, el color de acento arriba a la derecha.
- El estilo se puede cambiar también desde Boya Móvil («Control remoto»); los destellos, solo desde el PC.

## 0.18.1 — iconos reales en los avisos del móvil
- Los avisos del móvil muestran el **icono de la app** (YouTube, WhatsApp…) en vez del móvil genérico. Necesita Boya Móvil 1.6.1; el PC comprueba que el icono es un PNG pequeño antes de usarlo. Con un móvil antiguo se sigue viendo el icono de antes.

## 0.18.0 — temperaturas, avisos al móvil y copia de ajustes
- **Equipo**: tarjetas nuevas de **Gráfica** (uso, memoria) y **Temperatura** (GPU, placa y frecuencia). La gráfica y su temperatura solo se leen con NVIDIA (`nvidia-smi`); el uso de la gráfica sirve también con otras. La temperatura de la placa depende de lo que Windows exponga: en muchos portátiles no es la de la CPU. Solo se lee con el panel abierto (o con el aviso de temperatura activo).
- **Avisos al móvil** (Ajustes → Boya Móvil; necesita Boya Móvil 1.6 y las órdenes permitidas): batería del PC baja (≤20 % y ≤10 %), temperatura alta (≥90 °C sostenida) y descarga terminada en la carpeta Descargas (desactivado por defecto). También se pueden cambiar desde el móvil.
- **Copia de seguridad** (ya existía en Ajustes): ahora al importar nunca se cambia de qué repositorio se actualiza Boya, aunque venga en el archivo.

## 0.17.1 — arreglo de «Brillo» y estilos de pestañas
- Arreglado: la pestaña **Brillo** abierta salía con el icono encima y el nombre debajo, solapados. Ahora va en línea como las demás.
- Nuevo en **Ajustes → Aspecto → «Estilo de las pestañas»**: **Círculos** (el nuevo), **Clásico** (barra con fondo, como antes) y **Subrayado** (iconos sueltos con una raya bajo el activo). Los iconos nuevos, los tachados de estado y los separadores valen para los tres. También se puede cambiar desde Boya Móvil.

## 0.17.0 — pestañas nuevas
- **Barra de pestañas rediseñada**: círculos sueltos; la pestaña abierta se alarga en una pastilla blanca con su nombre. Rayitas separan los grupos (audio y pantalla | red, apps y móvil | equipo y ajustes).
- **Seis iconos nuevos**: Salida (altavoz de sobremesa), Conexiones (red de nodos), Apps (ventana con barras de volumen), Lanzador (cohete), Móvil (con puntito de aviso) y Equipo (monitor con pulso). Los nombres largos se acortan: «Apps» y «Salida».
- **Iconos que avisan del estado**: **Sonido** sale con una ✕ cuando está silenciado, **Conexiones** sale tachado cuando el Wi-Fi está apagado (el Bluetooth no cuenta) y **Móvil** sale tachado cuando Boya Móvil no está vinculado o no hay conexión con él.

## 0.16.0 — acciones desde el móvil, y ajustes plegados
- **Acciones desde Boya Móvil** (1.5.0): pausa/siguiente/anterior, volumen y silencio, brillo, abrir o cerrar la isla, saltar a una pestaña y abrir las apps que tengas fijadas en Boya. Lista cerrada: el móvil no puede apagar, borrar ni abrir rutas cualquiera (para abrir una app solo manda un identificador de una app ya fijada).
- Se puede apagar en **Ajustes → Boya Móvil → «Dejar que el móvil controle el PC»** (independiente del control de ajustes).
- Al abrir **Ajustes**, todos los grupos arrancan plegados (antes «Aspecto» salía siempre abierto).

## 0.15.1 — arreglo del panel de música sin nada sonando
- Con el estilo Now Bar y sin música, el panel mostraba una portada enorme recortada que tapaba el texto. Ahora vuelve a verse «Nada sonando» como siempre.

## 0.15.0 — ajustes controlables desde Boya Móvil
- Boya Móvil (1.4.0) tiene una pantalla **«Control remoto»** que muestra casi todos los ajustes de Boya (aspecto, posición, comportamiento, pestañas, isla compacta, avisos, dock, idioma…) y los cambia al momento en el PC, por el mismo enlace cifrado.
- Para que sea seguro, el móvil **no puede tocar** los atajos, los repositorios de actualización, las rutas de apps y favoritos, las apps bloqueadas, el orden de pestañas, la clave del enlace ni el cortafuegos. Todo lo que envía pasa por la misma validación que los ajustes del PC.
- Se puede apagar en **Ajustes → Boya Móvil → «Dejar que el móvil cambie estos ajustes»**.

## 0.14.0 — panel de música estilo «Now Bar»
- El panel de música se ve ahora como la Now Bar de Samsung: **portada grande**, **fondo difuminado con los colores de la portada**, nombre de la app en una pastilla, barra de progreso más gruesa, **controles redondos** y la letra en una tarjeta aparte.
- Se puede volver al aspecto anterior en **Ajustes → Aspecto → «Estilo del panel de música»** (Now Bar / Clásico). Respeta el tamaño de portada, el tema claro/oscuro y el cristal.

## 0.13.0 — se esconde con apps a pantalla completa
- Cuando hay un juego, un vídeo, una presentación o una web en F11 a pantalla completa, **la isla y el dock de esa pantalla se esconden solos** y vuelven al salir. Con dos pantallas, solo se esconde lo que está en la pantalla donde está la app. Un programa simplemente maximizado no cuenta.
- Se activa/desactiva en **Ajustes → Comportamiento → «Esconder con apps a pantalla completa»** (activado por defecto). Lo vigila el mismo lector de ventanas del dock, en un proceso aparte.

## 0.12.1 — ajustes desplegables
- Cada grupo de Ajustes (Aspecto, Dock, Boya Móvil, Actualizaciones…) es ahora un desplegable. Al abrir los ajustes solo está abierto «Aspecto»; Boya recuerda los que abras mientras esté en marcha, y se manejan también con el teclado (Intro o espacio).

## 0.12.0 — vistas previas, cristal y conexión desde la zona Wi-Fi del móvil
- **Vista previa de ventanas** en el dock: al pasar el ratón por una app abierta aparecen miniaturas de sus ventanas con el título. Clic para traerla, × para cerrarla. Las ventanas minimizadas no se pueden capturar y salen como «Minimizada». Se desactiva en Ajustes → Dock. (Algunas ventanas con aceleración por GPU pueden salir en negro: es una limitación de Windows.)
- **Cristal**: el tema «Translúcido» gana brillo de vidrio (reflejo arriba, canto de luz y un toque del color de acento) en la isla, el dock y las vistas previas. Solo puede ser translúcido sobre sí mismo: Windows no deja desenfocar lo que hay detrás de una ventana con esquinas redondeadas.
- **Color de la portada** también en el dock: con el acento «Auto», el dock toma el color de la canción.
- **Boya Móvil desde la zona Wi-Fi**: en Ajustes → Boya Móvil, «Permitir en cualquier red» crea (con permiso de administrador) una regla de cortafuegos que solo deja entrar a tu red local y solo en el puerto de Boya Móvil. Junto a Boya Móvil 1.2, que busca al PC por sí sola cuando cambia de dirección, permite usar el móvil como router.

## 0.11.0 — el dock muestra las apps abiertas y funciona en varias pantallas
- **Apps abiertas**: debajo de cada icono salen puntos, uno por ventana abierta (hasta 3). El punto largo indica la ventana activa y el hueco, que está minimizada. Las apps abiertas que no tienes fijadas salen a la derecha, tras un separador.
- **Clic**: si la app no está abierta, la abre; si lo está, trae su ventana (con varias, pasa a la siguiente); si ya es la activa y solo hay una, la minimiza, como la barra de Windows. **Clic derecho**: lista de sus ventanas, abrir otra, mostrar en la carpeta, cerrar la ventana (o todas), y quitar del dock o fijarla.
- **Varias pantallas**: Boya pone un dock en cada pantalla, sobre su barra de tareas. En Ajustes → Dock puedes elegir qué muestra el de las otras pantallas: «Solo apps de esa pantalla» (las que tienen ventanas ahí, como la barra de Windows) o «Todas las del dock». La pantalla principal siempre las muestra todas. También se puede dejar solo el dock de la principal, o no mostrar las apps abiertas.
- Las ventanas se leen con un script aparte (`ps/windows.ps1`); si fallara, el dock sigue funcionando sin los puntos y el resto de Boya no se ve afectado.

## 0.10.0 — animaciones de muelle, deslizar entre pestañas y dock
- **Animaciones de muelle**: la isla se abre con un pequeño rebote y se cierra suave; los paneles entran deslizándose y los botones de las pestañas se hunden al pulsar. Se respetan los ajustes «Rápidas» y «Ninguna».
- **Deslizar para cambiar de pestaña**: con la isla abierta, desplazamiento horizontal del touchpad sobre cualquier panel, rueda del ratón sobre la barra de pestañas, o arrastrar el ratón sobre esa barra. Se saltan las pestañas ocultas.
- **Dock** (nuevo): una barra abajo, sobre la barra de Windows (que no se toca), con las mismas apps que tu Lanzador. Zoom al acercar el ratón, clic para abrir, arrastrar para reordenar, clic derecho para abrir, mostrar en la carpeta o quitar, y «+» para añadir. Ajustes → Dock: No, Auto-ocultar (aparece al llevar el ratón al borde inferior; por defecto) o Siempre, y tres tamaños. Los iconos son los que da Windows (32 px), así que al hacer zoom pueden verse algo suaves. Todavía no muestra qué apps están abiertas.

## 0.9.4 — batería del móvil en la isla
- Con la música en pausa, la isla compacta muestra también la batería del móvil (`📱 80%`, con ⚡ si está cargando y en rojo si baja del 15 %). Hace falta Boya Móvil 1.1 conectado.
- Se cambia en Ajustes → «Batería del móvil»: No, En pausa (por defecto) o Siempre.

## 0.9.3 — versión de prueba de la actualización del .exe
- Sin cambios de funciones: sirve para comprobar que la Boya instalada con el .exe se actualiza y se vuelve a abrir sola.

## 0.9.2 — también se actualiza la Boya instalada con el .exe
- Si Boya está instalada con el instalador de Windows, ahora también se actualiza sola: descarga `Boya-instalador-X.Y.Z.exe` de la release, comprueba su huella SHA-256 y que sea un programa de Windows, y lo ejecuta en silencio al cerrarse Boya (instalación por usuario, sin permisos de administrador). Después vuelve a abrirse sola.
- Si la instalación falla, Boya sigue abriendo la versión anterior y no lo reintenta sola hasta pasadas 12 horas (o con «Instalar ahora»). El registro queda en `%APPDATA%\Boya\update\actualizacion.log`.
- Windows SmartScreen puede avisar de «editor desconocido» la primera vez que se instala a mano; las actualizaciones automáticas no pasan por ese aviso, pero el instalador sigue sin estar firmado.
- La Boya de carpeta (con electron) se actualiza como antes, con el zip.

## 0.9.1
- Cada versión publicada en GitHub incluye también el instalador de Windows (`Boya-instalador-X.Y.Z.exe`), creado automáticamente. No está firmado: Windows SmartScreen avisará de «editor desconocido» (Más información → Ejecutar de todas formas).
- Esta versión no cambia nada en Boya; sirve también para comprobar que la actualización automática funciona en tu PC.

## 0.9.0 — Boya se actualiza sola
- **Actualización automática**: Boya mira cada 6 horas la última release del repositorio de GitHub (por defecto `KobaraKun/Boya-PC`). Si hay una versión nueva, descarga `Boya-X.Y.Z.zip`, comprueba su huella SHA-256, lo descomprime aparte, revisa que esté completo y sin errores, **guarda una copia de lo que cambia** y se reinicia sola. Si algo falla, deja todo como estaba y avisa.
- Se puede apagar en Ajustes → Actualizaciones («Instalar las actualizaciones solas»); también hay un botón «Instalar ahora».
- Nunca toca `node_modules` ni `electron-path.txt`, ni los ajustes (están en otra carpeta). Solo instala versiones más nuevas que la tuya y solo descargas de GitHub por https.
- Funciona con Boya abierta desde una carpeta con electron (como ahora). La versión instalada con el instalador de Windows no se actualiza así.
- **Si Boya no abriera tras una actualización**: copia el contenido de `%APPDATA%\Boya\update\backup-<versión anterior>` sobre tu carpeta `boya`.
- Seguridad: quien controle el repositorio puede mandar código a tu PC. Activa la verificación en dos pasos en tu cuenta de GitHub.
- Antes de poder actualizarse sola hace falta instalar esta versión a mano una vez.

## 0.8.0 — Boya Móvil conectado de verdad (necesita Boya Móvil 1.1.0 en el móvil)
- **Batería del móvil** en la pestaña Móvil (con ⚡ si está cargando).
- **Hacer sonar el móvil** / parar el sonido, desde la isla.
- **Avisos recientes del móvil** con ✕ (descartar en el móvil) y ↩ (responder desde la isla, en apps que lo permiten como WhatsApp o Telegram).
- **Enviar texto o enlace al móvil** desde la pestaña Móvil (llega copiado al portapapeles y como aviso).
- **Texto del móvil al PC**: Compartir → «Boya (enviar al PC)» en el móvil; llega copiado al portapapeles del PC. Si es un enlace, aparece «Abrir» (solo abre direcciones http/https).
- Con el móvil vinculado la pestaña Móvil muestra estas opciones; el bloque de ntfy queda detrás de «Mostrar ntfy».
- Por dentro: el móvil mantiene una petición cifrada abierta (hasta 25 s) y el PC le contesta al momento cuando hay una orden. Solo se aceptan órdenes si el móvil está conectado; cada aviso lleva un identificador corto (no se manda la clave interna de Android).
- Corrección de 0.7.2 incluida: los campos de texto de Ajustes se pueden pulsar.

## 0.7.2
- Arreglo: los campos de texto de Ajustes (repositorios de GitHub y palabras del filtro de avisos) no se dejaban pulsar, porque la isla no coge el foco del teclado por defecto. Ahora lo piden al hacer clic, igual que el campo del tema de ntfy.

## 0.7.1
- Los campos de repositorio de GitHub (Actualizaciones y Boya Móvil) aceptan también la dirección completa copiada del navegador (`https://github.com/usuario/nombre`) y la convierten en `usuario/nombre`. Antes, si no tenía ese formato, el campo se vaciaba sin avisar.
- Si lo escrito no es válido, ahora sale un mensaje en vez de borrarlo.
- Ajustes ya no se repinta mientras escribes en un campo (un aviso del móvil podía borrar lo escrito).

## Cómo usarla
1. Cierra Islet si la tenías abierta (icono de la bandeja → Salir).
2. Instala [Node.js](https://nodejs.org) (versión LTS).
3. Doble clic en `iniciar.bat` (la primera vez instala Electron), o en `Boya.vbs` para abrirla sin ventana negra.
4. Opcional, **crear el .exe**: doble clic en `compilar.bat`. Deja un instalador en la carpeta `dist`. Hace falta internet la primera vez (descarga herramientas). Si falla por la descarga, prueba `npm run dist:portable` y mándame el error.
   - Con el .exe instalado ya no necesitas Node ni la carpeta. Desactiva «Iniciar con Windows» en la versión de carpeta para que no arranquen las dos. Windows puede mostrar un aviso de SmartScreen porque el .exe no está firmado.

## Notas
- La letra necesita internet y que la canción exista en lrclib.net.
- Funciona con cualquier app que se integre con los controles multimedia de Windows.
- Todo lo de Windows lo hace `ps/bridge.ps1` (PowerShell, sin dependencias nativas).

## Novedades
- **Salida de audio**: en la pestaña Sonido puedes elegir altavoces, auriculares, etc.
- **Avisos en la isla**: al cambiar de canción y al cambiar de salida de audio. Se pueden desactivar en el menú de la bandeja.
- **Avisos desde tus scripts**: `notificar.bat "Titulo" "Texto"` (por ejemplo desde un hook de Claude Code o al terminar una descarga). La isla escucha solo en 127.0.0.1:47821 y exige la cabecera `X-Boya: 1` (la antigua `X-Boya: 1` sigue valiendo).
- Menú de la bandeja: Tamaño, Posición, Avisar al cambiar de canción, Iniciar con Windows.

## Avisos programables
- Duración por defecto: menú de la bandeja → *Duración de los avisos* (2 s, 3,5 s, 6 s, 10 s o hasta hacer clic).
- Por aviso: `notificar.bat "Título" "Texto" -Ms 8000 -Icono "✅"`. Con `-Ms 0` el aviso se queda fijo hasta que haces clic en la isla.
- API local: `POST http://127.0.0.1:47821/notify` con cabecera `X-Boya: 1` (la antigua `X-Boya: 1` sigue valiendo) y JSON `{"title","text","icon","ms"}` (`ms` entre 1000 y 60000, o 0 para fijo).

## Brillo
- Pestaña *Brillo*: deslizador, atajos 25/50/75/100 %, y la barra grande de la isla sale también cuando cambias el brillo con las teclas Fn.
- Funciona con pantallas internas de portátil (y algunos todo-en-uno) mediante WMI. Con un monitor externo no aparece, porque Windows no lo permite por esa vía.

## Pestañas
La isla desplegada tiene una pestaña por cosa, solo con iconos (el nombre sale al pasar el ratón): Música, Sonido, Brillo (solo si tu pantalla lo permite), Salida de audio, Volumen por app, Lanzador, Móvil, Equipo y Ajustes. Puedes ocultar las que no uses en Ajustes.

## Volumen por aplicación (pestaña Apps)
Un deslizador y un botón de silencio por cada aplicación que usa audio (Chrome, Spotify, Discord…), como el mezclador de Windows pero dentro de la isla. Solo consulta a Windows mientras la pestaña está abierta.

## Lanzador (pestaña Lanzador)
- Favoritos: **+** añade una app o archivo y **📁** una carpeta. Clic derecho en un favorito lo quita.
- Buscador: escribe para buscar entre las aplicaciones del menú Inicio. Enter abre la primera; ↑ ↓ para elegir.
- Al abrir la pestaña, la isla se vuelve "enfocable" para poder escribir, y deja de serlo al salir.
- Limitación: las apps de la Microsoft Store que no tienen acceso directo en el menú Inicio no aparecen en la búsqueda, pero puedes añadirlas como favoritos si tienes su acceso directo.

## Temas y personalización (pestaña Ajustes o menú de la bandeja)
- **Tema**: Oscuro, Translúcido, Claro o **Contraste** (blanco sobre negro con borde marcado).
- **Tema automático**: *Según la hora* (claro de 7 a 19 h, oscuro el resto) o *Como Windows* (sigue el modo claro/oscuro de Windows en vivo).
- **Opacidad del fondo**: deslizador para el tema Translúcido.
- **Color de acento**: según la portada (por defecto), fijo (violeta, azul, verde, rosa, naranja, rojo) o **Color propio** con deslizador de tono.
- **Bordes**: Redondeados o Cuadrados. **Tamaño** (85–140 %, también sirve para agrandar el texto) y **Posición**.
- **Animaciones**: Normales, Rápidas o Ninguna.
- **Pestañas visibles**: oculta las que no uses (Música y Ajustes siempre se ven).

## Avisos del móvil (pestaña Móvil)
Los avisos de tu móvil salen en la isla, y si el aviso es de WhatsApp, al tocarlo se abre WhatsApp (Web por defecto; puedes cambiarlo a la app con el botón *WhatsApp: Web/App*). Desde la isla **no se puede contestar** a tus contactos: se contesta en WhatsApp.

### Cómo funciona
El móvil manda cada notificación a un "tema" privado de [ntfy](https://ntfy.sh) y Boya escucha ese tema. Boya crea un tema aleatorio la primera vez; lo ves y lo copias en la pestaña **Móvil**.

### Configuración en el Samsung (una vez)
1. Instala **ntfy** desde Google Play o F-Droid, pulsa **+** y suscríbete al tema que muestra Boya (el mismo texto).
2. Instala **MacroDroid** (la versión gratuita permite 5 macros).
3. En MacroDroid crea una macro:
   - **Disparador:** *Notificación recibida* → elige solo **WhatsApp** (y las apps que quieras).
   - **Acción:** *Petición HTTP* (Conectividad) → método **POST**, URL `https://ntfy.sh/TU_TEMA`.
   - **Cabeceras:** `Title: WhatsApp` y `Tags: whatsapp`. Escríbelas fijas, sin acentos, para evitar problemas de codificación.
   - **Cuerpo:** con el botón de texto mágico (el icono `{..}`), inserta el título y el texto de la notificación, por ejemplo *título: texto*. Los nombres exactos de las variables los ofrece MacroDroid al pulsar ese botón.
4. Concede a MacroDroid el permiso de *Acceso a notificaciones* y, en Ajustes de Samsung → Batería, ponlo en *Apps sin restricciones* para que no se duerma.
5. En Boya, pulsa **Enviar prueba**: debe salir un aviso de WhatsApp en la isla.

### Otras apps (llamadas, correo, Telegram, SMS…)
Duplica la macro de MacroDroid y cambia el disparador (la app o *Llamada perdida*) y la cabecera `Tags`. La isla elige el icono según el título o la etiqueta:
- Telegram: `Title: Telegram`, `Tags: telegram` → ✈️
- Llamada perdida: `Title: Llamada perdida`, `Tags: call` → 📞
- Gmail / correo: `Title: Gmail`, `Tags: mail` → ✉️
- SMS: `Title: SMS`, `Tags: sms` → 💬
- Instagram: `Title: Instagram`, `Tags: instagram` → 📷
Cualquier otra app sale con 📱. Solo WhatsApp abre algo al tocarlo.

### Privacidad
- Todo lo que reenvíes pasa por el servidor de ntfy.sh (conexión cifrada). Cualquiera que conozca tu tema puede leerlo, por eso es largo y aleatorio: no lo compartas.
- No reenvíes notificaciones de bancos, códigos de verificación ni apps sensibles.
- Para más control puedes usar tu propio servidor ntfy: el campo `server` se guarda en la configuración de Boya (`config.json`) y debe empezar por `https://`.
- Por seguridad, Boya **no** abre enlaces que lleguen desde el móvil. Solo los avisos de WhatsApp abren WhatsApp al tocarlos.

## Ajustes (pestaña Ajustes)
Todo lo que antes estaba solo en el menú de la bandeja, en un panel dentro de la isla (el menú sigue existiendo y ambos se mantienen sincronizados). Los cambios se guardan al momento.
- **Aspecto**: tema, color, bordes, tamaño y posición.
- **Avisos y sistema**: duración de los avisos, avisar al cambiar de canción, avisar de batería baja e iniciar con Windows.
- **Mostrar letra de canciones**: si lo desactivas (también en el menú de la bandeja), la isla no muestra ni descarga letras y deja una versión más compacta, con portada.
- **Aspecto (más)**: distancia al borde de arriba y pantalla donde aparece (si tienes varias).
- **Comportamiento**: abrir la isla al hacer clic o al pasar el ratón, rueda del ratón para el volumen y ocultar la isla cuando no suena nada.
- **Isla compacta (más)**: ancho, qué texto se ve mientras suena, hora de 24 o 12 h y segundos.
- **Isla compacta**: *Encoger al sacar el ratón* (Nunca, 1, 2, 5 o 10 s; con «Nunca» se cierra con el atajo o desde la bandeja), *Batería* (No, solo en pausa o siempre; solo si el portátil no está enchufado), y interruptores para el reloj, la portada, el ecualizador y las barras de volumen y brillo.
- **Avisos**: se pueden apagar por separado el cambio de canción, el cambio de salida de audio, la batería baja y los avisos del móvil.
- **Atajos de teclado**: pulsa el botón del atajo y escribe la combinación nueva. *Retroceso* lo quita y *Esc* cancela. Hace falta Ctrl, Alt, Mayús o Win junto a la tecla. Si otro programa ya usa esa combinación, Boya te lo dice y deja la anterior. Atajos disponibles: mostrar/ocultar la isla, abrir el lanzador y silenciar/activar el sonido (este último viene sin atajo).
- **Copia de seguridad**: *Exportar ajustes…* guarda un archivo `.json` y *Importar ajustes…* lo carga en otro PC. Incluye ajustes, favoritos del lanzador y el servidor y tema de ntfy. **No** incluye el token de ntfy. Al importar, los favoritos se suman a los que ya tienes y se saltan los que no existen en ese PC. El archivo contiene tu tema privado del móvil: no lo compartas.
- **Música y volumen**: estado del motor que lee Windows, botón *Reiniciar* y *Copiar diagnóstico* (copia un resumen para pegarlo si algo falla).

## Si algo falla
Boya vigila su motor de música y volumen (PowerShell). Si se cae, lo reinicia solo. Tras 3 fallos seguidos deja de insistir y la isla muestra un aviso **"música y volumen sin respuesta"**: tócalo para reiniciarlo. También puedes reiniciarlo desde Ajustes o desde el menú de la bandeja. Cuando vuelve a funcionar, la isla te lo dice.

## Equipo (pestaña Equipo)
Procesador, memoria, batería (solo si tu PC tiene) e internet, más el tiempo encendido. Solo mide mientras la pestaña está abierta, así que no gasta nada el resto del tiempo. En portátiles, la isla avisa cuando la batería baja del 20 % y del 10 % (se puede desactivar en Ajustes).

## Novedades de la 0.4
- **Portada** (Ajustes → Aspecto): pequeña, normal, grande, redonda o sin portada.
- **Orden de las pestañas** (Ajustes): sube/baja cada pestaña con ▲▼; el orden se conserva al reiniciar.
- **Apps**: pasa el ratón por una fila y pulsa ✕ para ocultarla (por ejemplo «Sonidos del sistema» o el Explorador); se vuelven a mostrar desde Ajustes. También: «Mostrar solo las que suenan» e iconos reales de cada programa.
- **Idioma**: español o inglés (Ajustes → Idioma).
- **Actualizaciones**: Ajustes → Actualizaciones. Escribe tu repositorio de GitHub (`usuario/boya`), crea ahí una *Release* con una etiqueta tipo `v0.5.0` y Boya te avisará cuando haya una versión mayor que la instalada. Solo consulta la web de GitHub; no descarga ni ejecuta nada: el botón «Abrir descarga» abre la página de la release en el navegador. Se puede desactivar.

## Novedades de la 0.7.0
- **Filtro de avisos del móvil** (Ajustes → Filtro de avisos del móvil), válido para Boya Móvil y para MacroDroid/ntfy:
  - **Pausar** los avisos 1 hora o hasta mañana a las 8:00, y reanudar cuando quieras.
  - **Por app**: Boya recuerda las apps que han mandado avisos y te deja elegir cuáles mostrar. Con MacroDroid/ntfy solo funciona si el título del aviso es el nombre de la app.
  - **Por palabras**: los avisos que contengan alguna de tus palabras (separadas por comas) no salen.

## Novedades de la 0.6.0
- **Pestaña Conexiones** con botones de **Wi-Fi** y **Bluetooth**: púlsalos para encender o apagar (el Wi-Fi muestra el nombre de la red). Cada botón tiene una ✕ al pasar el ratón para ocultarlo, y en Ajustes → Conexiones lo vuelves a mostrar cuando quieras. Si no quieres la pestaña, ocúltala en «Pestañas visibles».
- **Avisos al conectar o desconectar dispositivos** (teclado, ratón, mando, cámara, discos USB, móviles por cable, impresoras, auriculares Bluetooth). Se desactiva en Ajustes → Conexiones. Los auriculares como salida de audio siguen avisando con el aviso de cambio de salida.
- **Brillo en los bordes** de la isla (Ajustes → Conexiones), desactivado por defecto.
- Las pestañas nuevas se colocan detrás de su vecina habitual, no al final.
- Arreglo: ocultar un botón desde su ✕ sin haber abierto Ajustes antes no guardaba el cambio.
- Nota: encender/apagar Wi-Fi y Bluetooth y detectar dispositivos usa funciones de Windows que no se pudieron probar en el entorno de desarrollo. Si algo no responde, dímelo con el diagnóstico (Ajustes → Equipo → Copiar diagnóstico).

## Novedades de la 0.5.3
- Arreglo: la isla se quedaba detrás de una ventana maximizada (por ejemplo Chrome). Ahora se reafirma «siempre encima» cada pocos segundos. Si ves vídeo a pantalla completa exclusiva (algunos juegos), Windows puede seguir tapándola.
- Se quita el repaso cada minuto de la barra de tareas (podía interferir); queda solo al arrancar.

## Novedades de la 0.5.2
- El zip ya no trae una carpeta `islet` dentro: al abrirlo ves directamente los archivos de Boya.

## Novedades de la 0.5.1
- Arreglo: al encender el PC podía aparecer un botón de Boya en la barra de tareas; ahora se oculta de nuevo solo.

## Novedades de la 0.5: Boya Móvil
- **Vincular el móvil** (pestaña Móvil → Vincular…, o Ajustes → Boya Móvil): sale un QR, lo escaneas con la app **Boya Móvil** y los avisos del teléfono llegan a la isla por tu Wi-Fi, cifrados y sin pasar por internet. Sustituye a MacroDroid/ntfy (ntfy sigue funcionando si lo prefieres).
- **QR de descarga**: escribe en Ajustes el repositorio de GitHub de Boya Móvil y el QR baja el APK de la última release (`BoyaMovil.apk`).
- Boya escucha en el puerto 47625 solo mientras haya un móvil vinculado, y solo acepta conexiones de tu red local. «Desvincular» cambia la clave y cierra el puerto.
- Windows puede preguntar por el cortafuegos la primera vez: acepta en «Redes privadas».
- La app de Android está en la carpeta/zip `BoyaMovil` (con su propio LEEME).

## Seguridad
- La API local de avisos solo acepta peticiones de este PC: comprueba que el destino sea `127.0.0.1`/`localhost`, rechaza las que vienen de una página web (cabecera `Origin`) y exige la cabecera `X-Boya`.
- Ninguna orden del móvil abre enlaces ni programas.
- La ventana de la isla no puede abrir otras ventanas ni navegar a otras páginas, no tiene permisos (cámara, micrófono, ubicación…) y va en modo aislado (*sandbox*).
- Solo la propia ventana de Boya puede enviar órdenes internas, y las órdenes hacia PowerShell se limpian y se limitan a una lista fija.
- Importar ajustes solo suma favoritos que existan en tu PC y nunca trae el token de ntfy.
- Sigue siendo cosa tuya: no compartir tu tema de ntfy y mantener Electron actualizado.
