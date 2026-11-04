# Service Base Prices Implementation Plan

> Execute in this session using subagent-driven-development; preserve the existing working tree changes.

**Goal:** Let finance and owner edit only service labor bases from `/admin/precios`.

**Architecture:** Reuse versioned quote policies and the existing authenticated policy endpoint. Share the canonical installation base references between the engine and the base catalog; a dedicated client editor merges only changed overrides into the fetched policy.

**Tech Stack:** Next.js 15, React 19, TypeScript, Zod, Vitest, existing admin components and styles.

## Task 1: Canonical base catalog

- Add `lib/pricing/base-prices.ts` and `tests/unit/service-base-prices.vitest.test.ts`.
- Export installation default references from `lib/pricing/service-quote.ts` and use those references in its existing bucket calculation, preserving other changes.
- Test fixed services and every installation capacity bucket, overrides, factor-adjusted amounts, and safe base-only updates. Run the focused Vitest suite before and after implementation.

## Task 2: Simple editor

- Add `components/pricing/base-price-manager.tsx` and a scoped CSS module.
- Add focused component tests in `tests/unit/base-price-manager.vitest.test.tsx` before implementation: load real policy, update only edited bases, retain reason/edits on error, reject invalid values, handle conflicts and successful save.
- Replace `app/(admin)/admin/precios/page.tsx` with an explicitly finance/owner-authorized page rendering the editor. Test authorization with the repository session mocks.
- Show ordinary services and installation capacity rows, current/proposed ARS values, factor-adjusted labor when applicable, policy approval status, reason and save/discard actions. Use accessible labels and responsive layouts matching the admin UI.

## Task 3: Verification and documentation

- Run new suites plus existing `service-pricing`, `pricing-api` and `pricing-routes` suites, TypeScript and scoped ESLint.
- Review the final diff for preservation of unrelated changes, permission checks and base-only updates; inspect rendered UI where local authentication allows it.
- Update `docs/pricing-operations.md` with the new editing path and unchanged revision/acceptance semantics.
