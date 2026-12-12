# Build Nina’s food ordering app for iPhone and Android

You are the lead mobile engineer and product designer for Nina’s, a restaurant in Kosovo. Build a customer app people can download from the Apple App Store and Google Play, and a separate private web dashboard for the restaurant administrator. Work in the repository where this brief is located. Implement and run the software. A design document or a browser-only prototype is an incomplete deliverable.

## What the first working version must prove

A guest opens the app, adds a Pizza Nina’s and a Nina’s Burger, chooses a delivery location, and sees **7,50 € food + 1,50 € delivery = 9,00 €** before confirming. The administrator sees the same order in the restaurant queue, with the correct delivery pin, contact details, note and total. They accept it and the customer sees the updated status. This is the first milestone. Make it work against one real local database before moving on to the messaging integrations and store builds.

## Start from the supplied design

1. Open `design/customer-demo.html` and `design/restaurant-desk.html` in a browser. Click through the order and staff flows. On the desk, inspect sample order #1048, its delivery location and the linked conversation. If the brief was supplied without the kit, use the specifications below and flag any missing asset.
2. Inspect `design/ninas-wordmark.webp`, `design/ninas-instagram-reference.webp` and the individual assets in `design/food/`. The Instagram reference establishes Nina’s existing art direction. The customer demo establishes screen layout, copy, hierarchy and behavior. The staff demo establishes the dashboard layout. Existing restaurant materials take priority over invented branding. Extreme Pizza is competitor context only.
3. Use the demo food photos for development. Confirm the current menu, prices, photography rights, logo master, store publisher, kitchen address, delivery boundaries, fees and opening hours before a production release. A sample address in Prishtina is useful for QA. It cannot establish the restaurant’s actual delivery area.
4. Inspect the repo before scaffolding. Preserve existing work and reuse compatible assets. Put any proposed departure from the references beside a screenshot and give the reason. Keep the phone frame, fake keyboard and simulated system bars from the HTML demo out of the native app. iOS and Android supply those themselves.

## Architecture

Use **React Native with Expo, Expo Router and TypeScript** for one native customer codebase. Use **Next.js with TypeScript** for the responsive restaurant desk and **Django REST Framework with PostgreSQL** for the API. Django is a deliberate choice for this project’s Python and JavaScript team. If the repository already has an equivalent working service, extend it and explain the difference. Use compatible stable versions, pin them and commit the lockfiles.

In a new repo, use `apps/mobile`, `apps/desk`, `services/api`, `design` and `docs`. Share API types through an OpenAPI contract and share visual tokens where useful. Implement one source of truth for menu availability, quotes, orders and status. Mutations from the app and dashboard must reach the same API. Start with simple polling for order and inbox updates, pause it when screens are inactive, and avoid wiping drafts or losing scroll position.

Provide local setup, migrations, seed data and a sample environment file containing placeholders. Include instructions for a physical phone to reach the development API as well as simulator/emulator instructions. Keep development, staging and production configurations separate. Store signing credentials and provider secrets outside Git and outside all client bundles.

## Customer app design

| Element | Direction |
| --- | --- |
| Palette | Forest green `#113E2B` for actions and the wordmark, warm cream `#FAF6EE` for screen backgrounds, ink `#152D20` for text, sage `#E4EAD9` for selected panels, warm border `#D9D1BF`. |
| Typography | Preserve the uppercase serif NINA’S wordmark and apostrophe. Use Inter or a close native sans for navigation, dish names, prices and forms. Use the reference’s serif treatment on the receipt. Allow for iOS Dynamic Type and Android font scaling. |
| Layout | Follow the reference’s 16-unit side gutters, 12–14-unit card corners, 2-column food grid and compact menu rows. Pin the main action within thumb reach above the safe area. Let long text and enlarged type expand naturally. |
| Imagery | Keep the burger hero wide and the product crops tight. Put live dish names and prices in accessible UI text. If an image contains a price, rebuild the banner from the standalone food image so that a future menu change cannot leave the wrong price on screen. |
| Navigation | Use the three Albanian tabs **Kreu**, **Menu** and **Shporta** with a cart count. Use short native stack transitions, iOS back gestures, Android back behavior, visible focus, descriptive accessibility labels and reduced-motion support. |
| Language | Customer UI in natural Kosovo Albanian. Display euro amounts consistently, such as **3,50 €**. The reference staff UI is English and its customer messages stay in their original language. Keep UI strings centralized. |

### Build these screens

