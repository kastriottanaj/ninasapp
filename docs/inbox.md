# Unified inbox

The desk’s Inbox shows Instagram, WhatsApp and Viber messages for Nina’s in one list, newest
first. It **receives only**: no part of this project sends a message to a guest or calls a
provider’s send API. Staff reply in the original app (Instagram, WhatsApp, Viber).

## What staff see

* **One conversation per guest per channel.** Conversations are never merged, across channels or
  otherwise. Connecting a conversation to an order is an explicit admin action (“Link order”).
  For WhatsApp, the desk suggests recent orders placed with the same phone number. It never links
  them by itself.
* **Read state.** Opening a conversation marks it read up to the newest message on screen.
  Anything that arrives later stays unread. The nav badge counts unread conversations.
* **Names.** WhatsApp and Viber send the guest’s profile name. Instagram webhooks carry no name,
  so an Instagram guest shows as “Instagram guest ···1234” until an admin uses **Rename**.
* **Message kinds.** Text is shown as sent. Photos, voice messages, stories, locations and similar
  show a label (“Photo”, “Location”…), plus the caption if there is one. Media files, media URLs
  and location coordinates are not stored. Unsupported messages say “open Instagram/WhatsApp/Viber
  to view it”. Edited Instagram messages show the new text, marked “Edited”. Unsent ones show
  “Message deleted by the guest”, and their text is erased.
* **Replies sent from Instagram itself** appear in the thread as outgoing messages, and mark the
  conversation as seen. With WhatsApp coexistence, replies sent from the WhatsApp Business app
  appear the same way (field `smb_message_echoes`). Without coexistence, WhatsApp reports only
  the delivery status of the restaurant’s own replies, not their text.
* **Demo reply box.** “Save reply” keeps the text in this browser tab only (cleared at sign-out),
  shown as “Demo reply, not sent”. Nothing is transmitted.

## Channel states (Channels dialog)

| State | Meaning |
| --- | --- |
| **Demo** | Development server only: provider settings are missing and the sample conversations are loaded |
| **Setup needed** | One or more provider settings are missing on the server. The dialog lists them by name |
| **Awaiting a message** | All settings are present, but no signed message for Nina’s account has arrived yet. A verified callback alone does not count |
| **Receiving** | At least one correctly signed message addressed to Nina’s account has been stored |

Below each state the dialog lists the evidence it is based on: callback verified, messages
received, recorded historical signature refusals, and events addressed to another account. It never shows a
secret value.

## Connecting a channel

Checked against Meta’s and Viber’s documentation on 13 December 2026. Their consoles change often,
so trust the console where it differs from this page.

**Before any channel:**

* The API is live on its public HTTPS address, with a certificate from a trusted authority (Viber
  refuses self-signed ones). The callback URLs are `https://<api-host>/webhooks/instagram`,
  `/webhooks/whatsapp` and `/webhooks/viber`.
* `https://<api-host>/privacy/` shows the owner’s details. Its section “Messages on Instagram,
  WhatsApp and Viber” explains what the inbox keeps. Meta’s app settings ask for this URL.
* The owner approves each connection. Pointing a provider at the API, subscribing an account or
  registering the Viber webhook changes a production messaging route. Test with the staff’s own
  personal accounts, never by writing to guests.
* Every value below goes in the API server’s environment (never in Git, never in an app bundle).
  Restart the API after setting them. The desk’s **Channels** dialog then moves from “Setup
  needed” to “Awaiting a message”, and to “Receiving” after the first signed message.

### How staff reply on each channel

The inbox only receives. Whether staff can answer in the provider’s own app depends on the channel:

| Channel | Where staff reply | Shown in the desk |
| --- | --- | --- |
| Instagram | The Instagram app, as today | Yes: Instagram reports the restaurant’s replies (echoes) |
| WhatsApp, with **coexistence** | The WhatsApp Business app on the same number, as today | Yes: field `smb_message_echoes`, handled by the API |
| WhatsApp, number moved to the Cloud API without coexistence | Nowhere yet. The number leaves the WhatsApp Business app, and the desk cannot send | — |
| Viber bot | Nowhere yet. A bot has no inbox in the Viber app; replies go only through Viber’s send API, which the desk does not call | — |

So before WhatsApp or Viber go live, the owner chooses: WhatsApp with coexistence (below), or a
reply feature built into the desk. A reply feature means sending through each provider’s API,
under Meta’s and Viber’s messaging rules and prices, and it needs its own testing with the
owner’s permission.

### Instagram

