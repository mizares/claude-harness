# PROJECT.md

> [Project name — one-line description]
> This file is the operational index of the project. Claude reads it at the start of each session.

**Start**: DD-MM-YYYY
**Status**: [planning | in development | MVP | production]

---

<!-- ═══════════════════════════════════════════════════════════════════
     MAINTENANCE GUIDE
     
     This file is for MANUAL CONFIGURATION. Filled by the human
     when starting the project and maintained throughout the lifecycle.
     
     Sections are divided into two types:
     
     STATIC — You define them when creating the project. Rarely change.
     Claude should NOT propose modifications unless the human requests it.
       → Stack
       → Development environment
     
     DYNAMIC — Updated during development as specs are created,
     domains are closed, or integrations change. Claude CAN
     propose updates, always with explicit human approval.
       → Spec domains
       → Active documentation
       → Development strategies
       → Project conventions
       → External integrations
     
     HTML comments are instructions for the human, not prompts
     for the model. You can remove them once the file is filled.
     ═══════════════════════════════════════════════════════════════════ -->

---

## Stack · `static`

<!-- List only active technologies. Claude will use this to decide
     which docs to consult and which skills to activate. -->

| Layer      | Technology       | Version  | Notes                          |
| ---------- | ---------------- | -------- | ------------------------------ |
| Backend    |                  |          |                                |
| Frontend   |                  |          |                                |
| Database   |                  |          |                                |
| Infra      |                  |          |                                |

<!-- Remove rows that don't apply. Add rows if there are additional layers
     (mobile, CLI, workers, etc.) -->

## Spec domains · `dynamic`

<!-- Each domain corresponds to a folder in .claude/spec/<domain>/.
     List only active domains with open specs.
     Closed domains (everything in closed/) are omitted.
     Claude can propose updates when creating or closing specs. -->

| Domain     | Active spec                          | Status       |
| ---------- | ------------------------------------ | ------------ |
|            |                                      |              |

## Active documentation · `dynamic`

<!-- Pointers to key documents that Claude should consult before acting.
     Don't duplicate content here — only reference.
     Claude can propose adding references when new docs are created. -->

| Document                                       | Purpose                      |
| ---------------------------------------------- | ---------------------------- |
| `.claude/docs/definitions/business/*.md`       |                              |
| `.claude/docs/definitions/backend/backend.md`  |                              |
| `.claude/docs/definitions/database/*.md`       |                              |
| `.claude/docs/definitions/frontend/*.md`       |                              |
| `.claude/docs/definitions/integrations/*.md`   |                              |

<!-- Remove rows for categories that don't exist in the project.
     Add specific docs when they are few and critical. -->

## Development strategies · `dynamic`

<!-- Reference active strategies that affect how implementation is done.
     These live in docs/definitions/backend/strategies/ or equivalent.
     Claude can propose adding new strategies after approval. -->

| Strategy                                                | Applies to     |
| ------------------------------------------------------- | -------------- |
|                                                         |                |

## Project conventions · `dynamic`

<!-- Decisions specific to THIS project that are not in the base framework.
     Keep brief: maximum 10 lines. If it grows, move to a doc in definitions/.
     Claude can propose adding conventions discovered during work. -->


## External integrations · `dynamic`

<!-- Third-party services the project consumes. Claude needs to know
     what exists to avoid reinventing or proposing incompatible alternatives.
     Claude can propose updating this table when integrating new services. -->

| Service    | Purpose          | Reference doc                           |
| ---------- | ---------------- | --------------------------------------- |
|            |                  |                                         |

## Development environment · `static`

<!-- Essential commands Claude needs to operate.
     Defined by the human when configuring the project. -->

| Action             | Command                        |
| ------------------ | ------------------------------ |
| Install deps       |                                |
| Dev server         |                                |
| Tests              |                                |
| Build              |                                |
| DB migrations      |                                |

<!-- Remove rows that don't apply. -->