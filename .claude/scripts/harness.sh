#!/usr/bin/env bash
#
# Copia archivos genéricos de .claude/ entre un proyecto y la plantilla.
# Nunca borra archivos, ni hace commit o push.

set -euo pipefail

usage() {
  cat <<'EOF'
Uso: .claude/scripts/harness.sh <push|pull> <ruta> [ruta...]

  push   proyecto → plantilla
  pull   plantilla → proyecto

Rutas relativas a .claude/ (archivos o carpetas):
  CLAUDE.md, rules/, skills/, agents/, hooks/, scripts/
  settings.json solo muestra las diferencias, no se copia.

La plantilla se busca en ../claude-harness; para usar otra ubicación:
  HARNESS_DIR=/ruta/a/claude-harness .claude/scripts/harness.sh push rules/mi-regla.md
EOF
}

fail() {
  echo "Error: $*" >&2
  exit 1
}

main() {
  case "${1:-}" in
    push | pull) ;;
    -h | --help) usage; exit 0 ;;
    *) usage >&2; exit 1 ;;
  esac
  local mode=$1
  shift
  [ $# -gt 0 ] || { usage >&2; exit 1; }

  local project harness src dest
  project=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)
  harness=${HARNESS_DIR:-$project/../claude-harness}
  [ -f "$harness/.claude/CLAUDE.md" ] || fail "no encuentro la plantilla en $harness (usa HARNESS_DIR)"
  harness=$(cd "$harness" && pwd -P)
  [ "$project" != "$harness" ] || fail "ejecútalo desde un proyecto, no desde la plantilla"

  if [ "$mode" = push ]; then
    src=$project dest=$harness
  else
    src=$harness dest=$project
  fi
  git -C "$dest" rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "el destino no es un repo git: $dest"

  # Primero se valida todo; solo después se copia.
  local arg path from to settings=false
  local paths=() specs=()
  for arg in "$@"; do
    path=${arg#./}
    path=${path#.claude/}
    while [ "$path" != "${path%/}" ]; do path=${path%/}; done

    case "/$path/" in
      */../* | */./* | *//*) fail "ruta no válida: $arg" ;;
    esac
    case "$path" in
      settings.json) settings=true; continue ;;
      CLAUDE.md | rules | rules/* | skills | skills/* | agents | agents/* | hooks | hooks/* | scripts | scripts/*) ;;
      *) fail "ruta no permitida: $arg (es propia de cada proyecto o no es genérica)" ;;
    esac

    from=$src/.claude/$path
    to=$dest/.claude/$path
    [ -e "$from" ] || fail "no existe en el origen: $from"
    if [ -e "$to" ]; then
      if [ -d "$from" ] && [ ! -d "$to" ]; then fail "carpeta en el origen, archivo en el destino: $path"; fi
      if [ ! -d "$from" ] && [ -d "$to" ]; then fail "archivo en el origen, carpeta en el destino: $path"; fi
    fi
    paths+=("$path")
    specs+=(":(literal).claude/$path")
  done

  if [ ${#paths[@]} -gt 0 ]; then
    local pending
    pending=$(git -C "$dest" status --porcelain --untracked-files=all -- "${specs[@]}")
    [ -z "$pending" ] || fail "hay cambios sin commit en el destino ($dest):
$pending"

    for path in "${paths[@]}"; do
      from=$src/.claude/$path
      to=$dest/.claude/$path
      mkdir -p "$(dirname "$to")"
      if [ -d "$from" ]; then
        rsync -ac --exclude .DS_Store --exclude __pycache__ "$from/" "$to/"
      else
        rsync -ac "$from" "$to"
      fi
    done

    local changes
    changes=$(git -C "$dest" status --short --untracked-files=all -- "${specs[@]}")
    if [ -n "$changes" ]; then
      echo "Cambios en $dest:"
      echo "$changes"
      echo
      echo "Revisa con: git -C \"$dest\" diff"
      echo "Los archivos nuevos (??) no aparecen en diff: ábrelos antes del commit."
    else
      echo "Sin cambios: el destino ya estaba al día."
    fi
  fi

  if $settings; then
    from=$src/.claude/settings.json
    to=$dest/.claude/settings.json
    [ -f "$from" ] || fail "no existe en el origen: $from"
    [ -f "$to" ] || fail "no existe en el destino: $to"
    echo "settings.json no se copia. Diferencias (- destino, + origen):"
    if git --no-pager diff --no-index -- "$to" "$from"; then echo "Ninguna."; fi
  fi
}

main "$@"
exit
