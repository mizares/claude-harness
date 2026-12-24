---
name: spec-closing
description: Spec closure and commit message generation. Always use when the user requests to close a spec, generate a commit, move a spec to closed, mark steps as completed, update post-implementation documentation, or manage bugs found after a commit. Also trigger when the user says "it's ready", "generate the commit", "close the spec", "I finished the feature", "there's a bug in what we closed", "reopen the spec", "open the PR" or "abre el PR".
---

# Spec Closure and Commits

## Closure flow

When the user requests the commit after validating and testing:

1. Mark all spec steps as completed.
2. Update documentation according to the implemented domain (consult PROJECT.md to identify which docs need updating). Without updated documentation, the spec is not closed.
3. **Update `## Code map` in `PROJECT.md`.** Add, remove, or annotate entries for every file created, deleted, or renamed by this spec. Keep annotations concise (≤ 60 chars). Do not touch entries unrelated to this spec.
4. Generate the commit message.
5. Move the spec to `.claude/spec/<domain>/closed/`.
6. **Pull request** (simple or parent spec only; never for a child spec): follow `## Pull request` below.

## Parent spec with children

When the user requests to close a **parent spec** (format `NN_name-YYYY-MM-DD.md`) that has associated child specs (format `NNa_`, `NNb_`, etc. sharing the same `NN` number):

1. **Detect children.** Before proceeding, scan `spec/<domain>/` for files matching `NNx_*` where `NN` is the parent's number.
2. **Ask the user.** If children exist, ask explicitly:
   > "The parent spec NN has the following child specs: [list]. Do you want to close them all together?"
3. **If the user says YES:**
   - Execute the full closure flow (steps 1–4) for **each child spec** first, then for the parent.
   - Generate **one commit message per spec** (child commits first, parent commit last), or a single grouped commit if the user prefers — ask which format they want.
   - Move all specs (children + parent) to `closed/`.
4. **If the user says NO:**
   - **Do not close the parent spec.** A parent cannot be closed while its children remain open.
   - Inform the user:
     > "The parent spec cannot be closed while there are open child specs. Close the children first or close them all together."

## Pull request

A PR delivers one complete feature from `dev` to `main`: a simple spec, or a parent spec with all its children. A child spec only commits locally; it never pushes or opens a PR on its own, so `main` never receives half a feature.

1. Check state (read-only): current branch is `dev`, working tree clean, `gh pr list --head dev --base main --state open`.
2. Propose the PR title and body to the user:
   - Title: Conventional Commits format, Spanish, describing the whole feature.
   - Body (Spanish, Markdown): `## Resumen`, `## Cambios` (for a parent, one subsection per child spec), `## Seguridad` (if the change has security implications), `## Pruebas` (test command and result counts), then one line per spec: `spec: NN_feature-name-YYYY-MM-DD`.
3. Wait for explicit confirmation. Then `git push origin dev`.
4. No open PR from `dev` → `gh pr create --base main --head dev --title ... --body ...`. Open PR already exists → push only, and propose updating its body with `gh pr edit` (again on confirmation).
5. Report the PR URL. Never merge: merging is the user's decision on GitHub.

Requires the GitHub CLI (`gh`) authenticated for the repo; if missing, deliver title and body as text instead. Each push and PR needs its own confirmation (CLAUDE.md rule 7). Never `--force`.

## Commit format

`<type>(<scope>): <short description in imperative>`

Allowed types: `feat` (new functionality), `fix` (correction), `docs` (documentation only), `style` (formatting without affecting code), `refactor` (without fixing error or adding functionality), `perf` (performance), `test` (tests), `chore` (build, packages, configuration).

Writing rules: Spanish language, verb in infinitive/imperative ("Añadir", not "Añadido"), body separated from title with blank line if the change is complex (explain WHY and WHAT FOR), spec reference always at the end.

## Delivery format

Deliver exclusively within a code block:
```
feat(scope): short description

Explanatory body if applicable.

spec: NN_feature-name-YYYY-MM-DD
```

For child specs, reference the child: `spec: NNa_component-name-YYYY-MM-DD`.

## Post-commit bugs

Bug related to closed spec: reopen the spec (move from `closed/` to active domain), document bug in Status section, resolve within the same spec, generate new commit when closing.

Unrelated bug: create new spec following standard flow.