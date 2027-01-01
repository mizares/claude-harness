# Project Structure

> Organizational convention for the `.claude/` framework and its relationship with code.
> Concrete spec domains are defined in PROJECT.md.

## Base tree
```
./
├── .claude/
│   ├── CLAUDE.md                  ← Core operational model
│   ├── PROJECT.md                 ← Active project context
│   ├── settings.json              ← Shared configuration and hooks
│   ├── VERSION                    ← Framework version, one line (X.Y.Z)
│   ├── rules/                     ← Framework-agnostic rules
│   │   └── *.md
│   ├── skills/                    ← Framework-agnostic skills
│   │   └── <skill>/
│   │       └── SKILL.md
│   ├── agents/                    ← Framework-agnostic subagents
│   │   └── <agent>.md
│   ├── hooks/                     ← Model integration hooks
│   │   └── *.cjs
│   ├── scripts/                   ← Framework utilities (template sync)
│   │   └── *.sh
│   ├── docs/
│   │   ├── definitions/           ← Living documents. No date in filename.
│   │   │   ├── business/          ← Business model, user pain, MVP
│   │   │   │   └── *.md
│   │   │   ├── frontend/          ← Component architecture, UI patterns
│   │   │   │   └── *.md
│   │   │   ├── backend/           ← Service architecture, APIs, patterns
│   │   │   │   ├── backend.md     ← Technical stack definition
│   │   │   │   ├── strategies/    ← Development strategies
│   │   │   │   │   └── *.md
│   │   │   │   └── api/           ← Endpoint documentation
│   │   │   │       ├── index.md   ← General endpoint index
│   │   │   │       └── endpoints/
│   │   │   │           └── <domain>.md
│   │   │   ├── database/          ← Data model, schemas, conventions
│   │   │   │   └── *.md
│   │   │   └── integrations/      ← External services, third-party APIs
│   │   │       └── *.md
│   │   └── design/                ← Only in projects with UI
│   │       ├── design-system.md   ← Global visual source of truth
│   │       └── prototypes/
│   │           └── <component>/
│   │               ├── <component>-design.md
│   │               ├── artifact.html
│   │               └── *.png
│   └── spec/
│       └── <domain>/              ← Defined in PROJECT.md
│           ├── NN_name-YYYY-MM-DD.md
│           ├── NNa_name-component-YYYY-MM-DD.md
│           └── closed/
│               └── NN_name-YYYY-MM-DD.md
├── .github/
│   └── copilot-instructions.md    ← Delegates to CLAUDE.md as source of truth
├── <project-a>/                   ← Code folders according to stack
└── <project-b>/                   ← Multiple may exist (frontend, backend, etc.)
```

## Key conventions

- `.claude/` and `.github/` live at the same level as code folders.
- Code folders vary by project and can be multiple (`angular-app/`, `go-api/`, etc.). They are not predefined.
- `copilot-instructions.md` references `.claude/CLAUDE.md` as source of truth. Copilot has no logic of its own — it delegates to this file.
- `docs/definitions/` are living documents organized by category, with no date in filename. They are not modified without explicit approval.
- `docs/design/` exists only in projects with UI (fullstack or frontend).
- `design-system.md` lives at the root of `design/` — it is cross-cutting to all components.
- Each component has its folder in `prototypes/<component>/` with its design file that respects `design-system.md`.
- `spec/<domain>/` — domains are defined by each project in PROJECT.md.
- `spec/<domain>/closed/` — completed specs. Not active context.
- Files marked as `deprecated` — read-only. Never source of truth.

## Nomenclature

| Type        | Format                                |
| ----------- | ------------------------------------- |
| Definition  | `descriptive-name.md`                 |
| Simple spec | `NN_feature-name-YYYY-MM-DD.md`       |
| Parent spec | `NN_feature-name-YYYY-MM-DD.md`       |
| Child spec  | `NNa_component-name-YYYY-MM-DD.md`    |

Children inherit the parent's number with sequential letter: `NNa_`, `NNb_`, `NNc_`.