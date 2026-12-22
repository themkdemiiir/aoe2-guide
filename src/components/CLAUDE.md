# Components

## Folders

- `layout/` — page chrome (BaseLayout, Header, Footer, LanguageSwitcher, ThemeToggle), PageHead (the dark title band of every page), ReadingLayout (text column with a table of contents)
- `content/` — domain-specific content rendering (CivStats, BuildOrderSteps, MapCivRankings, …)
- `ui/` — generic primitives (Cost, FilterBar, JsonLd)
- `islands/` — interactive React/Svelte/Vue widgets that hydrate client-side (e.g. future CivComparator)

## Astro component vs island — decision tree

- Static rendering, no JS needed → `.astro` component, no `client:*` directive. Default.
- Needs JS interactivity (state, event handlers, browser APIs) → framework component with `client:visible` (lazy) or `client:idle`.

Don't reach for islands unless interactivity actually requires JS. Most of this site stays static.

## Theme tokens — use Tailwind classes, not raw values

Use the Tailwind utility classes that map to our `@theme {}` tokens:

| Token | Class | Use case |
|---|---|---|
| `--color-ground`, `--color-surface`, `--color-sunken` | `bg-ground` etc. | Page, panel, inset |
| `--color-ink`, `--color-quiet` | `text-ink`, `text-quiet` | Main text, secondary text |
| `--color-line` | `border-line` | Borders |
| `--color-lapis` | `text-lapis` | The subject of the page, links, actions, above 50% |
| `--color-gules` | `text-gules` | The opponent, below 50% |
| `--color-gold`, `--color-gold-ink` | `bg-gold`, `text-gold-ink` | First place, focus on dark ground. `gold-ink` for text |
| `--color-keep`, `--color-on-side` | `bg-keep`, `text-on-side` | Dark bands and the text on them |
| `--color-res-{food,wood,gold,stone}` | `text-res-food` etc. | Resource indicators |
| `--font-display` | `font-display` | Cinzel, only for the `h1` and the site name |
| `--font-body` | `font-body` | Inter, everything else. Numbers in columns use `tabular-nums` |

Dark mode swaps the same tokens via `[data-theme="dark"]` — never write `dark:bg-foo` overrides; let the tokens do the work.

## Icons

- Domain icons (units, civs, techs): `unitIcon(slug)` and `crest(slug, size)` from `src/lib/icons.ts`. Both throw on an unknown slug.
- UI icons (search, menu, theme toggle): inline SVG or `lucide` (when needed).

## Naming

- PascalCase filenames matching the component name (`PageHead.astro`).
- One component per file.
- Props typed inline via `interface Props { … }` at the top of frontmatter.

## When to create a new component vs reuse

Create a new component when:
- Two or more pages need the same visual unit.
- The page frontmatter has grown beyond ~40 lines of layout glue.
- A piece of UI needs its own state or lifecycle (island).

Don't create a component for one-off rendering that only one page uses — inline it.
