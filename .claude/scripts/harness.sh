#!/usr/bin/env bash
#
# Copia archivos genéricos de .claude/ entre un proyecto y la plantilla.
# pull trae además .vscode/settings.json.
# Nunca borra archivos, ni hace commit o push.

set -euo pipefail

TARBALL=https://github.com/mizares/claude-harness/archive/refs/heads/main.tar.gz
tmp=""

usage() {
  cat <<'EOF'
Uso: .claude/scripts/harness.sh pull [ruta...]
     .claude/scripts/harness.sh push <ruta> [ruta...]

  pull   plantilla (GitHub) → proyecto; sin rutas, lo actualiza todo.
         Antes de sobrescribir archivos distintos, pide confirmación.
  push   proyecto → plantilla local

Sin el script en el proyecto, desde su raíz:
  curl -fsSL https://raw.githubusercontent.com/mizares/claude-harness/main/.claude/scripts/harness.sh | bash -s pull

Rutas relativas a .claude/ (archivos o carpetas):
  CLAUDE.md, rules/, skills/, agents/, hooks/, scripts/
  settings.json solo muestra las diferencias; pull lo crea si no existe.
  pull sin rutas crea además PROJECT.md si no existe.

Solo en pull, y relativa a la raíz del proyecto: .vscode/settings.json
  Se reemplaza entero: los ajustes personales van en los de usuario de VS Code.

push busca la plantilla en ../claude-harness; para usar otra ubicación:
  HARNESS_DIR=/ruta/a/claude-harness .claude/scripts/harness.sh push rules/mi-regla.md
Con HARNESS_DIR, pull lee de esa copia en disco en lugar de GitHub.
EOF
}

fail() {
  echo "Error: $*" >&2
  exit 1
}

cleanup() {
  [ -z "$tmp" ] || rm -rf "$tmp"
}

# Deja en $tmp/src la última versión publicada de la plantilla.
download() {
  trap cleanup EXIT
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/harness.XXXXXX")
  curl -fsSL "$TARBALL" -o "$tmp/template.tar.gz" || fail "no se pudo descargar $TARBALL"
  mkdir "$tmp/src"
  tar -xzf "$tmp/template.tar.gz" -C "$tmp/src" --strip-components=1 || fail "no se pudo extraer $TARBALL"
}

