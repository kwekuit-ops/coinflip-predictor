import crypto from 'node:crypto';
import { cleanEnv, getSupabaseAdmin } from './_moolre.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

const TOLERANCE_SECONDS = 300;

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function verifyMoolreSignature(rawBody, headerValue, secret) {
  if (!headerValue) return false;

  let timestampStr = '';
  const signatures = [];
  for (const part of String(headerValue).split(',')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === 't') timestampStr = v;
    if (k === 'v1' && v) signatures.push(v);
  }

  const ts = Number(timestampStr);
  if (!timestampStr || !Number.isInteger(ts) || signatures.length === 0) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > TOLERANCE_SECONDS) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestampStr}.${rawBody}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  return signatures.some((sig) => {
    const sigBuf = Buffer.from(sig, 'utf8');
    return expectedBuf.length === sigBuf.length && crypto.timingSafeEqual(expectedBuf, sigBuf);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  try {
    const rawBody = await readRawBody(req);
    let payload;
    try {
      payload = JSON.parse(rawBody || '{}');
    } catch {
      return res.status(400).json({ ok: false, message: 'Invalid JSON' });
    }

    const walletSecret = cleanEnv(process.env.MOOLRE_WALLET_SECRET);
    if (!walletSecret) {
      console.error('MOOLRE_WALLET_SECRET is not configured — rejecting webhook (fail-closed)');
      return res.status(500).json({ ok: false, message: 'Webhook verification not configured' });
    }

    const sigHeader = req.headers['x-moolre-signature'];
    const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};

    let verified = false;
    if (sigHeader) {
      verified = verifyMoolreSignature(rawBody, sigHeader, walletSecret);
    } else if (typeof data.secret === 'string' && data.secret.length > 0) {
      const a = Buffer.from(data.secret, 'utf8');
      const b = Buffer.from(walletSecret, 'utf8');
      verified = a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    if (!verified) {
      console.warn('Rejected Moolre webhook: invalid signature/secret');
      return res.status(401).json({ ok: false, message: 'Invalid signature' });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const eventId = typeof payload.event_id === 'string' ? payload.event_id : null;
    const eventType = String(payload.event || req.headers['x-moolre-event'] || payload.code || '');
    const externalRef = String(data.externalref || '').trim();

    // Deduplicate webhook retries
    if (supabaseAdmin && eventId) {
      const { error: dedupeErr } = await supabaseAdmin.from('moolre_webhook_events').insert({
        event_id: eventId,
        event_type: eventType,
        external_ref: externalRef || null,
        payload,
      });

      if (dedupeErr && dedupeErr.code === '23505') {
        return res.status(200).json({ ok: true, duplicate: true });
      }
    }

    if (!externalRef || !supabaseAdmin) {
      return res.status(200).json({ ok: true, received: true });
    }

    const code = String(payload.code || '').toUpperCase();
    const txStatus = data.txstatus !== undefined ? Number(data.txstatus) : null;
    const isSuccess = code === 'P01' || eventType === 'payment.succeeded' || txStatus === 1;
    const isFailure = code === 'P02' || eventType === 'payment.failed' || txStatus === 2;

    if (isSuccess) {
      const moolreTxId = data.transactionid ? String(data.transactionid) : null;
      const paidAmount = data.amount !== undefined && !Number.isNaN(Number(data.amount))
        ? Number(data.amount)
        : null;
      const { data: creditRes, error: rpcErr } = await supabaseAdmin.rpc(
        'credit_moolre_transaction',
        {
          p_external_ref: externalRef,
          p_moolre_tx_id: moolreTxId,
          p_paid_amount: paidAmount,
        }
      );

      if (rpcErr) {
        console.error('Webhook credit_moolre_transaction error:', rpcErr.message);
        return res.status(500).json({ ok: false, message: 'Processing error' });
      }

      return res.status(200).json({ ok: true, action: 'credited', result: creditRes });
    }

    if (isFailure) {
      const reason = String(payload.message || 'Payment failed or declined.');
      await supabaseAdmin.rpc('fail_moolre_transaction', {
        p_external_ref: externalRef,
        p_reason: reason,
      });
      return res.status(200).json({ ok: true, action: 'marked_failed' });
    }

    return res.status(200).json({ ok: true, ignored: 'Unhandled event state' });
  } catch (err) {
    console.error('api/moolre-webhook error:', err);
    return res.status(500).json({ ok: false, message: 'Internal error' });
  }
}
