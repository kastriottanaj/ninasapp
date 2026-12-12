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
  conversation as seen. WhatsApp’s webhook reports only the delivery status of the restaurant’s
  own replies, not their text, so those replies don’t appear.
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

Each channel needs an account that the owner creates or approves (see `owner-checklist.md`).
Pointing a production webhook at the API, or registering the Viber webhook, changes a production
messaging route, so it needs the owner’s explicit approval first.

All values go in the API server’s environment (never in Git, never in an app bundle). Restart the
API after setting them. The callback URLs are on the API’s public HTTPS address, e.g.
`https://api.example.com/webhooks/instagram`.

### Instagram

1. Use an Instagram **professional** account, connected to a Meta developer app with Instagram
   messaging (Instagram API with Instagram Login). Messaging access for other people’s accounts
   needs Meta App Review.
2. In the app’s webhook settings for Instagram, set the callback URL to `/webhooks/instagram` and
   the verify token to the value of `INSTAGRAM_VERIFY_TOKEN`. Subscribe to the **messages** field.
3. Server settings:

   | Variable | Value |
   | --- | --- |
   | `INSTAGRAM_APP_SECRET` | The app secret Meta signs webhooks with |
   | `INSTAGRAM_VERIFY_TOKEN` | A long random string you choose, entered in both places |
   | `INSTAGRAM_ACCOUNT_ID` | The professional account’s ID, as webhooks carry it in `entry[].id` |

Guide: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api/

### WhatsApp

1. A WhatsApp Business Account on the WhatsApp Business Platform (Cloud API), with Nina’s phone
   number registered, connected to the Meta app.
2. In the app’s WhatsApp webhook configuration, set the callback URL to `/webhooks/whatsapp` and
   the verify token to `WHATSAPP_VERIFY_TOKEN`. Subscribe to the **messages** field.
3. Server settings:

   | Variable | Value |
   | --- | --- |
   | `WHATSAPP_APP_SECRET` | The Meta app secret |
   | `WHATSAPP_VERIFY_TOKEN` | A long random string you choose, entered in both places |
   | `WHATSAPP_BUSINESS_ACCOUNT_ID` | The WhatsApp Business Account ID (`entry[].id` in webhooks) |
   | `WHATSAPP_PHONE_NUMBER_ID` | The phone number **ID** (not the number), `metadata.phone_number_id` |

Guide: https://developers.facebook.com/documentation/business-messaging/whatsapp/overview

### Viber

1. An approved Viber bot for Nina’s. Viber’s commercial terms apply.
2. Set `VIBER_AUTH_TOKEN` (the bot’s token) on the server and restart it.
3. Register the callback with the bot token. Do this only with the owner’s approval, because it
   changes where the bot’s messages go:

   ```bash
   read -s VIBER_AUTH_TOKEN && export VIBER_AUTH_TOKEN   # never put the token in shell history
   curl -sS https://chatapi.viber.com/pa/set_webhook \
     -H "X-Viber-Auth-Token: $VIBER_AUTH_TOKEN" -H 'Content-Type: application/json' \
     -d '{"url":"https://api.example.com/webhooks/viber","send_name":true,"send_photo":false}'
   ```

   Viber immediately calls the URL with a signed `webhook` event. The API answers 200, and the
   Channels dialog shows “Callback verified”.

Guide: https://developers.viber.com/docs/api/rest-bot-api/

## How a webhook is handled

1. **Authenticity first.** Instagram and WhatsApp requests must carry `X-Hub-Signature-256`, an
   HMAC-SHA256 of the raw body with the app secret. Viber requests must carry
   `X-Viber-Content-Signature`, an HMAC-SHA256 with the bot token. The check runs on the raw
   bytes, before parsing. Anything unsigned or wrongly signed gets 403 and appears in access logs. Meta’s
   verification `GET` echoes `hub.challenge` only for the right verify token.
2. **Stored before it is applied.** Each signed body is saved (`WebhookDelivery`), then every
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
```

## Privacy

* Logs never contain message text, names, phone numbers or provider IDs; a test enforces this.
  The log filter also masks `hub.verify_token` and `hub.challenge` in access-log lines.
* Raw webhook bodies (which contain message text) are deleted after 30 days by the purge command,
  including deliveries that still have processing errors. Reprocess failures within that window.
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