1. Nina’s Instagram account must be a **professional** account (Business or Creator).
2. In Meta’s App Dashboard, create a Business app with **Instagram API with Instagram login**, and
   add Nina’s account to it. The permissions are `instagram_business_basic` and
   `instagram_business_manage_messages`.
   * Meta’s messaging page grants Standard Access for accounts “you own or manage”. Its webhook
     page, however, lists Advanced Access and says the app must be **Live** to deliver
     notifications. Plan for Live mode, plus App Review and Business Verification if the
     dashboard asks for them.
3. App settings → Basic:
   * Privacy policy URL: `https://<api-host>/privacy/`.
   * User data deletion, as an instructions URL: `https://<api-host>/support/#data-deletion`.

   Then switch the app to **Live**.
4. Webhooks for Instagram:
   * Callback URL: `https://<api-host>/webhooks/instagram`.
   * Verify token: the value of `INSTAGRAM_VERIFY_TOKEN`.
   * Subscribe to **messages**, and to **message_edit** so that edits show.
5. **Subscribe Nina’s account to the app.** Meta requires this per account, with an Instagram user
   access token generated in the dashboard for Nina’s account. Run it only with the owner’s
   approval:

   ```bash
   read -s IG_USER_TOKEN && export IG_USER_TOKEN       # the token never enters shell history
   curl -sS -X POST "https://graph.instagram.com/v27.0/me/subscribed_apps" \
     -d "subscribed_fields=messages,message_edit" -d "access_token=$IG_USER_TOKEN"
   # → {"success":true}
   ```
6. Server settings:

   | Variable | Value |
   | --- | --- |
   | `INSTAGRAM_APP_SECRET` | The **Instagram app secret** (API setup with Instagram login). Meta’s page does not say whether that one or the Meta app secret (App settings → Basic) signs webhooks. Put both, separated by a comma, and either is accepted |
   | `INSTAGRAM_VERIFY_TOKEN` | A long random string you choose, entered in both places |
   | `INSTAGRAM_ACCOUNT_ID` | The professional account’s ID: webhooks carry it in `entry[].id` |

7. Test: send Nina’s a DM from a staff member’s personal Instagram account. It appears in the desk,
   and Channels shows “Receiving”. If not, Channels lists the evidence:
   * signature refusals mean the secret is wrong;
   * events for another account mean `INSTAGRAM_ACCOUNT_ID` is wrong.

Guide: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api/

### WhatsApp

**Choose first: coexistence or not.** Coexistence keeps the restaurant’s WhatsApp Business app
working on the same number, with the history kept in sync, while the Cloud API also delivers the
messages to the desk. Meta’s requirements, as of 13 December 2026:

* the WhatsApp Business app at version 2.24.17 or later;
* onboarding through **Embedded Signup**, which Meta offers only to its **Solution Partners and
  Tech Providers**. A restaurant therefore goes through such a partner, or becomes a Tech Provider.

Without coexistence, the number moves to the Cloud API and stops working in the WhatsApp Business
app, so staff could not reply (see the table above). A separate number, used only for the Cloud
API, avoids that, but it still has no reply path.

Steps, once the route is chosen:

1. A WhatsApp Business Account with Nina’s number on the Cloud API, connected to the Meta app.
   Business Verification may be required for the display name and messaging limits.
2. App settings as for Instagram (privacy URL, data deletion instructions), with the app in
   **Live** mode. Meta: “some webhooks will not be sent if your app is in Dev mode”.
3. WhatsApp → Configuration:
   * Callback URL: `https://<api-host>/webhooks/whatsapp`.
   * Verify token: the value of `WHATSAPP_VERIFY_TOKEN`.
   * Subscribe to **messages**. With coexistence, also subscribe to **smb_message_echoes**.
4. The app must be subscribed to the WhatsApp Business Account’s webhooks. For the restaurant’s
   own account the dashboard normally does this. If no test message arrives, subscribe it with a
   system-user token (owner’s approval):

   ```bash
   read -s WA_TOKEN && export WA_TOKEN
   curl -sS -X POST "https://graph.facebook.com/v27.0/$WHATSAPP_BUSINESS_ACCOUNT_ID/subscribed_apps" \
     -H "Authorization: Bearer $WA_TOKEN"
   ```
5. Server settings:

   | Variable | Value |
   | --- | --- |
   | `WHATSAPP_APP_SECRET` | The Meta app secret (App settings → Basic). A comma-separated second secret is also accepted |
   | `WHATSAPP_VERIFY_TOKEN` | A long random string you choose, entered in both places |
   | `WHATSAPP_BUSINESS_ACCOUNT_ID` | The WhatsApp Business Account ID (`entry[].id` in webhooks) |
   | `WHATSAPP_PHONE_NUMBER_ID` | The phone number **ID** (not the number), `metadata.phone_number_id` |

