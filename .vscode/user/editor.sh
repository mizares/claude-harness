#!/usr/bin/env bash
#
# Instala en RSCode o VS Code la configuración personal de esta carpeta, o la guarda desde el editor.
# Nunca hace commit ni push.

set -euo pipefail

VSCODE_APP_CLI="/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code"
FILES=(settings.json keybindings.json)
ID_PATTERN='^[A-Za-z0-9][A-Za-z0-9_-]*\.[A-Za-z0-9][A-Za-z0-9_.-]*$'

tmp=""

usage() {
  cat <<'EOF'
Uso: .vscode/user/editor.sh install rscode|vscode
     .vscode/user/editor.sh save rscode|vscode

  install   repositorio → editor. Deja el editor igual que el repositorio:
            sobrescribe settings.json y keybindings.json (con copia de seguridad),
            instala las extensiones que faltan y DESINSTALA las que no están en la lista.
  save      editor → repositorio. Muestra las diferencias antes de guardar.

Ambos piden confirmación antes de cambiar algo.
EOF
}

fail() {
  echo "Error: $*" >&2
  exit 1
}

cleanup() {
  [ -z "$tmp" ] || rm -rf "$tmp"
}

has_tty() {
  (: </dev/tty >/dev/tty) 2>/dev/null
}

# Deja en $answer lo que se responde en la terminal; EOF cuenta como «no».
ask() {
  printf '%s' "$1" >/dev/tty
  answer=""
  read -r answer </dev/tty || answer=n
}

# Líneas de $1 que no están en $2, sin distinguir mayúsculas.
missing_from() {
  awk 'NR == FNR { seen[tolower($0)] = 1; next } $0 != "" && !seen[tolower($0)]' \
    <(printf '%s\n' "$2") <(printf '%s\n' "$1")
}

count_lines() {
  printf '%s\n' "$1" | grep -c . || true
}

indent() {
  [ -z "$1" ] || printf '%s\n' "$1" | sed 's/^/  /'
}

# IDs de un extensions.txt: sin comentarios, líneas vacías ni repetidos.
read_list() {
  sed -e 's/#.*//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' "$1" |
    awk '$0 != "" && !seen[tolower($0)]++'
}

# Deja en $installed las extensiones del editor. Sin stdin, para que la CLI no consuma listas.
list_installed() {
  local output
  output=$("$cli" --list-extensions </dev/null) || return 1
  installed=$(printf '%s\n' "$output" | tr -d '\r' | grep -E "$ID_PATTERN" || true)
}

# Diferencias entre dos archivos; el que no existe cuenta como vacío.
show_diff() {
  local old=$1 new=$2 old_label=$3 new_label=$4 status=0
  [ -e "$old" ] || old=/dev/null
  diff -u -L "$old_label" -L "$new_label" "$old" "$new" || status=$?
  # diff sale con 1 cuando hay diferencias.
  [ "$status" -le 1 ] || fail "no se pudieron comparar $old_label y $new_label"
}

# Avisa de líneas que quizá no deban publicarse. Muestra la clave y el número de línea, nunca el valor.
scan_private() {
  LC_ALL=C awk -v name="$2" '
    function private_value(text) {
      text = tolower(text)
      return text ~ /\/users\// || text ~ /\/home\// ||
        text ~ /[a-z]:(\\|\/)+users(\\|\/)/ ||
        text ~ /[a-z][a-z0-9+.-]*:\/\/[^\/" \t]*@/
    }
    {
      rest = $0
      secret = ""
      current = ""
      while (match(rest, /"([^"\\]|\\.)*"/)) {
        string = substr(rest, RSTART + 1, RLENGTH - 2)
        rest = substr(rest, RSTART + RLENGTH)
        if (rest ~ /^[ \t]*:/) {
          current = string
          if (tolower(string) ~ /token|secret|password|apikey|api_key|credential/) {
            secret = secret (secret == "" ? "" : ", ") string
          }
        }
      }
      if (current != "") last = current
      if (secret != "" || private_value($0)) {
        key = secret != "" ? secret : last
        if (key == "") key = "(sin clave)"
        else if (private_value(key)) key = "(clave oculta)"
        printf "  %s, línea %d: %s\n", name, NR, key
      }
    }
  ' "$1"
}

backup() {
  local file=$1 copy
  copy=$file.bak-$(date +%Y%m%d-%H%M%S)
  # Dos instalaciones en el mismo segundo no deben pisar la copia anterior.
  while [ -e "$copy" ]; do
    sleep 1
    copy=$file.bak-$(date +%Y%m%d-%H%M%S)
  done
  cp -p "$file" "$copy"
  echo "Copia de seguridad: $copy"
}