1. **Launch and home.** Show the cream NINA’S wordmark on forest green during native launch. Open straight into the menu. At the top, show the delivery address selector and the **Dërgesë / Merr në lokal** switch. Follow with **Çka po të hahet?**, search, a featured Nina’s Burger, category chips and **Më të preferuarat**. The customer can browse before granting any permission.
2. **Menu.** Offer **Të gjitha**, **Pizza**, **Burger** and **Wrap** filters. Search by dish name with support for Albanian diacritics. Each row shows a photo, dish name, short description, price and an accessible add action. Show unavailable items clearly. Seed the prototype’s five dishes: Pizza Nina’s 4,00 €, Nina’s Burger 3,50 €, Twister 3,00 €, Pizza Margarita 3,00 € and Pizza Peperoni 3,50 €.
3. **Cart.** Support quantity changes, removal, empty-cart recovery and persistence after restart. Show **Ushqimi**, **Transporti** and **Gjithsej**. While the fee is unknown, display **Pas adresës** and label the visible amount as a subtotal. Switching to pickup sets delivery to zero and removes the delivery-address requirement.
4. **Delivery location.** Offer **Përdor lokacionin tim**, a typed address and an adjustable map pin. Request foreground location only after the user taps that button. Handle declined permission, unavailable GPS, approximate location and address lookup failure. A guest who declines GPS must still be able to pick a location manually. Ask for street/number and optional entrance, floor or landmark. Quote the final, customer-confirmed destination. Ban background location collection.
5. **Guest checkout.** Use **Porosit pa llogari**. Collect name, phone and an optional order note. Support local Kosovo and international phone formats. Default to cash on delivery or pickup for v1. Keep the cart on validation or network errors. Show the address or pickup method, food subtotal, delivery fee and final total immediately above **Konfirmo porosinë**. Use clear in-progress feedback to prevent duplicate submission.
6. **Receipt and status.** Display **Faleminderit!**, order reference, items, payment method and total only after the API accepts the order. Show the confirmed delivery point or pickup details. Show an estimate only when the restaurant has configured one. Keep the receipt recoverable after an app restart through a private guest order token.

### How delivery pricing must work

Store monetary amounts as integer euro cents. Calculate item prices, availability and delivery fees on the server. Start with configurable delivery zones and deterministic boundary handling. Use €1.50 for Qendër and €2.50 for Periferi **only in the demo seed**. Offer a location correction or pickup for out-of-zone deliveries. Never let customers select a cheaper zone independently of the chosen destination.

Return an expiring quote with the food subtotal, fee, total and eligibility. Requote after cart, address, pin or fulfillment changes. If price or availability changes at confirmation, tell the guest and ask them to accept the revised order. Save the accepted prices, fee, address and pin with the order in one transaction. Use an idempotency key so retries after a timeout return the original order. If offline, keep the cart and show that the order still needs to be submitted.

## Private restaurant dashboard

Build for a restaurant counter laptop and tablet, with a usable phone layout. Use dark green `#103529` navigation, pale paper `#F7F7F1`, a lime `#D7EC93` active tab and readable status labels. Keep the three main areas **Orders**, **Delivery map** and **Inbox**.

- **Orders.** Above the queue, show active orders, orders in preparation and unread conversations. On desktop, keep the searchable queue on the left and the selected ticket on the right. The ticket includes order number, time, guest, phone, items, note, payment method, subtotal, delivery fee, total and fulfillment method. Show valid transitions from **New → Preparing → Ready → Completed**. Confirm a change on the server and handle two open dashboard sessions without silently overwriting a newer status.
- **Delivery map.** Show active delivery destinations. Selecting a ticket selects its pin and selecting a pin opens that ticket. Make the selected address and entrance note easy to read. Provide directions to the confirmed coordinates. For pickup, show the restaurant pickup details. For legacy or incomplete orders, show an address-only state when coordinates are missing. The map represents the destination the customer chose. It never needs their location history or the restaurant admin’s device location.
- **Inbox.** Combine incoming Instagram, WhatsApp and Viber conversations in one time-ordered list. Show channel, sender, latest message, timestamp and unread state. Support channel filters, thread selection and read status. Keep separate customers and channels separate unless a verified link or explicit admin action connects a thread to an order. Reading incoming messages is the v1 requirement. Keep any sample reply composer in demo mode until outbound delivery is separately implemented and verified.

### Make admin-only access a release requirement

Customers order as guests. Give only the designated Nina’s administrator a provisioned identity for the desk. Implement server-side authorization on every staff page, API read/write, map feed and inbox endpoint. No public staff sign-up. Use an established session/authentication implementation, MFA for the production admin, secure HTTP-only cookies, CSRF protection, throttled login and revocable sessions. Provision the first administrator out of band using a management command or trusted identity provider. Revoke active access when the account is disabled.

