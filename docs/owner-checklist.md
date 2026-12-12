# What we need from Nina’s

The apps run end to end with demo data. These items need a decision or an account from the
owner before a public release. Nothing here has been bought, registered or submitted.

## Business data

- [ ] **Kitchen address and pickup point.** The pickup point is a placeholder: “Prishtinë (adresa e lokalit – demo)”, 42.6629, 21.1655.
- [ ] **Delivery zones.** Boundaries and fees. Qendër 1,50 € and Periferi 2,50 € exist only in the demo seed. The polygons are rough shapes around Prishtina.
- [ ] **Opening hours and estimates.** The demo uses 30–40 min for delivery and 15–20 min for pickup.
- [ ] **Menu.** Final dishes, descriptions and prices. The five seeded dishes are from the prototype.
- [ ] **Photography.** Rights to the food photos in `design/food`, plus high-resolution originals. The current images are about 180 px wide.
- [ ] **Logo master.** A vector or high-resolution file. The icon and splash are rebuilt from a 190 px wordmark.
- [ ] **Legal identity.** Business name and address for the store listings and the privacy policy.

## Accounts and identifiers

- [ ] **Bundle ID / application ID.** Currently provisional: `com.ninas.customer`, plus `.dev` and `.preview`. These cannot change after the first store release.
- [ ] **Apple Developer Program membership.** Paid. Needed for TestFlight and the App Store.
- [ ] **Google Play developer account.** Paid. Needed for internal testing and the Play Store.
- [ ] **Expo account.** Needed if builds run on EAS instead of a local Mac or Android toolchain.
- [ ] **Map tiles.** A tile provider with a usage agreement for production. OpenStreetMap’s public tile servers are for development only. Set `EXPO_PUBLIC_MAP_TILE_URL` and `NEXT_PUBLIC_MAP_TILE_URL`.
- [ ] **Hosting.** API and desk hosting with HTTPS, a managed PostgreSQL database and backups.

## Messaging (unified inbox)

- [ ] **Instagram.** A professional account linked to a Meta app (App Review for messaging permissions).
- [ ] **WhatsApp.** A WhatsApp Business Platform account (business verification, phone number).
- [ ] **Viber.** A Viber bot or Business Messages account.
- [ ] **Approval to point production webhooks at the API.** We will not change production messaging routes, or send test messages to real customers, without explicit approval.

## Approvals we will ask for explicitly

Spending money, changing production messaging routes, and submitting a public release each need
the owner’s explicit yes, every time.
