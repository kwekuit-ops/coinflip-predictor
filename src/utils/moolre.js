import { supabase } from '../config/supabase';

export const MOOLRE_NETWORKS = [
  {
    id: 'MTN',
    name: 'MTN MoMo',
    short: 'MTN',
    prefixes: ['024', '025', '053', '054', '055', '059'],
    dialHint: '*170# → Option 6 (My Wallet) → Option 3 (My Approvals)',
    activeClass: 'bg-yellow-500/15 border-yellow-400/60 text-yellow-300 ring-1 ring-yellow-400/30',
    dotClass: 'bg-yellow-400',
  },
  {
    id: 'TELECEL',
    name: 'Telecel Cash',
    short: 'Telecel',
    prefixes: ['020', '050'],
    dialHint: '*110# → Approvals to authorize the payment',
    activeClass: 'bg-red-500/15 border-red-400/60 text-red-300 ring-1 ring-red-400/30',
    dotClass: 'bg-red-500',
  },
  {
    id: 'AT',
    name: 'AT Money',
    short: 'AT',
    prefixes: ['026', '027', '056', '057'],
    dialHint: '*110# → Approvals to authorize the payment',
    activeClass: 'bg-blue-500/15 border-blue-400/60 text-blue-300 ring-1 ring-blue-400/30',
    dotClass: 'bg-blue-400',
  },
];

/**
 * Normalizes a Ghana phone number to the 10-digit local format (0XXXXXXXXX).
 * Returns null if invalid.
 */
export function normalizeGhanaPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) return digits;
  if (digits.length === 12 && digits.startsWith('233')) return '0' + digits.slice(3);
  if (digits.length === 9 && !digits.startsWith('0')) return '0' + digits;
  return null;
}

/**
 * Detects MTN / TELECEL / AT from the leading 3 digits of a Ghana phone number.
 */
export function detectNetworkFromPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  let local = digits;
  if (digits.startsWith('233') && digits.length >= 5) {
    local = '0' + digits.slice(3);
  }
  if (local.length < 3) return null;
  const prefix = local.slice(0, 3);
  const match = MOOLRE_NETWORKS.find((net) => net.prefixes.includes(prefix));
  return match ? match.id : null;
}

export function getNetworkMeta(channelId) {
  return MOOLRE_NETWORKS.find((n) => n.id === channelId) || MOOLRE_NETWORKS[0];
}

async function getAccessToken() {
  if (!supabase) {
    throw new Error('Authentication service is not configured.');
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return session.access_token;
}

async function postMoolreApi(endpoint, payload, fallbackError) {
  const token = await getAccessToken();

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(fallbackError);
  }

  if (!res.ok) {
    throw new Error(data?.message || fallbackError);
  }

  return data;
}

/**
 * Creates a dynamic Moolre Hosted Checkout URL (/embed/link) via Vercel Serverless API.
 */
export async function createMoolreCheckoutLink({ packageId, phone } = {}) {
  return postMoolreApi(
    '/api/moolre-payment',
    {
      action: 'create_link',
      packageId,
      phone,
    },
    'Could not connect to the Moolre checkout server. Please try again.'
  );
}

/**
 * Starts a Moolre Direct Mobile Money payment via Vercel Serverless API (/api/moolre-payment).
 */
export async function initiateMoolrePayment({ packageId, channel, phone }) {
  return postMoolreApi(
    '/api/moolre-payment',
    {
      action: 'initiate',
      packageId,
      channel,
      phone,
    },
    'Could not connect to the Moolre payment server. Please try again.'
  );
}

/**
 * Submits the SMS OTP for first-time Moolre payers and triggers the MoMo prompt.
 */
export async function verifyMoolreOtp({ paymentToken, otpCode }) {
  return postMoolreApi(
    '/api/moolre-payment',
    {
      action: 'verify_otp',
      paymentToken,
      otpCode,
    },
    'Could not verify SMS code. Please try again.'
  );
}

/**
 * Checks the live payment status with Moolre and credits tokens automatically when confirmed.
 */
export async function checkMoolrePaymentStatus(paymentToken) {
  return postMoolreApi(
    '/api/moolre-status',
    { paymentToken },
    'Could not check payment status right now.'
  );
}

/**
 * Manually verifies a Moolre Transaction ID / MoMo Reference and auto-credits tokens when confirmed.
 */
export async function verifyManualMoolreTransaction({ paymentToken, packageId, manualTxId }) {
  return postMoolreApi(
    '/api/moolre-status',
    { paymentToken, packageId, manualTxId },
    'Could not verify Transaction ID right now. Please try again.'
  );
}
