# Bot protection (Cloudflare Turnstile)

Off by default. Nothing changes until `TURNSTILE_SECRET_KEY` is set on the backend.

## Setting it up
1. Cloudflare dashboard > Turnstile > Add widget. Hostnames: `maamaramarket.com`, `www.maamaramarket.com`
   (add `localhost` for the mobile apps, which run the check from a local origin).
   Mode: Managed. Copy the **Site key** and the **Secret key**.
2. Backend: add to the production `.env` (`backend/project01/.env`) `TURNSTILE_SECRET_KEY=<secret>`,
   then recreate the backend containers (`docker compose up -d --build backend`).
3. Web: put `VITE_TURNSTILE_SITE_KEY=<site key>` in the `.env` beside `docker-compose.yml` and rebuild the frontend image.
4. Apps: add a GitHub repository variable `TURNSTILE_SITE_KEY` (the site key) and rebuild the APK/iOS.
5. Development: use Cloudflare's test keys (site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`
   always pass; `2x...` always fail) or leave both empty.

Rotate the secret in Cloudflare if it is ever exposed.

## What is protected
| Action | Turnstile action | Extra limit |
|---|---|---|
| Sign-up `/api/register/` | `signup` | 10 / 10 min per IP |
| Resend OTP (customer + vendor) | `resend_otp` | 5 / 10 min per IP (customer) |
| Password reset request | `password_reset` | 5 / hour |
| Account deletion request (web) | `account_deletion` | 5 per window per IP |
| Support ticket (POST) | `support` | |
| Newsletter subscribe | `newsletter` | |
| Careers application | `careers` | |
| Vendor application | `vendor_application` | |
| M-Pesa STK push | `mpesa_stk` | 4 prompts / 10 min per phone (last 9 digits, all accounts) + `orders` 20/hour |
| Login | `login`, only after 3 failures / 15 min (per email and per IP) | 10 / min per IP |

Per-method DRF throttles (GET is never limited): messages 30/min, reviews 10/hour, uploads 30/hour,
orders/checkout 20/hour, reports 20/hour, blog comments 20/hour. Tune in `REST_FRAMEWORK.DEFAULT_THROTTLE_RATES`.

## Deliberately NOT challenged
Payment callbacks and webhooks (their servers cannot solve a challenge): M-Pesa STK/payout callbacks use a secret
token in the URL, the PayPal webhook verifies PayPal's signature, the carrier webhook needs its shared secret.
Also not challenged: Google/Apple sign-in, browsing and search, PayPal order creation.

## Notes
* Tokens are single use and bound to an action; the server rejects a token issued for a different action.
* Client IP uses `CF-Connecting-IP` first. That header is only trustworthy once ALL traffic goes through Cloudflare
  (orange cloud + firewall the origin to Cloudflare IPs). Until then it can be forged, so treat IP limits as a speed bump.
* Responses when a check is needed: HTTP 403 `{captcha_required: true, code, action}`; Cloudflare unreachable: 503.
