# claude-harness

Plantilla base para iniciar proyectos con Claude Code: reglas, skills, agents, hooks y configuración de VS Code. También guarda la [configuración personal del editor](#configuración-personal-del-editor).

## Crear un proyecto

### Con repo en GitHub

Crea el repo en GitHub y lo clona en local:

```bash
gh repo create mi-proyecto --template mizares/claude-harness --private --clone
cd mi-proyecto
```

### Solo en local

Desde cualquier carpeta. Descarga lo último de `main` en GitHub, sin historial ni repo git:

```bash
mkdir mi-proyecto && cd "$_" &&
curl -fsSL https://github.com/mizares/claude-harness/archive/refs/heads/main.tar.gz | tar -xz --strip-components=1
```

Para subirlo más adelante:

```bash
git init &&
git add . &&
git commit -m "chore: iniciar desde claude-harness" &&
gh repo create mi-proyecto --private --source=. --push
```

### Primeros pasos

1. Reemplaza este README por el del proyecto.
2. Completa `.claude/PROJECT.md`.
3. Amplía `.gitignore` según el stack.
4. Borra `.vscode/user/`: es la configuración personal del editor y no es parte del proyecto.
5. Si el repo será público, configura el email antes del primer commit:
   `git config user.email "61763448+mizares@users.noreply.github.com"`

## Usar en un proyecto existente

Desde la raíz del proyecto, con esta línea se instala la plantilla o se actualiza un `.claude/` que no tiene este `pull`:

```bash
curl -fsSL https://raw.githubusercontent.com/mizares/claude-harness/main/.claude/scripts/harness.sh | bash -s pull
```

A partir de ahí:

```bash
.claude/scripts/harness.sh pull
git diff
```

- El proyecto debe ser un repo git sin cambios sin commit en lo que se actualiza.
- Sobrescribe los archivos con el mismo nombre, incluido `CLAUDE.md`: lo propio del proyecto va en `PROJECT.md`. Antes de sobrescribir archivos distintos, los lista y pide confirmación (`y/N`; `d` muestra las diferencias); señala los que git no puede recuperar, como los ignorados, para que los respaldes antes. Sin terminal para responder, no cambia nada.
- Actualiza `.vscode/settings.json` reemplazando el archivo entero: los valores propios del proyecto que tenga (p. ej. el puerto de Live Server o los colores de Peacock) se pierden. Los ajustes personales van en los ajustes de usuario del editor (ver [Configuración personal del editor](#configuración-personal-del-editor)).
- No borra archivos ni toca `spec/`, `docs/`, `README.md`, `.gitignore` ni el resto de `.vscode/`.
- Crea `PROJECT.md` y `settings.json` si no existen. Completa `PROJECT.md`.
- Un `settings.json` existente no se modifica: muestra las diferencias para pasarlas a mano. Un hook nuevo necesita su entrada ahí.
- Si la configuración compartida está en `.claude/settings.local.json`, renómbralo a `settings.json` antes del `pull`.
- Si borras hooks antiguos, quita también sus entradas de `settings.json`.
- Solo recibe lo que está publicado (`push`) en `main`.

Actualizar la plantilla no cambia ningún proyecto hasta que ejecutes `pull` en él.

## Sincronizar con la plantilla

Se ejecuta desde el proyecto. `push` copia del proyecto a un clon local de la plantilla; `pull`, de GitHub al proyecto. Las rutas son archivos o carpetas relativos a `.claude/`; `pull` acepta además `.vscode/settings.json`, relativa a la raíz:

```bash
# Proyecto → clon de la plantilla
.claude/scripts/harness.sh push rules/mi-regla.md
.claude/scripts/harness.sh push rules/mi-regla.md agents/mi-agente.md skills/mi-skill

# GitHub → proyecto
.claude/scripts/harness.sh pull                  # todo
.claude/scripts/harness.sh pull skills/mi-skill  # solo esas rutas
.claude/scripts/harness.sh pull .vscode/settings.json
```

Después de un `push`, revisa y confirma en la plantilla:

```bash
cd ../claude-harness
git status
git diff
git add .claude
git commit -m "feat: agregar mi-regla"
git push
```

Ayuda: `.claude/scripts/harness.sh --help`

- Acepta `CLAUDE.md`, `rules/`, `skills/`, `agents/`, `hooks/` y `scripts/`. Rechaza `PROJECT.md`, `spec/` y `docs/`.
- De `.vscode/` solo acepta `settings.json`, y solo en `pull`.
- La copia sobrescribe el destino, aunque el origen sea más antiguo, y nunca borra archivos.
- Ante un archivo distinto en el destino, `pull` pide confirmación; `push` se detiene si git lo ignora.
- Se detiene si esas rutas tienen cambios sin commit en el destino.
- `settings.json` solo muestra las diferencias; `pull` lo crea si no existe.
- No hace commit ni push. La plantilla es pública: revisa que no haya contexto del proyecto antes de confirmar.

`push` busca la plantilla en `../claude-harness`. Si está en otro sitio:

```bash
HARNESS_DIR=/ruta/a/claude-harness .claude/scripts/harness.sh push rules/mi-regla.md
```

En `pull`, `HARNESS_DIR` sirve solo para probar cambios de la plantilla sin publicar.

## Configuración personal del editor

Hay dos configuraciones distintas:

| Archivos               | Qué es                                                  | Cómo se aplica                        |
| ---------------------- | ------------------------------------------------------- | ------------------------------------- |
| `.vscode/settings.json` | Ajustes del proyecto                                   | El editor, al abrir la carpeta; `harness.sh pull` la distribuye |
| `.vscode/user/`        | Tu configuración personal: ajustes, atajos y extensiones | Solo con `editor.sh`                  |

Sirve para RSCode y VS Code, solo en macOS. La orden `rscode` debe estar en el `PATH`; para VS Code basta `code` en el `PATH` o la aplicación en `/Applications`.

### En un equipo nuevo

```bash
git clone https://github.com/mizares/claude-harness.git
cd claude-harness
.vscode/user/editor.sh install rscode   # o vscode
```

En un clon que ya tienes, actualízalo antes para instalar la última versión:

```bash
git pull
.vscode/user/editor.sh install rscode
```

**Instalar deja el editor igual que el repositorio:**

- Sobrescribe `settings.json` y `keybindings.json` enteros. Lo que hayas cambiado en el editor y no hayas guardado con `save` deja de aplicarse.
- Instala las extensiones que faltan y **desinstala las que no están en `extensions.txt`**.
- Antes muestra lo que va a hacer y pide confirmación (`y/N`; `d` muestra las diferencias). Sin terminal para responder, no cambia nada.
- Cada archivo que reemplaza queda copiado al lado, como `<archivo>.bak-AAAAMMDD-HHMMSS`. Las copias no se borran solas. De las extensiones no hay copia: anota las que se desinstalan si quieres recuperarlas.

### Guardar cambios del editor

```bash
.vscode/user/editor.sh save rscode   # o vscode
git diff
```

- Trae `settings.json`, `keybindings.json` y la lista de extensiones instaladas. Siempre muestra las diferencias y pide confirmación (`y/N`); no hace commit.
- `extensions.txt` se reescribe ordenado; los comentarios que tenga se pierden.
- **El repositorio es público.** El script avisa de líneas sospechosas (claves con nombre de secreto, rutas personales, URLs con credenciales), pero no lo detecta todo: revisa las diferencias antes de confirmar y antes del commit.
- La configuración es una sola para los dos editores: guardar desde uno reemplaza lo guardado desde el otro.

## Versionado

La plantilla se versiona con tags de git, cuando haya un conjunto de cambios que marcar:

```bash
git tag -a v1.1.0 -m "Descripción de la versión"
git push origin v1.1.0
```

| Cambio                      | Ejemplo                      | Versión  |
| --------------------------- | ---------------------------- | -------- |
| Corrección                  | Arreglar un hook o un texto  | `v1.0.1` |
| Mejora compatible           | Nueva skill o regla          | `v1.1.0` |
| Obliga a adaptar proyectos  | Cambiar el formato de specs  | `v2.0.0` |

- Ver qué cambió entre versiones: `git log v1.0.0..v1.1.0 --oneline`
- Crear un proyecto local desde una versión concreta: usa `refs/tags/v1.0.0.tar.gz` en lugar de `refs/heads/main.tar.gz` en la URL. `gh repo create --template` usa siempre lo último de `main`.
- Los proyectos no guardan de qué versión vienen. Anótalo en su primer commit: `chore: iniciar desde claude-harness v1.0.0`

## Convenciones

- Hooks: extensión `.cjs` y `timeout` en segundos.
- Configuración compartida en `.claude/settings.json`; la personal, en `.claude/settings.local.json`.
