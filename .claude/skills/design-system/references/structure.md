# Target structure

```
<design-system>/
  README.md                   what it is and how to use it
  CHANGELOG.md                "## " heading per release with version and ISO date, newest first
  package.json                from templates/
  design-system.config.json
  tokens/tokens.json          source of values and of the version
  tokens/README.md            rules of color, type, spacing and shapes
  components/README.md        common rules and index
  components/fonts.css        optional: @font-face and font @import
  components/base.css         optional: rules shared by several components
  components/<name>/<name>.css, README.md, preview.html
  docs/brand.md               only if there is brand content
  docs/governance.md          only if there is governance content
  docs/archive/               replaced documents; their links are not checked
  assets/                     logos and references
  scripts/                    from templates/, never edited
  dist/                       tokens.css and <slug>.css, generated, committed
  demo/index.html             generated, committed
```

Component folders: kebab-case in new systems; existing names are accepted. The stylesheet is named as its folder.

## Document ownership

| Document | Owns |
| --- | --- |
| `README.md` | How to install and use the system |
| `tokens/README.md` | When to use each token, type scale, spacing, shape rules across components |
| `components/README.md` | Component index and the rules that cross several components |
| `components/<name>/README.md` | Everything about that component |
| `docs/brand.md` | Brand, voice and logo |
| `docs/governance.md` | Source of truth, versioning, change process, contrast failures and pending decisions |

Each fact is written in one place; the others link to it. Values are only in `tokens.json`, contrast failures only in governance.

## Commands

`npm run build` writes `dist/` and `demo/`. `npm test` runs the checks.

## Configuration

Every key is required except `demo`; an unknown key fails the build.

| Key | Value |
| --- | --- |
| `name` | Visible name |
| `slug` | kebab-case; the stylesheet is `dist/<slug>.css` |
| `language` | `es` or `en`, for the generated text |
| `defaultTheme` | Theme id applied to `:root` |
| `prefix` | Class prefix or `""`. With a prefix, classes without it in a preview are taken as the preview's own |
| `componentOrder` | Component folders in CSS order, or `"alphabetical"` (new systems only) |
| `allowedLiterals` | `{ "components/x/x.css": ["#fff"] }` |
| `contrast.pairs` | `[{ "fg": "<token or color>", "bg": "<token or color>", "min": 4.5 }]`, checked in every theme, or only in the ones of an optional `themes` list |
| `contrast.known` | `[{ "fg", "bg", "theme", "ratio": 2.14 }]`: accepted failures. They must not get worse, and leave the list once they pass |
| `classExceptions` | `{ "<class>": "<reason>" }`: classes that lack an example, or appear in an example without a rule |
| `demo` | Optional. Tokens that give the demo page its look, and its logos and favicon (see [Demo page](#demo-page)) |

Contrast reads hex, `rgb()`, `hsl()`, `white`, `black` and gradients of them (worst stop). A translucent background cannot be computed.

## tokens.json

```json
{
  "name": "Acme",
  "version": "1.0.0",
  "color": {
    "themes": [{ "id": "light", "name": "Light" }, { "id": "dark", "name": "Dark" }],
    "tokens": [{ "name": "color-text", "value": { "light": "#111111", "dark": "#eeeeee" }, "usage": "Body text" }]
  },
  "type": {
    "families": { "sans": "system-ui, sans-serif" },
    "groups": [{ "name": "UI", "family": "sans", "styles": [{ "name": "Body", "fontSize": "16px", "lineHeight": 1.5, "fontWeight": 400 }] }]
  },
  "spacing": { "tokens": [{ "name": "space-1", "value": "4px", "usage": "" }] }
}
```

- Theme ids are free. Every color has a value in every theme.
- Each token becomes `--<name>`; each family `--font-<key>`. Type styles are documentation and appear in the demo.
- `type` and its families are optional. Any other section (`spacing`, `radius`, `shadow`, `gradient`, `motion`, …) is an object with a `tokens` list.
- Values cannot contain `{ } < > \`, comments or a `;` outside quotes and parentheses.

## Previews

A whole document or a fragment. The demo adds the generated stylesheet and the theme to each one; the preview sets its own background. Relative paths resolve from the component folder.

The first line may be a comment with the height of its frame and the group of the component, both optional: `<!-- group="Forms" height=300 -->`.

## Demo page

`demo/index.html` has a top bar (name, version, links and the theme control), an index of the whole page and the content: latest changes, tokens (color, typography, one section per family) and components. From 1024px the index stays on the left; below, a button opens it. It marks the current section and filters by name.

- Theme control: with two themes of which exactly one is dark (see [Version and latest changes](#version-and-latest-changes)), one icon button, a moon on the light theme and a sun on the dark one. With other sets, one button per theme. With one theme, none.
- Components are listed by the group of their preview, groups in order of first appearance in `componentOrder`; those without a group go last. Without any group the list is flat.
- Colors are grouped by name: the segment every name shares is dropped and the next one gives the group. Groups of one color are joined.
- The content of `components/fonts.css` goes first in the page styles.

The `demo` key maps roles to existing tokens, and names the logo files. Without it the page uses system colors and fonts.

| Role | Value |
| --- | --- |
| `background`, `surface` | Color token: page and card backgrounds |
| `text`, `muted` | Color token: main and secondary text, both readable on `surface` |
| `accent`, `accentSoft` | Color token: `accent` for links and focus ring, `accentSoft` for the current section and the chosen theme; `text` is placed on `accentSoft` |
| `border` | Color token: separators and control outlines |
| `font` | Optional. A key of `type.families` |
| `radius`, `shadow` | Optional. A token of that family. With `shadow`, cards drop their border |

| `logos` | Optional. `[{ "name": "Wordmark", "files": { "<theme id>": "assets/…" } }]`, one file per theme, no more and no less |
| `favicon` | Optional. A file |

The seven colors go together, also when only logos or a favicon are wanted. An unknown role or a value that names nothing fails the build.

File paths are relative to the root of the system, use `/`, have no `.` or `..` and name an existing file with its exact case.

- With `logos`, the first one takes the place of the name in the top bar, 36px high, with the name as its alternative text. A "Logos" section, before the tokens and listed in the index, shows every logo in every theme on the `surface` color of that theme, with its file name and a download link.
- With `favicon`, the page declares it.
- The page references the files where they are; it does not copy or change them.

## Version and latest changes

The demo opens with the version of `tokens.json`, the date in the changelog heading of that version, and the first `## ` section that has content. A heading without a version number (such as "Sin publicar" or "Unreleased") is shown as unreleased. Subheadings, paragraphs, nested lists, fenced and inline code, bold and `http(s)` links are rendered; anything else appears as text. A changelog without content fails the build. Rebuild after editing it.

The demo page turns dark in the themes where, on the background that `contrast.pairs` repeat most (the page surface), the foregrounds are lighter. Without pairs it stays light.

## Checks

Valid sources and complete components; contrast; every `var()` without fallback is defined; no literal colors outside the allowed ones; every class has an example and every class in an example has a rule; relative links; committed output equals a fresh build; the version matches the first changelog heading that has one.
