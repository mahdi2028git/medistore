# Storefront customer SMS sign-in
The email/password customer flow, staff sign-in and Planning routes are unchanged. SMS UI is hidden by default. Existing customers should first sign in normally and add their Iranian mobile from the account page, which requires the current password and the SMS code. No user is linked by name, contact address, or a guessed number. A new customer may register with a verified mobile without supplying an email.
 
Production configuration, using encrypted Worker settings:
- `SMSIR_API_KEY`: new private key generated in the provider panel; never committed, logged, copied to frontend configuration, or reused from a key shared in chat.
- `SMSIR_OTP_PEPPER`: separate random 32-byte value, encoded as 64 hexadecimal characters.
- `SMSIR_TEMPLATE_ID`: ID of the approved verification template.
- `SMSIR_CODE_PARAMETER`: exact parameter name in that template, without surrounding # signs.
- `MEDITOOS_SMS_ENABLED`: set to `1` only after D1 migrations and the above settings. Delete it or set it to `0` to hide the UI and reject both SMS endpoints without affecting email login.

Test on a designated account and a number you control before enabling for all customers. Do not copy real SMS codes or provider response bodies into logs. Automated tests use a stub provider; they do not send SMS or spend credit. Requests use the existing server-side storefront session after validation, not a second staff session. SMS code digests expire after five minutes and are single-use with limited attempts and resend quotas.

### Provider outage diagnostics
SMS send failures retain the same public error and OTP safeguards. Internal diagnostics record only fixed category, HTTP status, numeric provider status and hourly aggregate count (seven-day retention), never recipient, code, API key, raw response message, request identifier or template values. SMS success requires provider status 1 and positive integer receipt.
The existing admin-only POST /api/admin/sms-provider-check checks the fixed read-only GET https://api.sms.ir/v1/credit, with existing admin authentication and same-origin check. It reports only positive/empty/unknown, not the credit amount.
When a signed-in admin is unavailable, an operator may temporarily arm the server-only MEDITOOS_SMS_CREDIT_PROBE_ID with a new opaque 16–80 character alphanumeric/underscore/hyphen label. The next ordinary SMS status check atomically claims that label before the single bounded GET; no public response change, no SMS, no caller input. The private sms_credit_probes row records category, HTTP/provider codes and credit category only. A timeout/failure remains a completed probe and no duplicate GET occurs for the same label. Remove the flag after the result; never send test OTP to an unknown number. Use the official provider panel to verify template approval and exact parameter if the credential/credit probe succeeds but verify delivery remains rejected.
