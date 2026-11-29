#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 clemgrass
# SPDX-License-Identifier: Apache-2.0

# Prepara las skills de terceros de la auditoría de diseño (ADR 0020). Clona cada repo en un
# commit fijo, verifica el SHA y copia solo las carpetas de skills a
# tools/design-audit/.claude/skills/. No instala paquetes ni corre código de los repos.
# Git ignora tools/. Uso: bash scripts/setup-design-audit.sh
set -euo pipefail

raiz="$(git rev-parse --show-toplevel)"
fuentes="$raiz/tools/design-audit-src"
destino="$raiz/tools/design-audit/.claude/skills"

traer() { # nombre, URL, SHA
  local dir="$fuentes/$1"
  if [ ! -d "$dir/.git" ]; then
    git clone --quiet --filter=blob:none "$2" "$dir"
  fi
  git -C "$dir" -c advice.detachedHead=false checkout --quiet --detach "$3"
  if [ "$(git -C "$dir" rev-parse HEAD)" != "$3" ]; then
    echo "El SHA de $1 no coincide con $3" >&2
    exit 1
  fi
  echo "ok  $1 @ $3"
}

rm -rf "$destino"
mkdir -p "$destino" "$fuentes"
# Prefijo de npm y capturas del navegador: carpetas propias (0700), nunca /tmp, que es de
# todos los usuarios y donde otro podría dejar un paquete que npx ejecutaría.
mkdir -p -m 700 "$raiz/tools/design-audit/npm" "$raiz/tools/design-audit/capturas"

# Impeccable skill-v4.10.0 (2026-11-18), Apache-2.0. Solo la skill: sin hooks ni detector.
traer impeccable https://github.com/pbakaus/impeccable.git b49177d32788f2dc585c42831d845dacf1ebed2c
cp -R "$fuentes/impeccable/plugin/skills/impeccable" "$destino/"

# Web Interface Guidelines de Vercel (2026-11-20). MIT según el README.
traer agent-skills https://github.com/vercel-labs/agent-skills.git 5a37a6329fbad3666c3207392a6a7c0110e92efb
cp -R "$fuentes/agent-skills/skills/web-design-guidelines" "$destino/"

# review-animations de Emil Kowalski (2026-11-15), MIT.
traer emil-skills https://github.com/emilkowalski/skills.git 64eb3deb9a5fbfa041faf783e0bc3fd635872e9c
cp -R "$fuentes/emil-skills/skills/review-animations" "$destino/"

# accessibility-agents v7.1.0 (2026-10-28), MIT. El asistente WCAG despacha a sus
# especialistas, que viven en la misma carpeta: se copian todos, sin el plugin ni su MCP.
traer accessibility-agents https://github.com/Community-Access/accessibility-agents.git 075fcfaac79f65ba89937201cbd333559aa68c46
cp -R "$fuentes/accessibility-agents/skills/." "$destino/"

echo "Skills listas en $destino: $(find "$destino" -mindepth 1 -maxdepth 1 -type d | wc -l) carpetas."
