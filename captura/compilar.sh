#!/bin/bash
# Compila bin/boya-captura.exe: FFmpeg reducido (LGPL 2.1) con el parche de Boya. En Ubuntu: apt install gcc-mingw-w64-x86-64 nasm make pkg-config git
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"; W="${1:-/tmp/boya-captura}"; mkdir -p "$W" && cd "$W"
[ -d FFmpeg ] || git clone -q --depth 1 -b n8.1.4 https://github.com/FFmpeg/FFmpeg.git
[ -d nv-codec-headers ] || git clone -q --depth 1 -b n12.2.72.0 https://github.com/FFmpeg/nv-codec-headers.git
[ -d AMF ] || git clone -q --depth 1 -b v1.5.0 https://github.com/GPUOpen-LibrariesAndSDKs/AMF.git
P="$W/out"; mkdir -p "$P/include/AMF"
make -s -C nv-codec-headers PREFIX="$P" install
cp -r AMF/amf/public/include/* "$P/include/AMF/"
cd FFmpeg && git checkout -q . && git apply "$DIR/boya.patch"
PKG_CONFIG_LIBDIR="$P/lib/pkgconfig" PKG_CONFIG_PATH="$P/lib/pkgconfig" ./configure --arch=x86_64 --target-os=mingw32 \
  --cross-prefix=x86_64-w64-mingw32- --pkg-config=pkg-config --pkg-config-flags=--static --disable-everything --disable-autodetect \
  --disable-doc --disable-debug --disable-network --disable-ffplay --disable-ffprobe --enable-d3d11va --enable-ffnvcodec --enable-nvenc \
  --enable-amf --enable-filter=ddagrab,scale_d3d11,hwdownload,format,scale,testsrc2 --enable-encoder=h264_nvenc,h264_amf,rawvideo \
  --enable-muxer=flv,rawvideo,null --enable-protocol=pipe --enable-bsf=extract_extradata --enable-small \
  --extra-cflags="-I$P/include -O2" --extra-ldflags="-static -s"
make -j"$(nproc)" ffmpeg.exe
cp ffmpeg.exe "$DIR/../bin/boya-captura.exe"
