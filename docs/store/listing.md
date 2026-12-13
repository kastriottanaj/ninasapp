# Store listing: copy and assets

Draft for the owner to confirm. Nothing has been entered in App Store Connect or the Play Console.
Items in ⟨angle brackets⟩ need the owner’s details. The order of the console steps is in
[submission.md](submission.md).

## Languages

* **Google Play:** Albanian as the default listing language, with English as a second listing.
  Check that Albanian is offered when you create the listing.
* **App Store:** App Store Connect offers no Albanian listing language (checked on 13 December
  2026). Kosovo’s and Albania’s storefronts default to English (U.K.), so make English (U.K.)
  the primary language and use the English copy below. The app itself stays in Albanian.

## Albanian (sq)

| Field | Limit | Text |
| --- | --- | --- |
| App name | 30 | Nina’s |
| Subtitle (App Store) | 30 | Porosit pa llogari |
| Short description (Google Play) | 80 | Porosit pa llogari, shiko çmimin e plotë dhe ndiq porosinë tënde. |
| Promotional text (App Store) | 170 | Zgjidh pjatat, vendos pikën e dërgesës në hartë dhe shiko çmimin e plotë para se të porositësh. Pa llogari – paguaj në dorë. |
| Keywords (App Store) | 100 | pica,burger,ushqim,dërgesë,porosi,restorant,take away,wrap,drekë,darkë |
| What’s new in 1.0.0 | 4000 | Versioni i parë i Nina’s: porosit pa llogari, vendos pikën e dërgesës në hartë dhe ndiq statusin e porosisë. |

Add the city to the keywords once the owner confirms the delivery area.

**Description** (both stores, 4000 characters max):

> Nina’s sjell menynë e restorantit në telefonin tënd. Porosit për dërgesë ose merre vetë në lokal, pa krijuar llogari.
>
> Si funksionon
> • Zgjidh pjatat nga menyja dhe shtoji në shportë.
> • Për dërgesë, vendos pikën te dera jote në hartë, me GPS ose me dorë. Lokacioni përdoret vetëm kur prek “Përdor lokacionin tim”.
> • Para se të konfirmosh, sheh ushqimin, transportin dhe totalin. Tarifën e transportit e llogarit restoranti sipas pikës që zgjedh.
> • Shkruaj emrin dhe numrin e telefonit dhe konfirmo. Pagesa bëhet në dorë.
> • Ndiq porosinë: e pranuar, në përgatitje, gati.
>
> Pa llogari dhe pa reklama
> Shporta ruhet edhe kur e mbyll aplikacionin. Fatura e porosisë hapet vetëm në telefonin me të cilin ke porositur.
>
> Dërgesa bëhet vetëm brenda zonës së shërbimit të restorantit. Nëse adresa është jashtë zonës, porosinë mund ta marrësh vetë në lokal.

## English (fallback and second listing)

| Field | Text |
| --- | --- |
| Subtitle | Order without an account |
| Short description | Order without an account, see the full price and follow your order. |
| Promotional text | Pick your dishes, drop your delivery pin on the map and see the full price before you order. No account – pay cash. |
| Keywords | pizza,burger,food,delivery,order,restaurant,takeaway,wrap,lunch,dinner |

> Nina’s brings the restaurant’s menu to your phone. Order for delivery or pick it up yourself, without creating an account.
>
> How it works
> • Choose dishes from the menu and add them to your cart.
> • For delivery, place the pin at your door on the map, by GPS or by hand. Your location is used only when you tap “Përdor lokacionin tim”.
> • Before you confirm, you see the food, delivery fee and total. The restaurant calculates the delivery fee from the pin you choose.
> • Enter your name and phone number and confirm. You pay in cash.
> • Follow your order: accepted, being prepared, ready.
>
> No account, no ads
> Your cart is kept even if you close the app. The order receipt opens only on the phone you ordered from.
>
> Delivery is available only inside the restaurant’s service area. If your address is outside it, you can pick the order up yourself.

## Store settings

