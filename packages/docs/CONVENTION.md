# Conventions

## Documentation acceptance

Apply the [human and AI acceptance criteria](../../knowledge/internal/05-docs-patterns.md#human-and-ai-acceptance)
before finishing guide, example, SDK discovery, or AI brief changes.
`src/components/SEO.tsx` declarations own canonical page addresses. The build
prerenders those React pages and generates `dist/sitemap.xml`; do not maintain
a separate sitemap or a second copy of a page for crawlers. A `<noscript>`
fallback that renders the same content for readers without JavaScript is not a
second copy.

Vercel serves only those prerendered pages, so a moved page gets a permanent
redirect in `vercel.json`, not a client route. A redirect that picks its target
from the URL hash keeps its client route and gets a `/_app` rewrite there
instead. In-app links use the new address. `scripts/vercel-routes.test.mjs`
enforces all three.

## Enum Values

- Use the generated target-language member name and wire value exactly as
  emitted from the GraphQL SSOT. GraphQL enum identifiers are PascalCase, while
  serialized string values and TypeScript string-literal unions use the
  generated lowercase/kebab-case wire values (for example, `OneTime` maps to
  `'one-time'`). Do not normalize documentation snippets to PascalCase when the
  runtime value is lowercase or kebab-case.
- In documentation examples (e.g., `src/pages/docs/types.tsx`), declare enums
  before any related type aliases so readers see the enum values ahead of the
  structures that consume them.

## Naming

- Reserve the `Props` suffix for top-level argument objects (e.g., the direct
  parameters passed to public APIs). When defining nested structures inside
  those props, prefer the `Params` suffix if a suffix is needed.

## Framework Listings

- Treat `src/lib/images.ts` `LIBRARIES` as the SSOT for framework library
  membership and order.
- Home, `/languages`, setup pages, sidebars, and sponsor lists should derive
  framework entries from `LIBRARIES`; add metadata fields there instead of
  duplicating local arrays.
- Install commands that include package versions should derive from package
  metadata helpers (for example `FLUTTER_PACKAGE`, `KMP_PACKAGE`, and
  `MAUI_PACKAGE` in `src/lib/versioning.ts`), not inline version literals in
  page components.
- `src/lib/versioning.ts` must only read framework package versions from
  `src/generated/version-metadata.json`. That generated file is synced from
  the real package metadata by `scripts/sync-versions.sh` so Vercel can build
  from the `packages/docs` root without importing files outside the docs
  package.

## Sponsor Surfaces

- Treat `sponsor-registry.json` as the SSOT for supporter records and logos;
  funding channel links on the sponsor, sponsorship, founding-supporter,
  governance, one-pager, and IAPKit docs; generated README sponsor blocks; and
  `.github/FUNDING.yml`.
- Run `bun run sponsors:sync` from the repository root after changing it. The
  command updates the root, package, and library READMEs, the specification
  READMEs under `specs/` that carry the block markers (currently the
  client specification; the Commerce Protocol README must stay marker-free), and
  `.github/FUNDING.yml`.
- Use the generated `openiap-*` reference links for sponsor or funding mentions
  elsewhere in those READMEs; the audit rejects hardcoded funding URLs.
- Do not edit content between `<!-- sponsors:start -->` and
  `<!-- sponsors:end -->`; `bun run audit:sponsors` and CI reject drift.

## Logo and Icons

- `public/logo.webp` is the only logo master: 1024px, transparent background,
  and nothing outside the dark outline. Replace that one file, never a derived
  icon.
- Then run `bun packages/docs/scripts/generate-icons.mjs`. It rebuilds the
  header symbol, `favicon.ico`, the manifest and Apple touch icons, the root
  `logo.webp`/`logo.png` the READMEs load, and the `?v=` on the icon links in
  `index.html`. Run `scripts/generate-og-image.mjs` too, since the share card
  embeds the logo.
- `scripts/icons.test.mjs` fails CI when the master has a light fringe or a
  committed icon no longer matches it.
- Public images keep stable URLs, so `vercel.json` has browsers recheck them
  daily, not cache them forever; an immutable rule would leave an old logo in
  browsers for a year.