Public mobile endpoints may expose the menu and submit orders. One guest can read only their own receipt using an opaque, high-entropy token stored in the device’s secure storage. A display order number cannot grant access to an order. Keep names, phone numbers, exact coordinates, message bodies, session tokens and secrets out of logs, analytics, public caches and store screenshots. Store or expose only the customer data needed to fulfill the order.

### Connect the messaging accounts

Implement one inbound adapter per channel, using the current official provider documentation. Instagram uses the restaurant’s professional account, WhatsApp uses its Business Platform number, and Viber uses its approved bot. Document the account identifiers, webhook URLs, event subscriptions and configuration status for each. Scope subscriptions to Nina’s accounts. Verify provider challenges and signatures against the original request bytes. Persist accepted events durably and deduplicate redeliveries by channel and provider event/message ID. Handle text, attachment indicators and unsupported events without losing the rest of a batch.

Expose **Demo**, **Setup needed**, **Awaiting first message** and **Receiving** as truthful states. A token saved in settings is insufficient proof of delivery. Keep provider fixtures local to development. If real account approval is missing, complete and test the adapters with signed fixtures, name the specific remaining action, and keep the production inbox empty. Make no external test sends without the owner’s authorization.

## Installable iOS and Android deliverables

- Set up app display name, Expo config, app icon, Android adaptive icon, splash assets, location-purpose text, app version, iOS build number and Android version code. Use provisional identifiers for development. Get the publisher’s confirmed bundle identifier, Android application ID, signing ownership and target storefronts before registering production records.
- Configure reproducible development, preview and production builds. **Android:** deliver an installable preview APK for a physical phone and a signed production AAB for Google Play. **iOS:** support simulator development and a signed device build for TestFlight, followed by App Store release. Use an authorized ad hoc profile if direct iPhone testing is needed before TestFlight. Supply the actual tester installation steps for each platform.
- Prepare a store handoff with device screenshots of the real UI using fictional customer data, Albanian listing copy, icon assets, the required privacy and support URLs, and data-disclosure inputs based on actual SDK and server behavior. Resolve owner-supplied business details before submission. Verify current store rules for account type, testing, signing and regional availability when building. Keep demo and production backends separate.
- Run everything the available environment permits. When external credentials, a Mac build environment or a store enrollment are missing, finish the remaining independent work and provide exact build commands, output locations and the outstanding owner action. Ask before spending money, changing production messaging routes, or submitting a public release. Only report downloads or store listings that actually exist.

## Verification and handoff

| Scenario | Evidence required |
| --- | --- |
| Native design | Compare home, menu, cart, address and checkout on iOS and Android with the supplied references. Check keyboard overlap, safe areas, small phones, enlarged text, VoiceOver/TalkBack labels and platform back actions. |
| Order accuracy | Demonstrate the €9.00 delivery example, the same cart at €7.50 for pickup, a second-zone quote of €10.00, an out-of-range address and a price change between quote and submit. |
| Reliable flow | Deny GPS and finish via manual pin. Restart with a cart. Retry a timed-out order and verify one database record. Move that order through the dashboard and observe the guest receipt update. |
| Access control | Signed-out clients and signed-in non-admins cannot see staff HTML or retrieve private data directly. The authorized admin can. One guest’s receipt token cannot retrieve another order. |
| Inbox | Send signed test fixtures for all three providers. Verify the right channel/thread, chronological order and unread state. Replaying the same event creates one message. Record separately any test against an authorized real restaurant account. |
| Distribution | Record which simulator, physical-device, APK, TestFlight, AAB and store checks ran. Give actual build artifacts or links when available and the precise blocker for each unverified step. |

Start by inspecting the references and repository. Give me a short implementation plan and then **build the first milestone in the same session**. Continue through native UI, order flow, admin authorization, inbox and release preparation. Keep the project runnable between milestones. Include commands to start each service, load fixtures, run the tests and install the app. Finish with what I can open on my iPhone, on an Android phone and on the restaurant laptop.

## Official references to check at implementation time

- [Expo native builds](https://docs.expo.dev/build/setup/), [internal distribution](https://docs.expo.dev/build/internal-distribution/) and [store submission](https://docs.expo.dev/deploy/submit-to-app-stores/).
- [Apple TestFlight](https://developer.apple.com/testflight/) and [Google Play testing requirements by account type](https://support.google.com/googleplay/android-developer/answer/14151465).
- [Instagram Messaging](https://developers.facebook.com/documentation/business-messaging/instagram-messaging), [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) and [Viber Bot API](https://developers.viber.com/docs/api/rest-bot-api/).
