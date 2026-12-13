# Submitting to the App Store and Google Play

The steps, in order, with the answer for each form. The listing copy is in
[listing.md](listing.md), the privacy answers are in [privacy.md](privacy.md), and the build
commands are in [../builds.md](../builds.md). Store rules were checked on 13 December 2026. The
consoles change, so trust the console where it differs from this page.

Nothing here has been done yet. Each step that spends money, uploads a build or publishes the
app waits for the owner’s explicit yes.

## 0. Ready to start

* [ ] The owner confirmed the app name, the bundle ID / application ID (provisional:
      `com.ninas.customer`), who holds the signing keys, and the countries.
* [ ] The production API is live on HTTPS, and `/privacy/` and `/support/` show the owner’s
      details ([../deploy.md](../deploy.md) § 4 and § 7).
* [ ] The menu, delivery zones, pickup point and photos in production are the real ones.
* [ ] An Expo account exists, `eas init` has run, and the EAS `production` environment has
      `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_MAP_TILE_URL` ([../builds.md](../builds.md) § 3).

Both stores need the privacy policy **inside the app** as well as on the listing. The app links
to it at the end of Kreu (“Politika e privatësisë · Ndihmë dhe kontakt”), under the checkout
form, and through the support link under the receipt.

## 1. Apple App Store

Needs: an Apple Developer Program membership (paid yearly) in the publisher’s name.

### 1.1 Create the app in App Store Connect

**Apps → + → New App:**

| Field | Answer |
| --- | --- |
| Platform | iOS |
| Name | Nina’s. Names are unique across the App Store; if it is taken, the owner picks another, such as “Nina’s Prishtina” |
| Primary language | English (U.K.). App Store Connect offers no Albanian; Kosovo’s storefront defaults to English (U.K.) |
| Bundle ID | The confirmed ID. The first `eas build -p ios` can register it in the publisher’s Apple account |
| SKU | `ninas-customer-ios` (internal, any unique text) |
| User access | Full access |

### 1.2 App information, pricing, privacy

| Section | Answer |
| --- | --- |
| Subtitle | From `listing.md` |
| Category | Food & Drink (no secondary category needed) |
| Content rights | “Yes, it contains third-party content” only if the map tiles or photos come from others. Confirm Nina’s has the rights: the tile provider’s agreement and the food photos |
| Age rating | Answer **None / No** to every item: violence, sexual content, profanity, horror, medical, gambling, contests, unrestricted web access, user-generated content, messaging and chat, advertising, shared location, parental controls. Expected result: **4+**. If the final menu sells alcohol, answer the alcohol question accordingly and accept the higher rating |
| Pricing | Free. Availability: Kosovo, plus any other country the owner chooses |
| App Privacy | Privacy policy URL `https://<api-host>/privacy/`. Data types from `privacy.md`. Tracking: No |

### 1.3 Build and upload

```bash
cd apps/mobile
npx eas-cli@latest build -p ios --profile production     # signs with the publisher’s certificate
npx eas-cli@latest submit -p ios --profile production --latest   # uploads to App Store Connect
```

The app declares that it uses no non-exempt encryption (`ITSAppUsesNonExemptEncryption = NO`),
so App Store Connect does not ask the export-compliance question for each build.

### 1.4 TestFlight first

* **Internal testers** (up to 100 members of the team) can install the build as soon as it has
  been processed.
* **External testers** (up to 10,000, by email or public link) need Beta App Review for the
  first build, a beta description and a feedback email.

Run the whole order with the restaurant before going further: delivery and pickup orders, an
address outside the zones, and the receipt after the restaurant accepts.

### 1.5 The version page, then review

| Field | Answer |
| --- | --- |
| iPhone screenshots | `screenshots/ios/1320x2868/` (6.9-inch) and `screenshots/ios/1206x2622/` (6.3-inch), six each, in file order. No iPad screenshots: the app is iPhone-only |
| Promotional text, description, keywords | From `listing.md` (English, or the Albanian text if the owner prefers it for Kosovo) |
| Support URL | `https://<api-host>/support/` |
| Marketing URL | Optional: Nina’s website |
| Copyright | `2026 <legal business name>` |
| Build | The build uploaded in 1.3 |
| Sign-in required | No |
| Review contact | Name, phone and email of the person Apple can reach |
| Review notes | From `listing.md` (“Note for App Review”) |
| Version release | **Manually release this version**, so the owner chooses the day |

**Add for Review → Submit** publishes nothing by itself while the release is manual. Still,
submit only with the owner’s yes.

## 2. Google Play

Needs: a Google Play developer account (US$25, once), personal or organisation.

### 2.1 Create the app

**Play Console → Create app:** name “Nina’s”, default language Albanian (sq) if offered, else
English, **App**, **Free**, then accept the declarations.

### 2.2 App content (Policy → App content)

| Declaration | Answer |
| --- | --- |
| Privacy policy | `https://<api-host>/privacy/` |
| App access | All functionality is available without special access (no login) |
| Ads | No ads |
| Content rating | Not a game. Answer No to violence, sexuality, language, controlled substances, gambling, user-to-user interaction, sharing location with other users, and buying digital goods. Expected: Everyone / PEGI 3. Alcohol on the menu changes the answers |
| Target audience | 18 and over (owner to confirm). A younger audience brings the Families policy |
| News app | No |
| Data safety | From `privacy.md`. No account creation, so no account-deletion URL |
| Advertising ID | The app does not use it (the manifest has no `AD_ID` permission) |
| Government app, financial features, health | No / none |

### 2.3 Store listing and settings

* **Main store listing:** name, short and full description from `listing.md`; icon
  `assets/play-icon-512.png`; feature graphic `assets/play-feature-graphic.jpg`; **2 to 8
  phone screenshots** (each side 320–3,840 px, long side at most 2.3 × the short side).
  Android screenshots still have to be taken from an Android build; the iPhone ones show iOS.
* **Store settings:** category Food & Drink; public contact email.
* **Countries:** Kosovo, plus any others. Check that Kosovo is in the list.

### 2.4 Upload and test

One-time: create a Google Cloud service account with release rights in the Play Console, and
add its JSON key to the Expo account with `npx eas-cli@latest credentials`. Never put the key
in Git.

```bash
cd apps/mobile
npx eas-cli@latest build -p android --profile production    # AAB, signed with the upload key
npx eas-cli@latest submit -p android --profile production --latest
```

`eas submit` creates the first release itself, as a draft on the internal testing track
(`eas.json`). The app must already exist in the Play Console. Publish the draft to the
internal testers in the console.

* **Pre-launch reports** run automatically on each upload to a testing track. Google’s test
  devices tap and type their way through the app, so they may place an order on the production
  API. Tell the restaurant, and reject orders that are obviously from a robot.
* **A personal account created after 13 November 2023** must run a **closed test with at least
  12 testers who stay opted in for 14 days in a row** before it can apply for production
  access. Plan for those two weeks. Organisation accounts: check the Play Console’s dashboard
  for what applies.

### 2.5 Production

After the closed test (personal accounts) or directly (organisation accounts): **Production →
Create release** with the tested AAB, then send it for review. A staged rollout (for example
20 %) is optional. Only with the owner’s yes.

## 3. Updates later

1. Raise `VERSION` in `apps/mobile/app.config.ts` (for example 1.0.1). EAS raises the build
   number and the version code on its own.
2. `npx eas-cli@latest build --profile production --platform all`, then `submit` for each
   store, as above.
3. Retake the screenshots if the screens changed: `cd tools && npm run e2e:ios -- --store-shots …`
   (see `builds.md`).
