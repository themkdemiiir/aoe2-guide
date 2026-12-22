# UI Primitives

Astro-native UI components with zero JS hydration unless explicitly noted.
Inspired by shadcn/ui aesthetic; built from this project's design tokens
(see `src/styles/globals.css` and the project `src/components/CLAUDE.md`).

## Available primitives

| Component | Use case | JS? |
|---|---|---|
| `Cost.astro` | Resource icons with amounts | none |
| `FilterBar.astro` | Search box and filters above a list | tiny |
| `JsonLd.astro` | One JSON-LD script tag | none |
| `Separator.astro` | Horizontal or vertical divider | none |
| `Skeleton.astro` | Animated loading placeholder | none |
| `Tooltip.astro` | CSS-only :hover/:focus tooltip; for complex positioning use floating-ui island | none |
| `Dialog.astro` | Wraps native `<dialog>`; backdrop styling included | none |
| `Tabs.astro` | Radio-based tab pattern, minimal JS for panel swap | tiny |

## Design rules

- Props typed inline via `interface Props { ... }` per `src/components/CLAUDE.md`.
- Use Tailwind utilities mapped to theme tokens — `bg-surface`, `text-ink`,
  `border-line`, `text-lapis`, `font-display`, `font-body`.
  No raw hex values.
- Dark mode handled by token swap on `[data-theme="dark"]` — do NOT write
  `dark:` prefixes.
- Avoid `client:*` directives unless interactivity demands it (Tabs has minimal
  inline JS; Tooltip has none).
- Pass a `class` prop for caller-supplied additions. Use `class:list` to merge.
- Each component file < 80 lines including frontmatter.

## UI chrome icons (astro-icon)

For menu/toggle/chevron/search/copy-button — use `astro-icon` with iconify:

```astro
import { Icon as UIIcon } from "astro-icon/components";
<UIIcon name="lucide:menu" class="h-5 w-5" />
<UIIcon name="heroicons:moon" class="h-4 w-4" />
```

Unit, civ and tech pictures come from `src/lib/icons.ts`, not from this package.

## Browser support

`<dialog>` requires Safari 15.4+ / Chrome 37+ / Firefox 98+ — acceptable for
this site's audience. Tooltip CSS uses `:has()` (Baseline 2023) for the
purely-CSS variant; the JS-driven Tooltip in Tabs is a separate code path.

View Transitions API (via `astro:transitions` ClientRouter) works in all
evergreen browsers; degrades to instant navigation in older ones.
