# boya-captura.exe

Es **FFmpeg n8.1.4** reducido a lo que usa Boya (capturar la pantalla y codificar H.264 con NVIDIA o AMD), con el parche `boya.patch`. Licencia **LGPL 2.1 o posterior** (texto en `bin/LICENCIA-boya-captura.txt`). Código original: https://github.com/FFmpeg/FFmpeg

- Compilarlo: `captura/compilar.sh` en Ubuntu (deja el resultado en `bin/`). Puedes sustituir el .exe por el tuyo.
- Qué cambia el parche: `ddagrab` busca el monitor por su posición en todas las gráficas (portátiles con dos) , espera con un temporizador exacto y repite el último fotograma si la pantalla lleva un rato quieta; `scale_d3d11` convierte los colores a BT.709 y, con `download=1`, entrega la imagen sin parar a esperar a la gráfica. También escribe cada 2 s lo que tarda cada paso.
- SHA-256 del .exe incluido: `13f36a8ef2515d5cbc0866b9589cefc5251e14177a25a559bda987aa95bc9166`
