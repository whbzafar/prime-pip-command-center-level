# WhatsApp trade alerts

The alert sender uses Meta's WhatsApp Cloud API and the existing confirmed H1 level-event feed.
It sends only `ACTIVATED` events (with a generated H1 candlestick chart image) and `DEACTIVATED`
events (text only). It never places or manages trades.

## Required Render environment

Set these values on the Render service; never put access tokens in the repository:

- `WHATSAPP_CLOUD_ACCESS_TOKEN` — a long-lived Meta access token with WhatsApp messaging permission.
- `WHATSAPP_PHONE_NUMBER_ID` — the approved WhatsApp Business sender's phone-number ID.
- `WHATSAPP_READY_TEMPLATE` — an approved WhatsApp template with an **image header** and one body
  text parameter (`{{1}}`).
- `WHATSAPP_DEACTIVATED_TEMPLATE` — an approved text-only template with one body text parameter
  (`{{1}}`).
- `WHATSAPP_TEMPLATE_LANGUAGE` — the exact approved language code, such as `en_US`.
- `WHATSAPP_GRAPH_API_VERSION` — optional; defaults to `v27.0`.
- Upstash/Redis must be configured with `UPSTASH_REDIS_REST_URL` and
  `UPSTASH_REDIS_REST_TOKEN`; it provides cross-instance delivery locks and duplicate suppression.

The WhatsApp Business display name (shown to recipients as the sender) must be approved by Meta.
Template category and approval are controlled by Meta. Outbound template messages are required
outside an open customer-service window, and Meta may charge for messages according to the
account's pricing and message category.

## Subscriber consent

Providing a WhatsApp number for account/location purposes does **not** enroll a member in trade
alerts. Each active customer must explicitly enable WhatsApp alerts in Announcements → Trade (or
select the optional checkbox in the location form). Existing numbers are not opted in automatically.
Members can disable alerts in the same control. An international-format number (`+` followed by
country code and number) is required.

Only current `ACTIVE` / `LIFETIME` customer accounts with explicit consent and a valid number are
eligible. Admin, developer, demo, expired, suspended, and non-consenting accounts are excluded.

## Timing and chart

The SBT engine evaluates closed H1 candles and its scheduled scan runs hourly just after the candle
close. Therefore an alert is sent after that confirmed scan, not intrabar or before the H1 setup is
confirmed. Delivery is skipped if an event is more than 15 minutes old when the sender processes it.

The attached PNG is a Prime Pip chart snapshot drawn from the scanner's latest 64 H1 candles, with
the actual entry reference, zone, stop, target, model and setup direction overlaid. It is not a
TradingView-captured screenshot; the message also contains a link that opens TradingView for the
symbol. The image and message identify the chart as educational information and ask recipients to
verify live prices. Market data or WhatsApp delivery can fail; these alerts are not guaranteed and
are not financial advice.

## Message template bodies

Use one body placeholder (`{{1}}`) in each approved template. The ready template must include an
image header; the deactivation template is text-only. The server supplies the full event details as
that parameter. The app does not send anything until the provider, durable store and required
templates are configured.

Official references:

- [WhatsApp message types and customer-service windows](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages)
- [WhatsApp media upload](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media)
- [Getting opt-in](https://developers.facebook.com/documentation/business-messaging/whatsapp/getting-opt-in)