6. Test from a staff member’s own phone. With coexistence, also answer from the WhatsApp Business
   app: the reply appears in the desk as an outgoing message.

Guides: https://developers.facebook.com/docs/whatsapp/cloud-api/guides/set-up-webhooks and
https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users

### Viber

1. **A bot needs a commercial agreement.** Since 5 February 2024, Viber bots “can only be created
   on commercial terms”, through Viber directly or one of its official partners. Viber publishes
   no prices on its developer pages. Its API reports monthly free-message thresholds and billed
   messages, so expect a fee. This spends money: the owner decides.
2. The bot’s token is in the Viber app under More → Settings → Bots → Edit Info → Your app key.
   Set `VIBER_AUTH_TOKEN` on the server and restart it.
3. Register the callback with the bot token, only with the owner’s approval:

   ```bash
   read -s VIBER_AUTH_TOKEN && export VIBER_AUTH_TOKEN   # never put the token in shell history
   curl -sS https://chatapi.viber.com/pa/set_webhook \
     -H "X-Viber-Auth-Token: $VIBER_AUTH_TOKEN" -H 'Content-Type: application/json' \
     -d '{"url":"https://api.example.com/webhooks/viber","send_name":true,"send_photo":false}'
   # → {"status":0,"status_message":"ok",…}
   ```

   Viber immediately calls the URL with a signed `webhook` event. The API answers 200, and the
   Channels dialog shows “Callback verified”. To disconnect, send the same request with `"url":""`.
4. Test from a staff member’s own Viber account: write to the bot.

Guide: https://developers.viber.com/docs/api/rest-bot-api/

## How a webhook is handled

1. **Authenticity first.** Instagram and WhatsApp requests must carry `X-Hub-Signature-256`, an
   HMAC-SHA256 of the raw body with the app secret. Viber requests must carry
   `X-Viber-Content-Signature`, an HMAC-SHA256 with the bot token. The check runs on the raw
   bytes, before parsing. Anything unsigned or wrongly signed gets 403 and appears in access logs. Meta’s
   verification `GET` echoes `hub.challenge` only for the right verify token.
2. **Stored before it is applied.** Each signed payload is stripped of structured locations and
   attachment data that the inbox does not use, then saved (`WebhookDelivery`). Every
   event in it is applied in its own transaction. One bad event is counted and skipped, and the
   rest of the batch is kept. If the body cannot be saved at all, the API answers 503 so the
   provider retries. Once a body is saved, the answer is 200.
3. **No duplicates.** Messages are unique per channel and provider message ID. Identical
   retried bodies are recognised by their SHA-256 hash.
4. **Only Nina’s accounts.** Events for any other Instagram account, WhatsApp Business Account or
   phone number ID are counted and dropped.
5. **Ignored on purpose.** Reactions, read receipts, typing, delivery statuses and similar events
   are acknowledged and not stored as messages.

Operations:

```bash
python manage.py reprocess_webhooks                # re-apply stored bodies with failed events (safe to repeat)
python manage.py purge_webhook_deliveries --days 30   # run daily: drops expired raw bodies; messages stay
python manage.py purge_inbox                          # run daily: deletes conversations NINAS_INBOX_RETENTION_DAYS (365) after their last message
```

## Privacy

* Logs never contain message text, names, phone numbers or provider IDs; a test enforces this.
  The log filter also masks `hub.verify_token` and `hub.challenge` in access-log lines.
* Stored webhook copies (which contain message text) are deleted after 30 days by the purge command,
  including deliveries that still have processing errors. Reprocess failures within that window.
* Conversations are deleted `NINAS_INBOX_RETENTION_DAYS` (365 unless set) after their last
  message, by `purge_inbox`. The privacy page states both periods.
  The Django admin lists deliveries without their content.
* The WhatsApp number is stored only to suggest matching orders.
* Staff inbox endpoints require the desk administrator; responses are `no-store`.

## Local development

```bash
cd services/api && . .venv/bin/activate
python manage.py load_inbox_fixtures            # the prototype's five conversations (fictional people)
python manage.py load_inbox_fixtures --reset    # fresh times, unread again; real conversations untouched
```

The samples go through the same channel adapters as real traffic, addressed to demo account IDs.
The command refuses to run where `ALLOW_DEMO_FIXTURES` is off (staging, production). There, the
API never shows sample rows, so the production inbox starts empty.

`tools/e2e-inbox.mjs` (`npm run e2e:inbox`) checks the inbox in Chrome: list order, filter,
search, read state, the demo reply box (proving nothing reaches the server), drafts surviving
polling, linking and unlinking an order, and the Channels dialog. `tests/test_inbox.py` covers
signatures, the verification handshake, deduplication, batch isolation, account scoping, message
kinds, channel states, access control and log redaction.
