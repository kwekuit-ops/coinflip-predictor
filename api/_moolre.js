import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

export const CREDIT_PACKAGES = {
  1: { id: 1, amount: 3, price: 50, label: 'Starter' },
  2: { id: 2, amount: 7, price: 100, label: 'Basic' },
  3: { id: 3, amount: 20, price: 250, label: 'Pro' },
  4: { id: 4, amount: 50, price: 500, label: 'Master' },
};

export const VALID_CHANNELS = ['MTN', 'TELECEL', 'AT'];

export function cleanEnv(val, fallback = '') {
  return String(val ?? fallback).trim().replace(/^(['"])(.*)\1$/, '$2').trim();
}

export function getMoolreConfig() {
  const apiUser = cleanEnv(process.env.MOOLRE_API_USER);
  const apiPubKey = cleanEnv(process.env.MOOLRE_API_PUBKEY);
  const apiPrivKey = cleanEnv(process.env.MOOLRE_API_KEY);
  const accountNumber = cleanEnv(process.env.MOOLRE_ACCOUNT_NUMBER);
  const baseUrl = cleanEnv(process.env.MOOLRE_BASE_URL, 'https://api.moolre.com').replace(/\/+$/, '');
  const walletSecret = cleanEnv(process.env.MOOLRE_WALLET_SECRET);

  if (!apiUser || !apiPubKey || !accountNumber) {
    throw new Error(
      'Moolre is not configured on the server. Set MOOLRE_API_USER, MOOLRE_API_PUBKEY, and MOOLRE_ACCOUNT_NUMBER in Vercel Environment Variables.'
    );
  }

  return { apiUser, apiPubKey, apiPrivKey, accountNumber, baseUrl, walletSecret };
}

function getSigningSecret() {
  const { walletSecret, apiPubKey } = getMoolreConfig();
  return walletSecret || apiPubKey;
}

export function signPaymentToken(payload) {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifyPaymentToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.', 2);
  if (!data || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64url');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.iat || Date.now() - parsed.iat > 2 * 60 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function normalizeGhanaPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return digits;
  if (digits.length === 12 && digits.startsWith('233')) return '0' + digits.slice(3);
  if (digits.length === 9 && !digits.startsWith('0')) return '0' + digits;
  return null;
}

export function getSupabaseAdmin() {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceRoleKey) return null;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function getAuthenticatedSupabase(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return { user: null, supabase: null };
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase environment variables (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) are missing.');
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return { user: null, supabase: null };
  }

  return { user, supabase };
}

export async function callMoolrePayment(payload, idempotencyKey) {
  const { apiUser, apiPubKey, accountNumber, baseUrl } = getMoolreConfig();

  const headers = {
    'Content-Type': 'application/json',
    'X-API-USER': apiUser,
    'X-API-PUBKEY': apiPubKey,
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const body = {
    type: 1,
    channel: payload.channel,
    currency: 'GHS',
    payer: payload.payer,
    amount: payload.amount,
    externalref: payload.externalref,
    accountnumber: accountNumber,
  };
  if (payload.reference) body.reference = payload.reference;
  if (payload.otpcode) body.otpcode = payload.otpcode;

  const res = await fetch(`${baseUrl}/open/transact/payment`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Unexpected response from Moolre (${res.status}): ${text.slice(0, 200)}`);
  }
}

export async function callMoolreEmbedLink(payload) {
  const { apiUser, apiPubKey, accountNumber, baseUrl } = getMoolreConfig();

  const res = await fetch(`${baseUrl}/embed/link`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-USER': apiUser,
      'X-API-PUBKEY': apiPubKey,
    },
    body: JSON.stringify({
      type: 1,
      amount: payload.amount,
      currency: 'GHS',
      accountnumber: accountNumber,
      email: payload.email || 'payments@flippcord.fun',
      externalref: payload.externalref,
      reusable: '0',
    }),
  });

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Unexpected checkout link response from Moolre (${res.status}): ${text.slice(0, 200)}`);
  }
}

export async function callMoolreStatus(id, idtype = 1) {
  const { apiUser, apiPubKey, accountNumber, baseUrl } = getMoolreConfig();

  const res = await fetch(`${baseUrl}/open/transact/status`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-USER': apiUser,
      'X-API-PUBKEY': apiPubKey,
    },
    body: JSON.stringify({
      type: 1,
      idtype,
      id,
      accountnumber: accountNumber,
    }),
  });

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Unexpected status response from Moolre (${res.status}): ${text.slice(0, 200)}`);
  }
}

export async function callMoolreAccountTransactions(limit = 25) {
  const { apiUser, apiPrivKey, accountNumber, baseUrl } = getMoolreConfig();
  if (!apiPrivKey) return null;

  const res = await fetch(`${baseUrl}/open/account/status`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-USER': apiUser,
      'X-API-KEY': apiPrivKey,
    },
    body: JSON.stringify({
      type: 2,
      accountnumber: accountNumber,
      limit: String(limit),
    }),
  });

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const ALLOWED_ORIGINS = new Set([
  'https://www.flippcord.fun',
  'https://flippcord.fun',
  'https://www.predictacord.com',
  'https://predictacord.com',
  'https://www.flipcord.com',
  'https://flipcord.com',
  'https://probability-sim-app.vercel.app',
]);

export function setCors(req, res) {
  const origin = req?.headers?.origin || '';
  if (
    ALLOWED_ORIGINS.has(origin) ||
    /^https?:\/\/localhost(:\d+)?$/.test(origin) ||
    /^https:\/\/coinflip-predictor-[a-z0-9-]+\.vercel\.app$/.test(origin)
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
}
