# Nina’s restaurant desk (Next.js)

Setup, run and test instructions live in the [root README](../../README.md).

* Pages: `src/app/(desk)`: orders, delivery map, inbox. Sign-in: `src/app/login`.
* Every page checks the session on the server (`src/proxy.ts` and `(desk)/layout.tsx`), and the API checks again.
* `/api/*` is proxied to Django (`NINAS_API_ORIGIN`), so the session cookie stays same-origin and HTTP-only.
* API types are generated from `packages/contract/openapi.yaml`. Do not edit `src/lib/api-schema.ts` by hand.
