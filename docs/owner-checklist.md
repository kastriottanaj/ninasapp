# What we need from Nina’s

The apps run end to end with demo data. These items need a decision or an account from the
owner before a public release. Nothing here has been bought, registered or submitted.

## Business data

- [ ] **Kitchen address and pickup point.** The owner gave the address and phone on 13 December 2026. They are entered in Restaurant settings on the development server, and the app shows them at the end of Kreu and on the receipt. Enter the same details on the production server. Still needed: the exact pickup pin (it is set to the centre of the town), the legal business name and a contact email.
- [ ] **Delivery zones.** Boundaries and fees. The demo seed has Qendër 1,50 € and Periferi 2,50 € (rough shapes around Prishtina), then **Kosovë**, which covers the rest of the country at a placeholder 2,50 €. A pin outside Kosovo is refused, with pickup offered. On the production server, `python manage.py set_kosovo_zone --fee <euros>` creates the all-Kosovo zone. The administrator changes the fees, or switches a zone off, on the desk: Menu → Delivery fees. Changing a zone’s area is still a developer task.
- [ ] **Opening hours and estimates.** The demo uses 30–40 min for delivery and 15–20 min for pickup.
- [ ] **Menu.** Final dishes, descriptions, prices and categories. The five seeded dishes are from the prototype. The administrator enters and changes them on the desk under **Menu**; the app shows each change within about a minute, with no app update.
- [ ] **Photography.** A photo for each dish, uploaded on the desk under **Menu** (JPEG, PNG or WebP, up to 10 MB; location and camera details are removed). The demo dishes use the prototype’s photos from `design/food`, about 180 px wide, until real ones are uploaded: confirm the rights to anything kept, and retake the store screenshots afterwards.
- [ ] **Logo master.** A vector or high-resolution file. The icon and splash are rebuilt from a 190 px wordmark.
- [ ] **Legal identity and contact.** Legal business name, address, a public contact email and a
  phone. Enter them in Django admin → Restaurant settings; the privacy and support pages show them
  (see [deploy.md](deploy.md) § 4).

## Accounts and identifiers

- [ ] **Bundle ID / application ID.** Currently provisional: `com.ninas.customer`, plus `.dev` and `.preview`. These cannot change after the first store release.
- [ ] **Apple Developer Program membership.** Paid every year. Needed for an ad hoc iPhone build, TestFlight and the App Store. An organisation enrolment needs a D-U-N-S number, and its legal name is shown as the seller.
- [ ] **Google Play developer account.** US$25, once. Needed for internal testing and the Play Store.
  - A personal account created after 13 November 2023 must run a closed test with at least 12 testers for 14 days before it can publish.
  - Choose personal or organisation before creating it.
- [ ] **Expo account.** Preferably an organisation owned by Nina’s. It holds the EAS project, the build-time addresses and, if chosen, the signing keys. EAS Build and `eas submit` need it.
- [ ] **Signing ownership.** Either EAS manages the keys in Nina’s Expo account, or Nina’s holds them. See [builds.md](builds.md) § 4.
- [ ] **Map tiles.** A tile provider with a usage agreement for production. OpenStreetMap’s public tile servers are for development only. Set `EXPO_PUBLIC_MAP_TILE_URL` and `NEXT_PUBLIC_MAP_TILE_URL`.
- [ ] **Hosting.** API and desk hosting with HTTPS, a managed PostgreSQL database and backups. The production API address goes into the app at build time (`EXPO_PUBLIC_API_URL`). Steps: [deploy.md](deploy.md).
- [ ] **App name.** “Nina’s” must be free on the App Store, where names are unique. Choose a fallback, such as “Nina’s Prishtina”.

## Store listings

- [ ] **Privacy policy and support pages.** The API serves them at `/privacy/` and `/support/`
  once it is hosted, and the app links to them. Approve the policy text (see
  [store/privacy.md](store/privacy.md)); the listing copy is in [store/listing.md](store/listing.md)
  and the console steps in [store/submission.md](store/submission.md).
- [ ] **Public contact email** for the Google Play listing.
- [ ] **Availability.** Confirm Kosovo, and any other countries, in both consoles.
- [ ] **Screenshots.** Approve the iPhone screenshots in `store/screenshots/ios`. Android
  screenshots are still to be taken on an Android build.
- [ ] **Guest data retention.** `purge_guest_data` erases names, phone numbers, notes,
  addresses and pins from orders older than 90 days, and keeps totals for the books. Confirm the
  period, and run the command daily on the server.
- [ ] **Testers.** Email addresses for TestFlight and Google Play internal testing. For an ad hoc
  iPhone build before TestFlight, each tester registers their iPhone with the link from
  `eas device:create`.

## Messaging (unified inbox)

Steps for each channel: [inbox.md](inbox.md) § Connecting a channel (checked 13 December 2026).

- [ ] **Instagram.** Nina’s professional account, added to a Meta app with Instagram login. The
  app goes Live with the privacy URL. Meta may require App Review and Business Verification.
  Staff keep replying in the Instagram app, and their replies show in the desk.
- [ ] **WhatsApp: choose the reply route first.**
  * **Coexistence** keeps the WhatsApp Business app on the same number. Meta offers it only
    through a Solution Partner or Tech Provider (Embedded Signup), so choose a partner.
  * Without it, the number leaves the WhatsApp Business app, and the desk cannot send replies yet.
- [ ] **Viber.** Bots are available only on commercial terms (since February 2024), through Viber
  or a partner, so expect a fee. A bot has no in-app inbox: staff could read messages in the desk
  but not reply until a reply feature is built.
- [ ] **Conversation retention.** Conversations are deleted 365 days after the last message
  (`NINAS_INBOX_RETENTION_DAYS`). Confirm the period; the privacy page states it.
- [ ] **Approval to point production webhooks at the API.** We will not change production messaging routes, or send test messages to real customers, without explicit approval.

## Approvals we will ask for explicitly

Spending money, changing production messaging routes, and submitting a public release each need
the owner’s explicit yes, every time. Uploading a build to TestFlight or to Google Play testing
also waits for that yes.
