#!/bin/bash
# Compila bin/boya-control.exe. En Ubuntu: apt install gcc-mingw-w64-x86-64
set -e
cd "$(dirname "$0")"
# «compilar.sh pruebas RUTA»: versión para probar en Wine, sin la comprobación de administrador. No se publica.
OUT=../bin/boya-control.exe; DEF=; if [ "$1" = pruebas ]; then OUT="$2"; DEF=-DPRUEBAS; fi
x86_64-w64-mingw32-gcc -O2 -s -static -Wall -Wextra $DEF -Wl,--dynamicbase,--nxcompat,--high-entropy-va -o "$OUT" boya-control.c -luser32 -ladvapi32
