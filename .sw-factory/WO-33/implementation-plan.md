<!--lint disable no-undefined-references strong-marker-->

# Implementation Plan: WO-33

**Work Order:** WO-33 — Migrate Client App to Ant Design Component Library  
**Created At (UTC):** 2026-06-08

## Summary

Install Ant Design, configure EletsOS theme tokens via `ConfigProvider`, strip custom component CSS from `index.css`, and migrate all client-app pages from bespoke CSS classes to Ant Design layout and data-display components.

## Steps

1. **Dependencies** — Add `antd` + `@ant-design/icons` to `@eletsos/client-app`.
2. **Theme** — `src/theme/eletsTheme.ts` + wrap app in `ConfigProvider` in `main.tsx`.
3. **CSS reset** — Reduce `index.css` to box-sizing/body margin only.
4. **Shell** — `AppLayout` → `Layout`/`Sider`/`Menu` with icons; `NotificationBell` → `Badge`/`Dropdown`/`List`; `LoginPage` → `Card`/`Form`.
5. **Graph pages** — `DirectoryPage`, `EntityProfilePage`, `DuplicatesPage` with `Tabs`, `Table`/`List`, `Descriptions`, `Timeline`, `Tag`.
6. **Knowledge** — `KnowledgeQueryPage` with `Card`, `TextArea`, `List` citations, `Empty`/`Spin`/`Alert`.
7. **Remaining feature pages** — Migrate all other built pages via shared `pageLayout.tsx` helpers.
8. **Tests** — Mock `matchMedia`/`ResizeObserver`; add `renderWithAntd`/`renderWithProviders` test wrappers.

## Verification

- `npm run build --workspace @eletsos/client-app`
- `npm test --workspace @eletsos/client-app` (20 tests)
- Full monorepo build + test suite