print_plan() {
  local file
  echo "Editor: $editor ($user_dir)"
  if [ -n "$changed" ]; then
    echo "Archivos:"
    while IFS= read -r file; do
      if [ -e "$user_dir/$file" ]; then
        echo "  sobrescribir  $file  (con copia de seguridad)"
      else
        echo "  crear         $file"
      fi
    done <<<"$changed"
  fi
  if [ -n "$to_install" ]; then
    echo "Extensiones que se instalarán ($(count_lines "$to_install")):"
    indent "$to_install"
  fi
  if [ -n "$to_remove" ]; then
    echo "Extensiones que se DESINSTALARÁN ($(count_lines "$to_remove")):"
    indent "$to_remove"
  fi
}

install_diff() {
  local file
  if [ -z "$changed" ]; then
    echo "Los archivos no cambian; solo las extensiones."
    return
  fi
  echo "Diferencias (- editor, + repositorio):"
  while IFS= read -r file; do
    show_diff "$user_dir/$file" "$source_dir/$file" "editor/$file" "repositorio/$file"
  done <<<"$changed"
}

# Desinstala lo confirmado. El editor puede negarse si otra extensión depende de ella:
# se reintenta mientras una pasada consiga quitar alguna.
remove_extensions() {
  local pending=$to_remove failed removed id
  while [ -n "$pending" ]; do
    failed=""
    removed=false
    while IFS= read -r id; do
      if "$cli" --uninstall-extension "$id" </dev/null; then
        removed=true
      else
        failed=$failed$id$'\n'
      fi
    done <<<"$pending"
    pending=${failed%$'\n'}
    $removed || break
  done
}

install_config() {
  local file wanted invalid answer id missing extra

  for file in "${FILES[@]}" extensions.txt; do
    [ -f "$source_dir/$file" ] && [ -r "$source_dir/$file" ] || fail "no se puede leer $source_dir/$file"
  done
  wanted=$(read_list "$source_dir/extensions.txt")
  [ -n "$wanted" ] || fail "extensions.txt no contiene ninguna extensión: se desinstalarían todas"
  invalid=$(printf '%s\n' "$wanted" | grep -vE "$ID_PATTERN" || true)
  [ -z "$invalid" ] || fail "extensions.txt tiene líneas que no son un ID de extensión:
$(indent "$invalid")"

  [ ! -e "$user_dir" ] || [ -d "$user_dir" ] || fail "no es una carpeta: $user_dir"
  local changed=""
  for file in "${FILES[@]}"; do
    [ ! -d "$user_dir/$file" ] || fail "es una carpeta y debería ser un archivo: $user_dir/$file"
    cmp -s "$source_dir/$file" "$user_dir/$file" || changed=$changed$file$'\n'
  done
  changed=${changed%$'\n'}

  list_installed || fail "no se pudieron listar las extensiones de $editor; no se cambió nada"
  local to_install to_remove
  to_install=$(missing_from "$wanted" "$installed")
  to_remove=$(missing_from "$installed" "$wanted")

  if [ -z "$changed$to_install$to_remove" ]; then
    echo "Sin cambios: $editor ya está igual que el repositorio."
    return
  fi

  if ! has_tty; then
    print_plan
    fail "no hay terminal para confirmar; no se cambió nada"
  fi
  print_plan >/dev/tty
  while true; do
    ask '¿Aplicar estos cambios? [y/N, d = ver diferencias] '
    case "$answer" in
      [yY]) break ;;
      [dD]) install_diff >/dev/tty ;;
      *)
        echo "Cancelado: no se cambió nada." >&2
        exit 1
        ;;
    esac
  done

  if [ -n "$changed" ]; then
    mkdir -p "$user_dir"
    while IFS= read -r file; do
      [ ! -e "$user_dir/$file" ] || backup "$user_dir/$file"
      cp "$source_dir/$file" "$user_dir/$file"
      echo "Copiado: $user_dir/$file"
    done <<<"$changed"
  fi

  # El resultado de cada orden se comprueba al final, listando de nuevo.
  if [ -n "$to_install" ]; then
    while IFS= read -r id; do
      "$cli" --install-extension "$id" </dev/null || echo "Falló la instalación de $id" >&2
    done <<<"$to_install"
  fi
  remove_extensions

  list_installed || fail "no se pudo comprobar el resultado: falló el listado de extensiones"
  missing=$(missing_from "$wanted" "$installed")
  extra=$(missing_from "$installed" "$wanted")
  if [ -n "$missing$extra" ]; then
    {
      echo "Error: las extensiones no quedaron igual que en la lista."
      if [ -n "$missing" ]; then
        echo "Sin instalar:"
        indent "$missing"
      fi
      if [ -n "$extra" ]; then
        echo "Sin desinstalar:"
        indent "$extra"
      fi
    } >&2
    exit 1
  fi
  echo "Listo: $editor está igual que el repositorio. Reinícialo si está abierto."
}

