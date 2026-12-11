# Moolre Payment Setup Guide (Vercel Serverless)

Your app uses **Moolre Hosted Checkout** (`/embed/link`) with automatic live polling, background webhook crediting, and **Manual Transaction ID** fallback powered by **Vercel Serverless API Routes** (`/api/moolre-payment`, `/api/moolre-status`, `/api/moolre-webhook`), backed by atomic RPCs on Supabase.

> **Security Note:** Never commit real API keys, account numbers, service role keys, or webhook secrets into this file or git. Configure all secrets strictly in **Vercel Project → Settings → Environment Variables**.

---

## Vercel Environment Variables

Set these in **Vercel Project → Settings → Environment Variables** (Production, Preview, Development):

| Variable | Description |
| :--- | :--- |
| `VITE_SUPABASE_URL` | Your Supabase project URL (`https://<project-ref>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase publishable/anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Your Supabase service role key (server-only, never prefix with `VITE_`) |
| `MOOLRE_API_USER` | Your Moolre API username |
| `MOOLRE_API_PUBKEY` | Your Moolre Public API Key |
| `MOOLRE_API_KEY` | *(Optional)* Your Moolre Private API Key (enables recent-transaction fallback lookup) |
| `MOOLRE_ACCOUNT_NUMBER` | Your Moolre merchant account number |
| `MOOLRE_WALLET_SECRET` | Your Moolre webhook callback secret (used for HMAC verification — rotate immediately if ever exposed) |
| `MOOLRE_BASE_URL` | `https://api.moolre.com` |

---

## Moolre Webhook / Callback URL

In your **Moolre Dashboard → Integrate Our APIs → API Information**, set the Callback URL to:

```
https://<your-production-domain>/api/moolre-webhook
```

---

## How Payments Work

1. User picks a token package in `CheckoutModal`.
2. `POST /api/moolre-payment` (`action: "create_link"`) verifies the user's Supabase JWT and package price server-side, creates a `pending` row in `momo_transactions`, signs an HMAC `paymentToken`, and calls Moolre `POST /embed/link`.
3. `CheckoutModal` renders the Moolre Hosted Checkout iframe and polls `POST /api/moolre-status` automatically every 3.5 seconds while Moolre's background webhook (`/api/moolre-webhook`) also listens for completion.
4. If the user already paid and wants instant verification, they can click **Manual ID** and paste their Moolre Transaction ID or MoMo reference.
5. Once Moolre confirms `txstatus === 1` and the paid amount covers the package price, `credit_moolre_transaction` atomically marks the row `approved` (with a unique index on `moolre_transaction_id` preventing double-crediting) and increments `profiles.credits`.
