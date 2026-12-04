# Moolre Direct Mobile Money Setup Guide (Vercel Serverless)

Your app uses **Moolre Direct Mobile Money Prompts** (`MTN`, `Telecel`, `AT`) powered by **Vercel Serverless API Routes** (`/api/moolre-payment`, `/api/moolre-status`, `/api/moolre-webhook`), with automatic OTP handling (`TP14` → `TP17` → `TR099`), HMAC-signed payment sessions, live Moolre status verification, and instant token crediting on your existing Supabase database (`hvwurzpmjlsrhxqjbikz`).

---

## Vercel Environment Variables

Set these in **Vercel Project → Settings → Environment Variables** (Production, Preview, Development):

| Variable | Value |
| :--- | :--- |
| `VITE_SUPABASE_URL` | `https://hvwurzpmjlsrhxqjbikz.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase publishable/anon key |
| `MOOLRE_API_USER` | `jellimited` |
| `MOOLRE_API_PUBKEY` | Your Moolre Public API Key |
| `MOOLRE_ACCOUNT_NUMBER` | `10958806073607` |
| `MOOLRE_WALLET_SECRET` | `4e64899a-b568-470e-b83e-454dc7d62a95` |
| `MOOLRE_BASE_URL` | `https://api.moolre.com` |

---

## Moolre Webhook / Callback URL

In your **Moolre Dashboard → Integrate Our APIs → API Information (`redictor ai`)**, set Callback URL to:

```
https://<your-vercel-domain>/api/moolre-webhook
```

---

## How Payments Work

1. User picks a token package in `CheckoutModal`, chooses **MTN / Telecel / AT**, and enters their phone number.
2. `POST /api/moolre-payment` validates the user's Supabase JWT and package price server-side, signs an HMAC `paymentToken`, and calls Moolre `POST /open/transact/payment`.
3. If Moolre returns `TP14` (first-time phone number), the modal prompts for the SMS OTP, verifies it (`TP17`), and triggers the MoMo PIN prompt (`TR099`).
4. While the user approves the prompt on their phone, `CheckoutModal` polls `POST /api/moolre-status` every 4 seconds.
5. Once Moolre confirms `txstatus === 1` and the paid amount matches the package, the server records the transaction as `approved` in `momo_transactions` (preventing double-crediting) and increments `profiles.credits` immediately.
