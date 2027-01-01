# Changelog

Cambios que nota quien usa la plantilla. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y las versiones, la tabla de [Versionado](README.md#versionado).

## [Sin publicar]

## [1.2.0] - 2027-01-01

### Añadido

- `push -m "<mensaje>"` define el mensaje del commit. Por defecto, `chore(sync): actualizar <rutas>`.
- `push` avisa si el proyecto tiene una versión anterior a la publicada y marca los archivos que la plantilla también cambió desde entonces.

### Cambiado

- `push` ya no copia los archivos al clon local: publica una rama `sync/…` creada desde el `main` del remoto, después de mostrar lo que será público y pedir confirmación (`y/N/d`). Para integrar el cambio, abre el PR con el enlace que muestra; ya no hagas el commit ni el push a mano en el clon. Necesita terminal, y en el clon un remoto `origin` con permiso de escritura y `user.name` y `user.email` (ver [Proponer cambios con `push`](README.md#proponer-cambios-con-push)).

## [1.1.0] - 2027-01-01

### Añadido

- Skill `design-system`: reorganiza un sistema de diseño existente en una estructura con tokens, componentes, build, demo y tests.
- Regla `rules/changelog.md`, para los proyectos cuyo resultado usan otros.
- `pull` muestra la versión instalada, la nueva y sus cambios antes de confirmar, y la anota en `.claude/VERSION` (solo sin rutas).
- `HARNESS_VERSION=vX.Y.Z` instala una versión concreta.
- `pull` sin rutas actualiza todo y crea `PROJECT.md` y `settings.json` si faltan.
- Se puede instalar o actualizar la plantilla con una línea `curl`, sin tener el script ni un clon.
- `.claude/settings.json` bloquea la lectura de `.env`, `.pem` y `.key` (salvo `.env.example`, `.env.sample` y `.env.template`) y desactiva la telemetría, los informes de errores y las encuestas. `DISABLE_TELEMETRY` desactiva también los feature flags. Si el proyecto ya tiene `settings.json`, `pull` no lo modifica: copia a mano las diferencias que muestra.
- `.vscode/user/`: configuración personal del editor del autor, con `editor.sh`. `pull` no la copia al proyecto.

### Cambiado

- Los proyectos nuevos se crean con `git init` y la línea `curl`, no con `gh repo create --template` (ver [Crear un proyecto](README.md#crear-un-proyecto)).
- `pull` descarga de GitHub la última versión publicada en lugar de leer el clon local `../claude-harness`. Si tu `harness.sh` es anterior, ejecuta una vez la línea `curl` del README.
- `push` se detiene si sobrescribiría en la plantilla archivos que git ignora.
- `pull` pide confirmación antes de sobrescribir archivos distintos; sin terminal para responder, no cambia nada.
- `pull` incluye `.vscode/settings.json` y reemplaza el archivo entero: guarda antes los valores propios del proyecto.
- `.vscode/settings.json`: otra paleta de colores, terminal en el área del editor, sin editor de inicio y con decoraciones de git en el explorador.

## [1.0.0] - 2026-12-24

### Añadido

- Primera versión de la plantilla: `CLAUDE.md`, `PROJECT.md`, reglas, skills (`spec-management`, `spec-closing`, `design-prototype`, `i18n-config-reference`), el agente `implementer`, hooks, `settings.json` y la configuración de VS Code.
- `harness.sh`, con `push` y `pull` entre un proyecto y un clon local de la plantilla.
