# Nina’s customer app (Expo)

Setup, run and test instructions live in the [root README](../../README.md).

* Screens: `src/app` (Expo Router). Kreu, Menu and Shporta are tabs; the other screens are address, checkout and receipt.
* All customer-facing text: `src/i18n/sq.ts` (Kosovo Albanian). Money formatting: `src/lib/money.ts` (`9,00 €`).
* API types are generated from `packages/contract/openapi.yaml`. Do not edit `src/api/schema.ts` by hand.
* Build config: `app.config.ts` (`APP_VARIANT=development|preview|production`).
