# claude-harness

Plantilla base para iniciar proyectos con Claude Code: reglas, skills, agents, hooks y configuración de VS Code. También guarda la [configuración personal del editor](#configuración-personal-del-editor).

## Crear un proyecto

Hay una sola forma, con o sin repo en GitHub.

1. Desde cualquier carpeta, crea la del proyecto e instala la última versión publicada:

   ```bash
   mkdir mi-proyecto && cd mi-proyecto && git init &&
   curl -fsSL https://raw.githubusercontent.com/mizares/claude-harness/main/.claude/scripts/harness.sh | bash -s pull
   ```

   No trae el `README.md`, el `CHANGELOG.md`, el `.gitignore` ni el `.vscode/user/` de la plantilla.

2. Antes del primer commit:
   - Crea el `README.md` del proyecto.
   - Crea un `.gitignore` según el stack (como mínimo, `.DS_Store`).
   - Completa `.claude/PROJECT.md`.
   - Si el repo será público, configura el email:
     `git config user.email "61763448+mizares@users.noreply.github.com"`

3. Haz el primer commit:

   ```bash
   git add . && git commit -m "chore: iniciar desde claude-harness"
   ```

4. Solo si quieres un repo en GitHub, créalo y súbelo:

   ```bash
   gh repo create mi-proyecto --private --source=. --push
   ```

No uses `gh repo create --template` ni el botón «Use this template» de GitHub: copian todo `main`, incluidos los archivos propios de la plantilla y los cambios sin publicar.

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

- Instala la última versión publicada de la plantilla (el tag `vX.Y.Z` más alto), no lo que haya en `main`. Si no puede consultarla o descargarla, no cambia nada.
- Antes de preguntar, muestra la versión instalada y la que se va a instalar, con las entradas del [changelog](CHANGELOG.md) que hay entre ambas. `CHANGELOG.md` no se copia al proyecto.
- Anota la versión en `.claude/VERSION`, que va en el commit del proyecto. Con rutas (`pull skills/mi-skill`) no la anota.
- Si tu `.claude/scripts/harness.sh` no muestra la versión al hacer `pull`, no instala la publicada: ejecuta una vez la línea `curl` de arriba.
- El proyecto debe ser un repo git sin cambios sin commit en lo que se actualiza.
- Sobrescribe los archivos con el mismo nombre, incluido `CLAUDE.md`: lo propio del proyecto va en `PROJECT.md`. Antes de sobrescribir archivos distintos, los lista y pide confirmación (`y/N`; `d` muestra las diferencias); señala los que git no puede recuperar, como los ignorados, para que los respaldes antes. Sin terminal para responder, no cambia nada.
- Actualiza `.vscode/settings.json` reemplazando el archivo entero: los valores propios del proyecto que tenga (p. ej. el puerto de Live Server o los colores de Peacock) se pierden. Los ajustes personales van en los ajustes de usuario del editor (ver [Configuración personal del editor](#configuración-personal-del-editor)).
- No borra archivos ni toca `spec/`, `docs/`, `README.md`, `.gitignore` ni el resto de `.vscode/`.
- Crea `PROJECT.md` y `settings.json` si no existen. Completa `PROJECT.md`.
- Un `settings.json` existente no se modifica: muestra las diferencias para pasarlas a mano. Un hook nuevo necesita su entrada ahí.
- Si la configuración compartida está en `.claude/settings.local.json`, renómbralo a `settings.json` antes del `pull`.
- Si borras hooks antiguos, quita también sus entradas de `settings.json`.

Para instalar una versión concreta, incluso anterior (desde `v1.1.0`), usa `HARNESS_VERSION`:

```bash
HARNESS_VERSION=v1.1.0 .claude/scripts/harness.sh pull
curl -fsSL https://raw.githubusercontent.com/mizares/claude-harness/main/.claude/scripts/harness.sh | HARNESS_VERSION=v1.1.0 bash -s pull
```

Volver a una versión anterior no elimina los archivos que añadieron las posteriores.

Actualizar la plantilla no cambia ningún proyecto hasta que ejecutes `pull` en él.

## Sincronizar con la plantilla

Se ejecuta desde el proyecto. `push` publica archivos del proyecto en una rama nueva de la plantilla, para abrir un PR; `pull` trae de GitHub al proyecto. Las rutas son archivos o carpetas relativos a `.claude/`; `pull` acepta además `.vscode/settings.json`, relativa a la raíz:

```bash
# Proyecto → rama nueva en la plantilla
.claude/scripts/harness.sh push rules/mi-regla.md
.claude/scripts/harness.sh push rules/mi-regla.md agents/mi-agente.md skills/mi-skill
.claude/scripts/harness.sh push -m "feat: agregar mi-regla" rules/mi-regla.md

# GitHub → proyecto
.claude/scripts/harness.sh pull                  # todo
.claude/scripts/harness.sh pull skills/mi-skill  # solo esas rutas
.claude/scripts/harness.sh pull .vscode/settings.json
```

Ayuda: `.claude/scripts/harness.sh --help`

- Acepta `CLAUDE.md`, `rules/`, `skills/`, `agents/`, `hooks/` y `scripts/`. Rechaza `PROJECT.md`, `spec/` y `docs/`.
- De `.vscode/` solo acepta `settings.json`, y solo en `pull`.
- La copia sobrescribe el destino, aunque el origen sea más antiguo, y nunca borra archivos.
- `settings.json` solo muestra las diferencias; `pull` lo crea si no existe.
- `pull` no hace commit ni push. Ante un archivo distinto pide confirmación, y se detiene si esas rutas tienen cambios sin commit.

### Proponer cambios con `push`

Necesita un clon de la plantilla con remoto `origin` y `user.name` y `user.email` configurados. `push` lo busca en `../claude-harness`; si está en otro sitio:

```bash
HARNESS_DIR=/ruta/a/claude-harness .claude/scripts/harness.sh push rules/mi-regla.md
```

1. Parte del `main` más reciente de `origin`, en una copia temporal: no toca la rama, el índice ni los archivos del clon.
2. Muestra el remoto, la rama (`sync/…`), el autor con su email, el mensaje del commit y los archivos afectados.
3. Pregunta `y/N/d`; `d` muestra las diferencias completas, con el contenido de los archivos nuevos. Solo con `y` crea el commit y publica la rama. Nunca publica en `main` ni fuerza. Sin terminal para responder, no publica nada.
4. Muestra el enlace para abrir el PR. El PR lo creas tú; añade en él el cambio a "Sin publicar" de [CHANGELOG.md](CHANGELOG.md).

- **La plantilla es pública y la rama es visible aunque no abras el PR.** El script no detecta secretos ni contexto del proyecto: revisa con `d` antes de confirmar.
- El mensaje por defecto es `chore(sync): actualizar <rutas>`; cámbialo con `-m "<mensaje>"`.
- Si el proyecto tiene una versión anterior a la publicada, avisa y marca con `!` los archivos que la plantilla también cambió desde entonces: publicarlos puede revertir mejoras. Sin una versión conocida en `.claude/VERSION`, avisa de que no puede detectarlo.
- Si la plantilla ya coincide con lo pedido, no crea ninguna rama. Si ignora alguno de los archivos en su `.gitignore`, se detiene.
- Si la publicación falla (p. ej. un 403), la rama y su commit quedan en el clon y muestra la orden para reintentar.

En `pull`, `HARNESS_DIR` sirve solo para probar cambios de la plantilla sin publicar: la versión se anota como `X.Y.Z+local`. No se combina con `HARNESS_VERSION`.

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

La plantilla se versiona con tags `vX.Y.Z`. Los proyectos solo reciben versiones publicadas, así que un cambio en `main` no les llega hasta publicar la siguiente.

Todo cambio a la plantilla pasa por una rama corta y un PR:

1. Una rama por cambio, creada desde `main` actualizado (`feat/…`, `fix/…`, `docs/…`; `harness.sh push` crea las `sync/…`).
2. PR a `main`, que se revisa y fusiona en GitHub. No hay rama `dev`.

Los cambios que nota quien usa la plantilla se anotan en `## [Sin publicar]` de [CHANGELOG.md](CHANGELOG.md), en el mismo PR.

Para publicar una versión:

1. En una rama, mueve lo de "Sin publicar" a `## [X.Y.Z] - AAAA-MM-DD` y pon `X.Y.Z` en `.claude/VERSION`. Puede ir en el mismo PR que el cambio.
2. Fusiona el PR.
3. Actualiza el `main` local y crea el tag en ese commit:

   ```bash
   git switch main && git pull
   git tag -a vX.Y.Z -m "Descripción de la versión"
   ```

4. Sube solo el tag: `git push origin vX.Y.Z`.

Un tag publicado no se mueve: una versión con errores se corrige con otra. `pull` rechaza un tag cuyo `.claude/VERSION` no coincida.

| Cambio                      | Ejemplo                      | Versión  |
| --------------------------- | ---------------------------- | -------- |
| Corrección                  | Arreglar un hook o un texto  | `v1.0.1` |
| Mejora compatible           | Nueva skill o regla          | `v1.1.0` |
| Obliga a adaptar proyectos  | Cambiar el formato de specs  | `v2.0.0` |

- Ver qué cambió entre versiones: [CHANGELOG.md](CHANGELOG.md).
- La versión de un proyecto está en su `.claude/VERSION`.

## Convenciones

- Hooks: extensión `.cjs` y `timeout` en segundos.
- Configuración compartida en `.claude/settings.json`; la personal, en `.claude/settings.local.json`.
