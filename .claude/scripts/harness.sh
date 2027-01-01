#!/usr/bin/env bash
#
# Copia archivos genéricos de .claude/ entre un proyecto y la plantilla.
# pull instala la última versión publicada (tag vX.Y.Z) y trae además .vscode/settings.json.
# Nunca borra archivos, ni hace commit o push.

set -euo pipefail

REPO=https://github.com/mizares/claude-harness
tmp=""

usage() {
  cat <<'EOF'
Uso: .claude/scripts/harness.sh pull [ruta...]
     .claude/scripts/harness.sh push <ruta> [ruta...]

  pull   plantilla (GitHub) → proyecto; sin rutas, lo actualiza todo.
         Instala la última versión publicada y muestra sus cambios.
         Antes de sobrescribir archivos distintos, pide confirmación.
  push   proyecto → plantilla local

Sin el script en el proyecto, desde su raíz:
  curl -fsSL https://raw.githubusercontent.com/mizares/claude-harness/main/.claude/scripts/harness.sh | bash -s pull

Rutas relativas a .claude/ (archivos o carpetas):
  CLAUDE.md, rules/, skills/, agents/, hooks/, scripts/
  settings.json solo muestra las diferencias; pull lo crea si no existe.
  pull sin rutas crea además PROJECT.md si no existe.
  pull sin rutas anota la versión en .claude/VERSION; con rutas, no.

Solo en pull, y relativa a la raíz del proyecto: .vscode/settings.json
  Se reemplaza entero: los ajustes personales van en los de usuario de VS Code.

push busca la plantilla en ../claude-harness; para usar otra ubicación:
  HARNESS_DIR=/ruta/a/claude-harness .claude/scripts/harness.sh push rules/mi-regla.md
Con HARNESS_DIR, pull lee de esa copia en disco en lugar de GitHub y anota
la versión como X.Y.Z+local.
Para que pull instale una versión concreta (no se combina con HARNESS_DIR):
  HARNESS_VERSION=v1.2.0 .claude/scripts/harness.sh pull
  curl -fsSL <URL de arriba> | HARNESS_VERSION=v1.2.0 bash -s pull
EOF
}

fail() {
  echo "Error: $*" >&2
  exit 1
}

cleanup() {
  [ -z "$tmp" ] || rm -rf "$tmp"
}

# Indica si el argumento tiene la forma X.Y.Z.
is_version() {
  local pattern='^[0-9]+\.[0-9]+\.[0-9]+$'
  [[ $1 =~ $pattern ]]
}

# Indica si el argumento es el nombre de un tag de versión, vX.Y.Z.
is_tag() {
  [[ $1 == v* ]] && is_version "${1#v}"
}