# Pregunta antes de sobrescribir. Recibe pares «ruta relativa a la raíz» y «marca».
# Usa /dev/tty porque por tubería (curl | bash) stdin es el propio script.
confirm_replace() {
  local src=$1 dest=$2 answer i
  shift 2
  local files=("$@")

  (: </dev/tty >/dev/tty) 2>/dev/null ||
    fail "hay archivos que se sobrescribirían y no hay terminal para confirmarlo; no se cambió nada"

  {
    echo "Se sobrescribirán estos archivos:"
    for ((i = 0; i < ${#files[@]}; i += 2)); do
      echo "  ${files[i]}${files[i + 1]}"
    done
  } >/dev/tty

  while true; do
    printf '¿Sobrescribirlos? [y/N, d = ver diferencias] ' >/dev/tty
    answer=""
    read -r answer </dev/tty || answer=n
    case "$answer" in
      [yY]) return 0 ;;
      "" | [nN]) break ;;
      [dD])
        echo "Diferencias (- proyecto, + plantilla):" >/dev/tty
        for ((i = 0; i < ${#files[@]}; i += 2)); do
          # git diff sale con 1 cuando hay diferencias.
          git --no-pager diff --no-index --no-ext-diff -- \
            "$dest/${files[i]}" "$src/${files[i]}" >/dev/tty || true
        done
        ;;
    esac
  done

  echo "Cancelado: no se cambió nada." >&2
  exit 1
}

main() {
  case "${1:-}" in
    push | pull) ;;
    -h | --help) usage; exit 0 ;;
    *) usage >&2; exit 1 ;;
  esac
  local mode=$1 full=false
  shift
  if [ $# -eq 0 ]; then
    [ "$mode" = pull ] || { usage >&2; exit 1; }
    full=true
  fi

  # Por tubería (curl | bash) no hay archivo del script: el proyecto es el directorio actual.
  local project script=${BASH_SOURCE[0]:-}
  if [ -n "$script" ]; then
    project=$(cd "$(dirname "$script")/../.." && pwd -P)
  else
    project=$(pwd -P)
    if [ ! -d "$project/.claude" ]; then
      local prefix
      prefix=$(git -C "$project" rev-parse --show-prefix 2>/dev/null) || fail "no es un repo git: $project"
      [ -z "$prefix" ] || fail "ejecútalo desde la raíz del proyecto: $project no tiene .claude/"
    fi
  fi

  local arg path settings=false
  local paths=()
  for arg in ${1+"$@"}; do
    # La única ruta fuera de .claude/; no se acepta en push.
    if [ "$mode" = pull ] && [ "${arg#./}" = .vscode/settings.json ]; then
      paths+=(.vscode/settings.json)
      continue
    fi
    path=${arg#./}
    path=${path#.claude/}
    while [ "$path" != "${path%/}" ]; do path=${path%/}; done

    case "/$path/" in
      */../* | */./* | *//*) fail "ruta no válida: $arg" ;;
    esac
    case "$path" in
      settings.json) settings=true ;;
      CLAUDE.md | rules | rules/* | skills | skills/* | agents | agents/* | hooks | hooks/* | scripts | scripts/*) paths+=(".claude/$path") ;;
      *) fail "ruta no permitida: $arg (es propia de cada proyecto o no es genérica)" ;;
    esac
  done

  local harness src dest origin
  if [ "$mode" = pull ]; then
    git -C "$project" rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "el destino no es un repo git: $project"
  fi
  if [ "$mode" = pull ] && [ -z "${HARNESS_DIR:-}" ]; then
    origin=$(git -C "$project" remote get-url origin 2>/dev/null || true)
    origin=${origin%/}
    case "${origin%.git}" in
      *[:/]mizares/claude-harness) fail "ejecútalo desde un proyecto, no desde la plantilla" ;;
    esac
    download
    src=$tmp/src dest=$project origin=$TARBALL
    [ -f "$src/.claude/CLAUDE.md" ] || fail "la descarga no contiene la plantilla: $TARBALL"
  else
    harness=${HARNESS_DIR:-$project/../claude-harness}
    [ -f "$harness/.claude/CLAUDE.md" ] || fail "no encuentro la plantilla en $harness (usa HARNESS_DIR)"
    harness=$(cd "$harness" && pwd -P)
    [ ! "$project" -ef "$harness" ] || fail "ejecútalo desde un proyecto, no desde la plantilla"
    if [ "$mode" = push ]; then
      src=$project dest=$harness
      git -C "$dest" rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "el destino no es un repo git: $dest"
    else
      src=$harness dest=$project origin=$harness
    fi
  fi

  # Primero se valida todo; solo después se copia.
  local from to
  local specs=() create=()

  if $full; then
    for path in CLAUDE.md rules skills agents hooks scripts; do
      if [ -e "$src/.claude/$path" ]; then paths+=(".claude/$path"); fi
    done
    if [ "$mode" = pull ] && [ -e "$src/.vscode/settings.json" ]; then paths+=(.vscode/settings.json); fi
    settings=true
    if [ ! -e "$dest/.claude/PROJECT.md" ] && [ ! -L "$dest/.claude/PROJECT.md" ]; then
      create+=(PROJECT.md)
    fi
  fi
  if $settings; then
    from=$src/.claude/settings.json
    to=$dest/.claude/settings.json
    [ -f "$from" ] || fail "no existe en el origen: $from"
    if [ "$mode" = pull ] && [ ! -e "$to" ] && [ ! -L "$to" ]; then
      create+=(settings.json)
      settings=false
    else
      [ -f "$to" ] || fail "no existe en el destino: $to"
    fi
  fi

  if [ ${#create[@]} -gt 0 ]; then
    for path in "${create[@]}"; do
      [ -f "$src/.claude/$path" ] || fail "no existe en el origen: $src/.claude/$path"
      specs+=(":(literal).claude/$path")
    done
  fi

  # Las rutas de paths son relativas a la raíz; en los mensajes se omite .claude/.
  if [ ${#paths[@]} -gt 0 ]; then
    local parent
    for path in "${paths[@]}"; do
      from=$src/$path
      to=$dest/$path
      [ -e "$from" ] || fail "no existe en el origen: $from"
      if [ -e "$to" ]; then
        if [ -d "$from" ] && [ ! -d "$to" ]; then fail "carpeta en el origen, archivo en el destino: ${path#.claude/}"; fi
        if [ ! -d "$from" ] && [ -d "$to" ]; then fail "archivo en el origen, carpeta en el destino: ${path#.claude/}"; fi
      fi
      # Un archivo donde va una carpeta haría fallar la copia a medias.
      parent=$path
      while [ "$mode" = pull ] && [ "$parent" != "${parent%/*}" ]; do
        parent=${parent%/*}
        if [ -e "$dest/$parent" ] || [ -L "$dest/$parent" ]; then
          [ -d "$dest/$parent" ] || fail "carpeta en el origen, archivo en el destino: ${parent#.claude/}"
        fi
      done
      specs+=(":(literal)$path")
    done
  fi

  if [ "$mode" = pull ]; then echo "Origen: $origin"; fi

  if [ ${#specs[@]} -gt 0 ]; then
    local pending
    pending=$(git -C "$dest" status --porcelain --untracked-files=all -- "${specs[@]}")
    [ -z "$pending" ] || fail "hay cambios sin commit en el destino ($dest):
$pending"

    # git status no muestra los archivos ignorados: sobrescribir uno sería irrecuperable.
    local rel mark unsafe="" hidden="" seen=$'\n'
    local replaced=()
    if [ ${#paths[@]} -gt 0 ]; then
      for path in "${paths[@]}"; do
        while IFS= read -r rel; do
          from=$src/$rel
          to=$dest/$rel
          if [ -e "$to" ] || [ -L "$to" ]; then
            if [ -d "$from" ]; then
              if [ -d "$to" ]; then
                # rsync cambiaría por una carpeta un enlace que esté dentro de la ruta copiada.
                [ "$mode" = push ] || [ "$rel" = "$path" ] || [ ! -L "$to" ] ||
                  fail "carpeta en el origen, enlace en el destino: ${rel#.claude/}"
                continue
              fi
              [ "$mode" = push ] || fail "carpeta en el origen, archivo en el destino: ${rel#.claude/}"
            else
              [ "$mode" = push ] || [ ! -d "$to" ] || fail "archivo en el origen, carpeta en el destino: ${rel#.claude/}"
              if cmp -s "$from" "$to"; then continue; fi
            fi
            mark=""
            git -C "$dest" ls-files --error-unmatch -- ":(literal)$rel" >/dev/null 2>&1 || {
              mark="  (git no lo puede recuperar)"
              unsafe="$unsafe
  $rel"
            }
            # Dos rutas pedidas pueden incluir el mismo archivo.
            case "$seen" in
              *$'\n'"$rel"$'\n'*) ;;
              *)
                seen="$seen$rel"$'\n'
                replaced+=("$rel" "$mark")
                ;;
            esac
          elif [ ! -d "$from" ] && git -C "$dest" check-ignore -q -- "$rel" 2>/dev/null; then
            hidden="$hidden
  $rel"
          fi
        done < <(cd "$src" && find "$path" ! -name .DS_Store ! -name __pycache__ ! -path '*/__pycache__/*')
      done
    fi
    if [ "$mode" = push ]; then
      [ -z "$unsafe" ] || fail "se sobrescribirían archivos ignorados por git en $dest (no se podrían recuperar):$unsafe"
    elif [ ${#replaced[@]} -gt 0 ]; then
      confirm_replace "$src" "$dest" "${replaced[@]}"
    fi

    if [ ${#create[@]} -gt 0 ]; then
      mkdir -p "$dest/.claude"
      for path in "${create[@]}"; do
        cp "$src/.claude/$path" "$dest/.claude/$path"
        if git -C "$dest" check-ignore -q -- ".claude/$path"; then
          hidden="$hidden
  .claude/$path"
        fi
      done
    fi

    if [ ${#paths[@]} -gt 0 ]; then
      for path in "${paths[@]}"; do
        from=$src/$path
        to=$dest/$path
        mkdir -p "$(dirname "$to")"
        if [ -d "$from" ]; then
          rsync -ac --exclude .DS_Store --exclude __pycache__ "$from/" "$to/"
        else
          rsync -ac "$from" "$to"
        fi
      done
    fi

    local changes
    changes=$(git -C "$dest" status --short --untracked-files=all -- "${specs[@]}")
    if [ -n "$changes" ]; then
      echo "Cambios en $dest:"
      echo "$changes"
      echo
      echo "Revisa con: git -C \"$dest\" diff"
      echo "Los archivos nuevos (??) no aparecen en diff: ábrelos antes del commit."
    fi
    if [ -n "$hidden" ]; then
      echo "Archivos nuevos que git ignora (no aparecen en git status):$hidden"
    fi
    if [ -z "$changes$hidden" ]; then
      echo "Sin cambios: el destino ya estaba al día."
    fi

    if [ ${#create[@]} -gt 0 ]; then
      for path in "${create[@]}"; do
        case "$path" in
          PROJECT.md) echo "Completa .claude/PROJECT.md con los datos del proyecto." ;;
          settings.json)
            if [ -e "$dest/.claude/settings.local.json" ]; then
              echo "Nota: ya existía .claude/settings.local.json; revisa que no duplique la configuración de settings.json (p. ej. hooks)."
            fi
            ;;
        esac
      done
    fi
  fi

  if $settings; then
    from=$src/.claude/settings.json
    to=$dest/.claude/settings.json
    echo "settings.json no se copia. Diferencias (- destino, + origen):"
    if git --no-pager diff --no-index -- "$to" "$from"; then echo "Ninguna."; fi
  fi
}

# En una sola línea y sin stdin: por tubería, stdin es el propio script.
main "$@" </dev/null; exit