save_report() {
  local file
  if [ -n "$changed" ] || [ -n "$added$deleted" ]; then
    echo "Diferencias (- repositorio, + $editor):"
  fi
  if [ -n "$changed" ]; then
    while IFS= read -r file; do
      show_diff "$source_dir/$file" "$tmp/$file" "repositorio/$file" "editor/$file"
    done <<<"$changed"
  fi
  if [ -n "$added" ]; then
    echo "Extensiones que se añaden a la lista ($(count_lines "$added")):"
    indent "$added"
  fi
  if [ -n "$deleted" ]; then
    echo "Extensiones que se quitan de la lista ($(count_lines "$deleted")):"
    indent "$deleted"
  fi
  if [ -n "$warnings" ]; then
    echo
    echo "AVISO: el repositorio es público. Revisa estas líneas antes de guardar:"
    echo "$warnings"
  fi
}

save_config() {
  local file answer listed="" changed="" warnings="" found added deleted

  list_installed || fail "no se pudieron listar las extensiones de $editor; no se cambió nada"
  [ -d "$source_dir" ] && [ -w "$source_dir" ] || fail "no se puede escribir en $source_dir"

  # Se trabaja sobre una copia: se guarda exactamente lo que se mostró.
  trap cleanup EXIT
  tmp=$(mktemp -d "${TMPDIR:-/tmp}/editor-config.XXXXXX")
  for file in "${FILES[@]}"; do
    if [ ! -f "$user_dir/$file" ]; then
      echo "No existe en el editor: $user_dir/$file (se conserva la copia del repositorio)."
      continue
    fi
    cp "$user_dir/$file" "$tmp/$file"
    if ! cmp -s "$tmp/$file" "$source_dir/$file"; then
      changed=$changed$file$'\n'
      found=$(scan_private "$tmp/$file" "$file")
      [ -z "$found" ] || warnings=$warnings$found$'\n'
    fi
  done
  changed=${changed%$'\n'}
  warnings=${warnings%$'\n'}

  [ ! -f "$source_dir/extensions.txt" ] || listed=$(read_list "$source_dir/extensions.txt")
  added=$(missing_from "$installed" "$listed")
  deleted=$(missing_from "$listed" "$installed")

  if [ -z "$changed$added$deleted" ]; then
    echo "Sin diferencias: no hay nada que guardar."
    return
  fi

  if ! has_tty; then
    save_report
    fail "no hay terminal para confirmar; no se guardó nada"
  fi
  save_report >/dev/tty
  ask '¿Guardar en el repositorio? [y/N] '
  case "$answer" in
    [yY]) ;;
    *)
      echo "Cancelado: no se guardó nada." >&2
      exit 1
      ;;
  esac

  if [ -n "$changed" ]; then
    while IFS= read -r file; do
      cp "$tmp/$file" "$source_dir/$file"
      echo "Guardado: $source_dir/$file"
    done <<<"$changed"
  fi
  if [ -n "$added$deleted" ]; then
    printf '%s\n' "$installed" | awk '$0 != "" && !seen[tolower($0)]++' | LC_ALL=C sort -f >"$source_dir/extensions.txt"
    echo "Guardado: $source_dir/extensions.txt"
  fi
  echo "Revisa con git diff antes del commit."
}

main() {
  case "${1:-}" in
    -h | --help) usage; exit 0 ;;
  esac
  [ $# -eq 2 ] || { usage >&2; exit 1; }
  local action=$1
  shift
  case "$action" in
    install | save) ;;
    *) usage >&2; exit 1 ;;
  esac
  case "$1" in
    rscode | vscode) ;;
    *) usage >&2; exit 1 ;;
  esac

  [ "$(uname -s)" = Darwin ] || fail "este script solo funciona en macOS"

  local editor user_dir cli source_dir installed=""
  source_dir=$(CDPATH='' cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
  if [ "$1" = rscode ]; then
    editor=RSCode
    user_dir=$HOME/.rscode/User
    cli=$(type -P rscode) || fail "no se encuentra la orden «rscode» en el PATH"
  else
    editor="VS Code"
    user_dir="$HOME/Library/Application Support/Code/User"
    if ! cli=$(type -P code); then
      cli=$VSCODE_APP_CLI
      [ -x "$cli" ] || fail "no se encuentra la orden «code» en el PATH ni en /Applications"
    fi
  fi

  if [ "$action" = save ]; then
    save_config
  else
    install_config
  fi
}

main "$@"
