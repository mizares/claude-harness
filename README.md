# claude-harness

Plantilla base para iniciar proyectos con Claude Code: reglas, skills, agents, hooks y configuración de VS Code.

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
4. Si el repo será público, configura el email antes del primer commit:
   `git config user.email "61763448+mizares@users.noreply.github.com"`

## Usar en un proyecto existente

Desde la raíz del proyecto y sin cambios pendientes de commit. No toca su `README.md`, `.gitignore` ni `.vscode/`.

### Sin `.claude/`

```bash
git -C ../claude-harness archive HEAD .claude | tar -x
```

Después, completa `.claude/PROJECT.md`.

### Con un `.claude/` anterior

Es opcional: actualizar la plantilla no cambia ningún proyecto hasta que ejecutes `pull` en él.

```bash
# Solo la primera vez, si el proyecto no tiene el script
mkdir -p .claude/scripts
cp ../claude-harness/.claude/scripts/harness.sh .claude/scripts/

# Solo si la configuración está en settings.local.json
mv .claude/settings.local.json .claude/settings.json

# Todo o solo las rutas que quieras actualizar
.claude/scripts/harness.sh pull rules skills agents hooks CLAUDE.md
.claude/scripts/harness.sh pull settings.json   # solo muestra diferencias
git diff
```

- Sobrescribe los archivos con el mismo nombre; los que solo existen en el proyecto se conservan.
- No toca `PROJECT.md`, `spec/` ni `docs/`.
- Si borras hooks antiguos, quita también sus entradas de `settings.json`.

## Sincronizar con la plantilla

Se ejecuta desde el proyecto. Copia archivos o carpetas, con rutas relativas a `.claude/`:

```bash
# Proyecto → plantilla
.claude/scripts/harness.sh push rules/mi-regla.md
.claude/scripts/harness.sh push rules/mi-regla.md agents/mi-agente.md skills/mi-skill

# Plantilla → proyecto
.claude/scripts/harness.sh pull skills/mi-skill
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
- La copia sobrescribe el destino, aunque el origen sea más antiguo, y nunca borra archivos.
- Se detiene si esas rutas tienen cambios sin commit en el destino.
- `settings.json` no se copia: muestra las diferencias para pasarlas a mano. Un hook nuevo necesita también su entrada ahí.
- No hace commit ni push. La plantilla es pública: revisa que no haya contexto del proyecto antes de confirmar.

Busca la plantilla en `../claude-harness`. Si está en otro sitio:

```bash
HARNESS_DIR=/ruta/a/claude-harness .claude/scripts/harness.sh push rules/mi-regla.md
```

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
