#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 clemgrass
# SPDX-License-Identifier: Apache-2.0

# Regenera el subconjunto de Space Grotesk (OFL-1.1) que sirve el sitio. Baja la fuente
# variable de google/fonts en un commit fijo, verifica su SHA-256 y deja solo los glifos
# de es/en en src/assets/fonts/. El .woff2 queda versionado: el build no corre esto.
# Uso: bash scripts/fonts/subset.sh
set -euo pipefail

commit=00a38a53f92aef923b9353f40128e8f4552ddae4
sha256=acad6de1fc93436f5c0f1f4137751ef04f1aea3063e7036535970ffcfbd79f72
# fonttools 4.69.x salió el 2026-11-25; la regla pide 7 días de publicada.
fonttools='fonttools[woff]==4.68.0'

# Latín básico y Latin-1 (á, ñ, ¿, ·), rayas, comillas, puntos suspensivos y el ▸ de los
# números de borde. Un glifo que la fuente no tiene se omite sin error.
unicodes='U+0020-007E,U+00A0-00FF,U+2013-2014,U+2018-201A,U+201C-201E,U+2026,U+25B8'

raiz="$(git rev-parse --show-toplevel)"
destino="$raiz/src/assets/fonts/space-grotesk-latin.woff2"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT

curl -sSfLo "$temp/fuente.ttf" \
  "https://raw.githubusercontent.com/google/fonts/$commit/ofl/spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf"
echo "$sha256  $temp/fuente.ttf" | sha256sum --check --quiet

# tnum: los números de borde usan cifras de ancho fijo.
uvx --from "$fonttools" pyftsubset "$temp/fuente.ttf" \
  --unicodes="$unicodes" \
  --layout-features+=tnum \
  --flavor=woff2 \
  --output-file="$destino"

echo "ok  $(wc -c <"$destino") bytes en ${destino#"$raiz"/}"
