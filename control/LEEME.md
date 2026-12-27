# boya-control.exe

Mueve el ratón y escribe cuando el móvil controla el PC. Lo abre `control.js` solo durante una sesión aceptada en el PC, recibe las órdenes por su entrada estándar y no usa la red. Las reglas están explicadas al principio de `boya-control.c`.

- Compilar (Ubuntu): `apt install gcc-mingw-w64-x86-64` y `bash compilar.sh`. Sale en `bin/boya-control.exe`.
- Para probar en Wine: `bash compilar.sh pruebas RUTA`. Esa versión no comprueba si es administrador (Wine siempre dice que sí) y no se publica.

El `.exe` no está firmado y simula teclas, así que algún antivirus puede desconfiar de él.
