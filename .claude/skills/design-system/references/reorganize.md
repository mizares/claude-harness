# Reorganizing an existing design system

## Where it works

- The repository is the design system: in place, on a clean git tree. If it is not clean, say so and stop.
- The design system is part of a larger repository, or loose files: a new folder `<app>-design-system/`; the originals are not touched.

## Flow

1. **Inventory**: tokens, stylesheets, components, guides, rules, scripts, references and generated files. Every file appears.
2. **Report**: what there is, what is missing, contradictions between documents and values (put the differing values side by side) and contrast failures, separating the ones the sources already record.
3. **Decisions**: a questionnaire only about what the sources do not settle.
4. **Spec** in the target project: destination of each file, configuration values, CSS order and the expected differences. If a reorganization spec already exists, compare and put the differences to the user before replacing it. Moves and removals under git need the user's authorization; ask for it with the spec.
5. **Implementation**, after approval.
6. **Verification**: build, tests and equivalence. Do not go on while one fails.
7. **Approval**: the user reviews `demo/index.html` in every theme, on a wide screen and at 375px. The skill ends.

## Converting

- Keep a copy of the original before touching it: equivalence compares against it.
- Copy `templates/scripts/` and `templates/package.json`, and write `design-system.config.json` from the template.
- Demo page: add the [`demo` roles](structure.md#demo-page), taking each color, font, radius and shadow from the tokens the system already uses for that purpose. Check that text reads on its background in every theme. If the colors do not cover every role, leave the key out.
- Logos and favicon: when the sources include official logo files, declare them in [`demo.logos` and `demo.favicon`](structure.md#demo-page), first the one that fits the top bar, and give each theme the file made for its background. Use the files as they are: do not draw, recolor or convert one, and leave out the ones the sources mark as old. If a theme has no suitable file, ask.
- Tokens: convert to [the token format](structure.md), with the same names and values.
- CSS: when splitting one stylesheet, keep its order in `componentOrder`. Keep a rule about two components where it keeps that order. Move theme adjustments and the parts of a shared `@media` block to the end of each component's file, and run equivalence to see what changes order.
- Shared rules go to `components/base.css`; font loading to `components/fonts.css`.
- Guides: split the documents into token rules, component guides, brand and governance. Do not rewrite what they say. List the facts repeated or contradictory across documents and propose the owner of each, following [document ownership](structure.md#document-ownership); remove none until the user approves.
- Previews: keep them. A component without guide or preview is reported; write one only if the user agrees.
- Changelog: keep past entries and add one for the new version, under a `## ` heading with its number and ISO date. The demo shows it.
- Record the known contrast failures in `contrast.known` with their current ratio. Report the new ones to the user before listing them.

## Equivalence

```
node <skill>/scripts/check-equivalence.js <original> <result> [--css-before a.css,b.css] [--css-after …] [--accept accepted.json]
```

It compares the variables of every theme, the set of CSS declarations once selector lists and at-rules are split, and the order of the declarations that compete with equal specificity. The stylesheet of a side is `dist/<slug>.css` when it has a configuration, its only `.css` file, or the ones given, in order. When the original uses another token format, pass a stylesheet that declares its variables.

Each difference is one line. `accepted.json` is `[{ "difference": "<that line>", "reason": "…" }]` and holds only differences approved in the spec; the result lists them. The exit code is 1 for any other difference.
