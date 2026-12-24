# Documentation Standard

> Applies to all documents in `.claude/docs/` (definitions and design).

## Update rule

Documents in `docs/` are source of truth in present tense. When updating:

- Rewrite the affected section directly — do not add change notes.
- Do not use phrases like "previously", "was modified", "now uses".
- The document must read as if it had always been this way.
- History is managed by git — not the document.

## Mandatory header

Every document in `docs/` must include:
```markdown
> [One-line description]
> [Purpose and scope]

**Version**: X.Y
**Date**: DD-MM-YYYY
```

Mandatory fields: Description (blockquote 1-2 lines), Version (major.minor), Date (last significant update).

Optional fields by type: Language / Database / Framework (technical docs), Audience / Context (strategic docs), Base URL / Format / Authentication (APIs), Depends on / Related to (docs with dependencies).

## Versioning

- Minor (+0.1): additions or improvements without breaking compatibility.
- Major (+1.0): changes that invalidate previous implementations.
- Date: only updated when version changes.