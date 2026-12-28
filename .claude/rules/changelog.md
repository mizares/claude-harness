# Changelog

> Applies only to projects whose output is used by other projects (design systems, libraries, templates). Others ignore it.

## File

- `CHANGELOG.md` at the repo root. Human-facing, written in Spanish.
- `## [Sin publicar]` on top, then one `## [X.Y.Z] - YYYY-MM-DD` section per version, newest first.
- Keep a Changelog subsections: Añadido, Cambiado, Obsoleto, Eliminado, Corregido.

## Entries

- Written for the consumer: what changed and what they must do. Not a list of commits.
- Internal changes (docs, tooling, tests) stay out.
- A breaking entry says how to migrate.
- Update the changelog in the same commit as any change a consumer would notice.

## Versioning (SemVer for design systems)

| Level | When                                                             |
| ----- | ---------------------------------------------------------------- |
| Major | A token, class or required markup is removed or renamed          |
| Minor | New token, component or variant, or a visible change of value    |
| Patch | A fix with no change to names or markup                          |

In `0.x`, breaking changes raise the minor.

## Releasing

1. Move the "Sin publicar" entries to the new version, with its date.
2. Raise the version in the manifest.
3. Rebuild the generated files so they carry it.
4. Commit, and create the git tag `vX.Y.Z` with the user's authorization.

## Relation to the documentation rule

Documents in `.claude/docs/` still carry no change history: besides git, the changelog is the only place for it.