# Compara dos versiones por componentes numéricos y escribe -1, 0 o 1.
# Admite «v» delante y el sufijo «+local», que se ignoran.
version_cmp() {
  local a=${1#v} b=${2#v} i
  local x=() y=()
  IFS=. read -r -a x <<<"${a%+local}"
  IFS=. read -r -a y <<<"${b%+local}"
  for i in 0 1 2; do
    # 10# evita que un cero a la izquierda se lea como octal.
    if ((10#${x[i]} > 10#${y[i]})); then echo 1; return; fi
    if ((10#${x[i]} < 10#${y[i]})); then echo -1; return; fi
  done
  echo 0
}

# Escribe la versión de un archivo VERSION (X.Y.Z o X.Y.Z+local); nada si no existe o no es válida.
read_version() {
  local line=""
  [ -f "$1" ] || return 0
  read -r line <"$1" || true
  line=${line%$'\r'}
  if is_version "${line%+local}"; then echo "$line"; fi
}

# Escribe el tag vX.Y.Z más alto publicado en la plantilla.
latest_tag() {
  local refs ref best=""
  refs=$(GIT_TERMINAL_PROMPT=0 git ls-remote --tags --refs "$REPO.git") ||
    fail "no se pudieron consultar las versiones publicadas en $REPO"
  while read -r _ ref; do
    ref=${ref#refs/tags/}
    is_tag "$ref" || continue
    if [ -z "$best" ] || [ "$(version_cmp "$ref" "$best")" = 1 ]; then best=$ref; fi
  done <<<"$refs"
  [ -n "$best" ] || fail "no hay ninguna versión publicada (tag vX.Y.Z) en $REPO"
  echo "$best"
}

# Deja en $tmp/src la plantilla descargada de la URL recibida.
download() {
  local url=$1
  trap cleanup EXIT
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/harness.XXXXXX")
  curl -fsSL "$url" -o "$tmp/template.tar.gz" || fail "no se pudo descargar $url"
  mkdir "$tmp/src"
  tar -xzf "$tmp/template.tar.gz" -C "$tmp/src" --strip-components=1 || fail "no se pudo extraer $url"
}

# Escribe las secciones del changelog posteriores a la versión instalada y hasta la de destino.
# Sin versión instalada, solo la de destino.
changelog_between() {
  local installed=$1 target=$2 file=$3 line version show=false
  local header='^## \[([0-9]+\.[0-9]+\.[0-9]+)\]'
  [ -f "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    if [[ $line == "## "* ]]; then
      show=false
      if [[ $line =~ $header ]]; then
        version=${BASH_REMATCH[1]}
        if [ -z "$installed" ]; then
          if [ "$(version_cmp "$version" "$target")" = 0 ]; then show=true; fi
        elif [ "$(version_cmp "$version" "$installed")" = 1 ] && [ "$(version_cmp "$version" "$target")" != 1 ]; then
          show=true
        fi
      fi
    fi
    if $show; then printf '%s\n' "$line"; fi
  done <"$file"
}

# Muestra «instalada → destino» y, si se avanza de versión, sus cambios.
show_version() {
  local installed=$1 target=$2 file=$3 order="" note="" notes
  if [ -n "$installed" ]; then
    order=$(version_cmp "$target" "$installed")
    if [ "$order" = 0 ]; then
      case "$installed $target" in
        *+local*) note=" (mismo número; una copia +local puede tener otro contenido)" ;;
        *) note=" (misma versión)" ;;
      esac
    fi
    echo "Plantilla: v$installed → v$target$note"
  else
    echo "Plantilla: versión desconocida → v$target"
  fi

  case "$order" in
    -1) echo "Aviso: es una versión anterior. Los archivos añadidos por versiones posteriores no se eliminan." ;;
    0) ;;
    *)
      notes=$(changelog_between "$installed" "$target" "$file")
      echo
      if [ -n "$notes" ]; then
        # El texto viene de la red: sin caracteres de control, que el terminal interpretaría.
        printf '%s\n' "$notes" | LC_ALL=C tr -d '\000-\010\013-\037\177'
      else
        echo "El changelog no describe esta versión."
      fi
      echo
      ;;
  esac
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

  local harness src dest origin tag="" target="" installed="" suffix=""
  if [ "$mode" = pull ]; then
    git -C "$project" rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "el destino no es un repo git: $project"
  fi
  if [ "$mode" = pull ] && [ -n "${HARNESS_VERSION:-}" ]; then
    [ -z "${HARNESS_DIR:-}" ] || fail "HARNESS_VERSION y HARNESS_DIR no se pueden usar a la vez"
    is_tag "$HARNESS_VERSION" || fail "HARNESS_VERSION debe tener la forma vX.Y.Z: $HARNESS_VERSION"
    tag=$HARNESS_VERSION
  fi
  if [ "$mode" = pull ] && [ -z "${HARNESS_DIR:-}" ]; then
    origin=$(git -C "$project" remote get-url origin 2>/dev/null || true)
    origin=${origin%/}
    case "${origin%.git}" in
      *[:/]mizares/claude-harness) fail "ejecútalo desde un proyecto, no desde la plantilla" ;;
    esac
    [ -n "$tag" ] || tag=$(latest_tag)
    origin=$REPO/archive/refs/tags/$tag.tar.gz
    download "$origin"
    src=$tmp/src dest=$project target=${tag#v}
    [ -f "$src/.claude/CLAUDE.md" ] || fail "la descarga no contiene la plantilla: $origin"
    [ "$(read_version "$src/.claude/VERSION")" = "$target" ] ||
      fail "la versión $tag no se puede instalar: su .claude/VERSION falta o no coincide con el tag"
  else
    harness=${HARNESS_DIR:-$project/../claude-harness}
    [ -f "$harness/.claude/CLAUDE.md" ] || fail "no encuentro la plantilla en $harness (usa HARNESS_DIR)"
    harness=$(cd "$harness" && pwd -P)
    [ ! "$project" -ef "$harness" ] || fail "ejecútalo desde un proyecto, no desde la plantilla"
    if [ "$mode" = push ]; then
      src=$project dest=$harness
      git -C "$dest" rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "el destino no es un repo git: $dest"
    else
      src=$harness dest=$project origin=$harness suffix=+local
      target=$(read_version "$src/.claude/VERSION")
      [ -n "$target" ] || fail "la plantilla de $harness no tiene una versión válida en .claude/VERSION"
      target=${target%+local}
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

  # La versión se anota solo en un pull completo. No se lista entre lo que se sobrescribe,
  # pero pasa las mismas comprobaciones de cambios sin commit y de tipo.
  if [ "$mode" = pull ] && $full; then
    [ ! -d "$dest/.claude/VERSION" ] || fail "archivo en el origen, carpeta en el destino: VERSION"
    specs+=(":(literal).claude/VERSION")
  fi

  if [ "$mode" = pull ]; then
    echo "Origen: $origin"
    installed=$(read_version "$dest/.claude/VERSION")
    show_version "$installed" "$target$suffix" "$src/CHANGELOG.md"
    $full || echo "Pull con rutas: no se anota la versión en .claude/VERSION."
  fi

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

    # Lo último en escribirse: una copia interrumpida no anuncia una versión que no tiene.
    if [ "$mode" = pull ] && $full; then
      to=$dest/.claude/VERSION
      if [ -L "$to" ] || [ "$(cat "$to" 2>/dev/null || true)" != "$target$suffix" ]; then
        local new=false
        [ -e "$to" ] || new=true
        mkdir -p "$dest/.claude"
        # Si es un enlace, se reemplaza en lugar de escribir en su destino.
        rm -f "$to"
        echo "$target$suffix" >"$to"
        if $new && git -C "$dest" check-ignore -q -- .claude/VERSION; then
          hidden="$hidden
  .claude/VERSION"
        fi
      fi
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
