---
name: i18n-config-reference
description: Framework-agnostic procedure for understanding and documenting a project's translation/i18n setup once, so future translation work doesn't re-analyze the codebase. Use when the user requests adding, editing, auditing or removing translations, asks how the translation system works, or mentions any i18n library (ngx-translate, transloco, react-i18next, vue-i18n, i18next, Angular native i18n, gettext).
---

# i18n Config Reference

This skill is a reusable procedure for any project derived from this framework. The goal: capture how translations are wired **once** into a project-local note, then trust that note instead of re-discovering the setup every time.

If the host project already has a concrete i18n skill (e.g. `angular-i18n`, `react-i18n`), prefer it — this is the agnostic fallback and the template for creating one.

## What to capture (the i18n contract)

When first analyzing a project's i18n, document these eight points. They are framework-independent:

1. **Library & version** — Which i18n solution and its version (from the dependency manifest). Confirm it is the only one in use.
2. **Translation files** — Exact path, format (JSON / XLIFF / PO / YAML), which locales exist, and the file-naming convention.
3. **Key structure** — Flat vs nested, separator, casing convention. Capture 3–4 real example keys.
4. **Configuration / bootstrap** — Where the i18n module/provider is initialized, which loader is used, the default locale, and how locale files are loaded.
5. **Template usage** — The idiomatic way to translate in views (pipe, directive, hook, component, function) with a real example.
6. **Programmatic usage** — How the translation service/function is injected and called in code (sync vs async), with a real example.
7. **Interpolation** — The placeholder syntax for dynamic values and how params are passed.
8. **Locale switching & persistence** — How the active locale is changed and where the choice is persisted (storage, cookie, URL).

## Standard procedure: add a translation

Independent of library:

1. Pick the key path following the project's observed naming convention and domain grouping.
2. Add the key with its value to **every** locale file — they must stay structurally in sync. A key missing in one locale is a defect.
3. Reference it via the project's idiomatic template mechanism.
4. Reference it programmatically where needed (prefer the synchronous accessor for one-shot strings; async for streams/observables).
5. For dynamic strings, use the project's interpolation syntax instead of string concatenation.

Never hardcode user-facing strings. Never add a key to one locale only.

## Standard procedure: audit translations

1. **Forward scan** — find every key referenced in code (template mechanism + programmatic accessor).
2. **Backward scan** — list every key defined per locale file.
3. **Reconcile** — every referenced key must exist in all locales; flag orphan keys (defined, never used) and missing keys (used, never defined).
4. **Hardcoding check** — look for user-facing literals not going through the i18n layer.
5. **Verify** — switch locales in the running app and confirm no missing-key fallbacks appear.

## Creating a project-specific i18n skill from this

When a project's i18n is non-trivial and used often, promote a concrete skill (e.g. `<framework>-i18n`) in that project's `.claude/skills/`. Fill the eight contract points above with the project's real paths, keys and examples, and keep the two standard procedures. That concrete skill — not this one — becomes the day-to-day reference.
