# Census routing fallback implementation plan

> Execute in this session with focused tests and independent review before deployment.

**Goal:** Allow the existing verified routing flow to use an official precise house-number record when the exact selected locality record has no coordinates and GeoRef supplies a unique census record for that same address.

**Architecture:** Preserve all current address keys and locality/province checks. After an exact locality match without a point, query its official census ID. Accept only raw records whose locality ID and name are both null and whose province, census ID, street and house number match. Retain ambiguity rejection and use only the official address point; never a locality centroid or a different locality's address.

**Stack:** TypeScript, Zod, existing GeoRef/ORS transports, Vitest.

## 1. Regression and guards

- Add a sanitized fixture of the observed locality-without-point/census-with-point response in `tests/fixtures/georef-census-routing.ts`.
- Add `tests/unit/census-routing-fallback.vitest.test.ts` covering the failing routing journey and negative cases: another province/census/street/number/locality, multiple precise points and missing points. Check that the official census ID constrains the second request.
- Run the new test against unchanged code and confirm the observed rejection is reproduced.

## 2. Minimal fix

- In `lib/location/georef.ts`, retain the untransformed provider schema and add a narrowly scoped census lookup which filters raw-null locality records before normalizing the parsed result.
- In `lib/location/routing-geocoding.ts`, use that lookup only when the exact existing match has no point and all exact matches agree on one official census ID. Preserve existing ORS structured fallback if no official precise record exists.
- Do not alter routing keys, stored addresses/coordinates, coverage, pricing or eligibility.

## 3. Verify and review

- Run the new regressions and existing location/provider/national-resolution/routing tests with one worker.
- Run focused ESLint and type checking; root will coordinate the final build and checks.
- Request independent review of matching, null-locality enforcement, ambiguity and privacy boundaries.
- Root verifies the formerly blocked production browser journey after publication. No live charge is required for this correction.
