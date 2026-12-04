import crypto from 'node:crypto';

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

    const walletSecret = (process.env.MOOLRE_WALLET_SECRET || '').trim();
    const sigHeader = req.headers['x-moolre-signature'];
    const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};

    if (walletSecret) {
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
    }

    console.log('Moolre webhook received:', {
      event: payload.event || req.headers['x-moolre-event'] || payload.code,
      code: payload.code,
      externalref: data.externalref,
      txstatus: data.txstatus,
      transactionid: data.transactionid,
    });

    return res.status(200).json({ ok: true, received: true });
  } catch (err) {
    console.error('api/moolre-webhook error:', err);
    return res.status(500).json({ ok: false, message: 'Internal error' });
  }
}