| Setting | Suggested answer | Notes |
| --- | --- | --- |
| Category | Food & Drink | Both stores |
| Price | Free | No in-app purchases. Food is paid in cash on delivery or pickup |
| Ads | No ads | No advertising SDK in the app |
| Age rating | 4+ (App Store), Everyone / PEGI 3 (Play) | No violence, gambling, user-to-user content or web browsing |
| Target audience (Play) | 18 and over (owner to confirm) | Keeps the app outside the Families programme. Ordering food has no age gate |
| App access (Play) / sign-in (Apple) | No login needed | Every feature works without an account |
| Copyright (Apple) | © 2026 ⟨legal business name⟩ | |
| Support URL | `https://⟨api-host⟩/support/` | Served by the API. It shows the phone, email and pickup point from Django admin → Restaurant settings |
| Privacy policy URL | `https://⟨api-host⟩/privacy/` | Served by the API, in Albanian with English below. The app links to the same page |
| Contact email (Play) | ⟨email⟩ | Shown publicly on the listing |
| Availability | Kosovo first (owner to confirm) | Check that Kosovo appears in each console’s country list. Apple lists a Kosovo storefront; Google’s list was not checked here |

**Note for App Review (Apple) and the pre-launch review (Google):**

> Guests order without an account, so no demo login is needed. A confirmed order goes to the restaurant as a real order. If you place one, please choose “Merr në lokal” (pickup) and enter the name “App Review”. Location permission is requested only after the user taps “Përdor lokacionin tim” on the delivery screen; the pin can also be placed by hand without location access. Payment is cash on delivery or pickup; there are no in-app payments.
>
> The app is in Albanian. “Shto” adds a dish, “Shporta” is the cart, “Merr në lokal” is pickup and “Konfirmo porosinë” confirms the order. The privacy policy and the support page are linked at the end of the home screen (“Politika e privatësisë”, “Ndihmë dhe kontakt”).

## Assets

| Asset | File | Status |
| --- | --- | --- |
| App Store icon 1024×1024, no alpha | `apps/mobile/assets/brand/icon.png` | Rebuilt from the 190 px wordmark; replace with a render of the logo master |
| Google Play icon 512×512 | `docs/store/assets/play-icon-512.png` | Same |
| Google Play feature graphic 1024×500 | `docs/store/assets/play-feature-graphic.jpg` | Wordmark and tagline only (no photos) |
| iPhone screenshots | `docs/store/screenshots/ios/1320x2868/` (iPhone 18 Pro Max) and `ios/1206x2622/` (iPhone 18 Pro) | Six per size, retaken on 13 December 2026 from the native app on the iOS 27.2 simulator. Apple accepts both sizes (checked on 13 December 2026), from one to ten per size; no iPad screenshots for an iPhone-only app |
| Android phone screenshots | — | Not captured: no Android build or emulator in this environment (see `builds.md`). Google Play needs 2–8, PNG or JPEG, each side 320–3,840 px, the long side at most 2.3 × the short side. Use screenshots from the Android app, since the iPhone ones show iOS |

The iPhone screenshots, in upload order:

1. Kreu (home): the menu and the address selector.
2. Menu: two dishes added; the cart badge shows 2.
3. Delivery address: the pin, a fictional street address and the server’s fee for the zone.
4. Cart: 7,50 € food + 1,50 € delivery = 9,00 €.
5. Receipt after the restaurant accepted the order: “Po përgatitet”.
6. Kreu again, with the latest order at the top.

About the screenshots:

* They are the real app: the development build, on the iOS simulator, against the demo API. Make
  them again with `node tools/ios-sim-order.mjs --store-shots <folder>` (see `builds.md`). The
  status bar is set to 9:41 with full signal and battery.
* No screenshot shows a name or phone number. The delivery point is a fictional address in the
  centre of Prishtina, not a customer’s location.
* The map uses OpenStreetMap’s development tiles. Retake screen 3 once the production tile
  provider is configured, because the map will look different.
* The screenshots show the demo food photos from `design/food`. Once the real photos are
  uploaded on the desk (**Menu**), retake the screenshots with the production menu.
