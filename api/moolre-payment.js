import crypto from 'node:crypto';
import {
  CREDIT_PACKAGES,
  VALID_CHANNELS,
  normalizeGhanaPhone,
  getMoolreConfig,
  getAuthenticatedSupabase,
  getSupabaseAdmin,
  callMoolreEmbedLink,
  callMoolrePayment,
  signPaymentToken,
  verifyPaymentToken,
  setCors,
} from './_moolre.js';

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  try {
    const { user } = await getAuthenticatedSupabase(req);
    if (!user) {
      return res.status(401).json({ ok: false, message: 'Unauthorized. Please sign in again.' });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = String(body.action || 'create_link');

    // ── ACTION 0: CREATE MOOLRE HOSTED CHECKOUT LINK (/embed/link) ──
    if (action === 'create_link') {
      const packageId = Number(body.packageId);
      const pkg = CREDIT_PACKAGES[packageId];
      if (!pkg) {
        return res.status(400).json({ ok: false, message: 'Invalid token package selected.' });
      }

      const shortRand = crypto.randomBytes(4).toString('hex').toUpperCase();
      const externalRef = `CFP-${Date.now()}-${shortRand}`;
      const amountStr = pkg.price.toFixed(2);
      const payerPhone = normalizeGhanaPhone(body.phone) || 'Moolre Checkout';
      const userEmail =
        user.email && user.email.includes('@') ? user.email : 'payments@flippcord.fun';

      if (supabaseAdmin) {
        const { error: insertErr } = await supabaseAdmin.from('momo_transactions').insert({
          tx_id: externalRef.toLowerCase(),
          external_ref: externalRef,
          provider: 'moolre',
          channel: 'HOSTED',
          momo_phone: payerPhone,
          momo_name: 'Moolre Checkout',
          amount_ghs: pkg.price,
          tokens: pkg.amount,
          package_label: pkg.label,
          user_id: user.id,
          status: 'pending',
        });
        if (insertErr) {
          console.error('Failed to pre-create pending checkout transaction:', insertErr.message);
        }
      }

      const paymentToken = signPaymentToken({
        externalRef,
        userId: user.id,
        packageId: pkg.id,
        channel: 'HOSTED',
        phone: payerPhone,
        amount: pkg.price,
        tokens: pkg.amount,
        label: pkg.label,
        iat: Date.now(),
      });

      const linkResp = await callMoolreEmbedLink({
        amount: amountStr,
        email: userEmail,
        externalref: externalRef,
      });

      const checkoutUrl = linkResp?.data?.authorization_url || '';
      const code = String(linkResp?.code || '').toUpperCase();

      if (checkoutUrl) {
        return res.status(200).json({
          ok: true,
          step: 'checkout_ready',
          checkoutUrl,
          externalRef,
          paymentToken,
          code: code || 'POS09',
        });
      }

      const failMsg = linkResp?.message || 'Could not generate Moolre checkout session. Please try again.';
      const detailedFailMsg = code ? `${failMsg} (${code})` : failMsg;
      const cfg = getMoolreConfig();
      console.error('Moolre embed link failed:', {
        externalRef,
        code,
        status: linkResp?.status,
        message: linkResp?.message,
        configCheck: {
          baseUrl: cfg.baseUrl,
          apiUser: cfg.apiUser,
          accountNumberLast4: cfg.accountNumber.slice(-4),
          accountNumberLen: cfg.accountNumber.length,
          pubKeyLen: cfg.apiPubKey.length,
        },
      });

      if (supabaseAdmin) {
        await supabaseAdmin.rpc('fail_moolre_transaction', {
          p_external_ref: externalRef,
          p_reason: detailedFailMsg,
        });
      }

      return res.status(200).json({
        ok: false,
        step: 'failed',
        externalRef,
        code,
        message: failMsg,
      });
    }

    // ── ACTION 1: INITIATE MOBILE MONEY PROMPT ───────────────────
    if (action === 'initiate') {
      const packageId = Number(body.packageId);
      const pkg = CREDIT_PACKAGES[packageId];
      if (!pkg) {
        return res.status(400).json({ ok: false, message: 'Invalid token package selected.' });
      }

      const channel = String(body.channel || '').trim().toUpperCase();
      if (!VALID_CHANNELS.includes(channel)) {
        return res.status(400).json({ ok: false, message: 'Select a valid network (MTN, Telecel, or AT).' });
      }

      const payer = normalizeGhanaPhone(body.phone);
      if (!payer) {
        return res.status(400).json({
          ok: false,
          message: 'Enter a valid 10-digit Ghana mobile money number (e.g. 0241234567).',
        });
      }

      const shortRand = crypto.randomBytes(4).toString('hex').toUpperCase();
      const externalRef = `CFP-${Date.now()}-${shortRand}`;
      const amountStr = pkg.price.toFixed(2);

      // Persist pending row upfront so background Moolre webhooks can match & credit even if user closes browser
      if (supabaseAdmin) {
        const { error: insertErr } = await supabaseAdmin.from('momo_transactions').insert({
          tx_id: externalRef.toLowerCase(),
          external_ref: externalRef,
          provider: 'moolre',
          channel,
          momo_phone: payer,
          momo_name: `${channel} · Moolre`,
          amount_ghs: pkg.price,
          tokens: pkg.amount,
          package_label: pkg.label,
          user_id: user.id,
          status: 'pending',
        });
        if (insertErr) {
          console.error('Failed to pre-create pending transaction:', insertErr.message);
        }
      }

      const paymentToken = signPaymentToken({
        externalRef,
        userId: user.id,
        packageId: pkg.id,
        channel,
        phone: payer,
        amount: pkg.price,
        tokens: pkg.amount,
        label: pkg.label,
        iat: Date.now(),
      });

      const moolreResp = await callMoolrePayment(
        {
          channel,
          payer,
          amount: amountStr,
          externalref: externalRef,
          reference: `CoinFlip Predictor - ${pkg.amount} Tokens`,
        },
        externalRef
      );

      const code = String(moolreResp.code || '').toUpperCase();

      // Case A: First-time phone requires SMS OTP verification (TP14)
      if (code === 'TP14') {
        return res.status(200).json({
          ok: true,
          step: 'otp_required',
          externalRef,
          paymentToken,
          code,
          message:
            moolreResp.message ||
            'An SMS verification code has been sent to your phone. Enter it below to continue.',
        });
      }

      // Case B: Payment prompt sent to customer's phone (TR099 or status === 1)
      if (code === 'TR099' || Number(moolreResp.status) === 1) {
        return res.status(200).json({
          ok: true,
          step: 'prompt_sent',
          externalRef,
          paymentToken,
          code: code || 'TR099',
          message:
            moolreResp.message ||
            'Payment prompt sent! Check your phone and enter your Mobile Money PIN to approve.',
        });
      }

      const failMsg = moolreResp.message || 'Could not initiate mobile money payment. Please try again.';
      const detailedFailMsg = code ? `${failMsg} (${code})` : failMsg;
      const cfg = getMoolreConfig();
      console.error('Moolre initiate failed:', {
        externalRef,
        channel,
        code,
        status: moolreResp.status,
        message: moolreResp.message,
        configCheck: {
          baseUrl: cfg.baseUrl,
          apiUser: cfg.apiUser,
          accountNumberLast4: cfg.accountNumber.slice(-4),
          accountNumberLen: cfg.accountNumber.length,
          pubKeyLen: cfg.apiPubKey.length,
        },
      });
      if (supabaseAdmin) {
        await supabaseAdmin.rpc('fail_moolre_transaction', {
          p_external_ref: externalRef,
          p_reason: detailedFailMsg,
        });
      }

      return res.status(200).json({
        ok: false,
        step: 'failed',
        externalRef,
        code,
        message: failMsg,
      });
    }

    // ── ACTION 2: VERIFY SMS OTP & TRIGGER PROMPT ────────────────
    if (action === 'verify_otp') {
      const paymentToken = String(body.paymentToken || '').trim();
      const otpCode = String(body.otpCode || '').trim().replace(/\s+/g, '');

      const session = verifyPaymentToken(paymentToken);
      if (!session || session.userId !== user.id) {
        return res.status(400).json({ ok: false, message: 'Payment session expired. Please start again.' });
      }
      if (!otpCode || otpCode.length < 4) {
        return res.status(400).json({ ok: false, message: 'Enter the SMS verification code sent to your phone.' });
      }

      const amountStr = Number(session.amount).toFixed(2);

      const verifyResp = await callMoolrePayment({
        channel: session.channel,
        payer: session.phone,
        amount: amountStr,
        externalref: session.externalRef,
        reference: `CoinFlip Predictor - ${session.tokens} Tokens`,
        otpcode: otpCode,
      });

      const verifyCode = String(verifyResp.code || '').toUpperCase();

      if (verifyCode === 'TR099') {
        return res.status(200).json({
          ok: true,
          step: 'prompt_sent',
          externalRef: session.externalRef,
          paymentToken,
          code: 'TR099',
          message: verifyResp.message || 'Phone verified & payment prompt sent! Check your phone.',
        });
      }

      if (verifyCode === 'TP17' || Number(verifyResp.status) === 1) {
        const triggerResp = await callMoolrePayment(
          {
            channel: session.channel,
            payer: session.phone,
            amount: amountStr,
            externalref: session.externalRef,
            reference: `CoinFlip Predictor - ${session.tokens} Tokens`,
          },
          session.externalRef
        );

        const triggerCode = String(triggerResp.code || '').toUpperCase();

        if (triggerCode === 'TR099' || Number(triggerResp.status) === 1) {
          return res.status(200).json({
            ok: true,
            step: 'prompt_sent',
            externalRef: session.externalRef,
            paymentToken,
            code: triggerCode || 'TR099',
            message:
              triggerResp.message ||
              'Phone verified! Check your phone and enter your MoMo PIN to complete payment.',
          });
        }

        const triggerErr = triggerResp.message || 'Phone verified, but failed to trigger payment prompt.';
        if (supabaseAdmin) {
          await supabaseAdmin.rpc('fail_moolre_transaction', {
            p_external_ref: session.externalRef,
            p_reason: triggerErr,
          });
        }

        return res.status(200).json({
          ok: false,
          step: 'failed',
          externalRef: session.externalRef,
          code: triggerCode,
          message: triggerErr,
        });
      }

      return res.status(200).json({
        ok: false,
        step: 'otp_invalid',
        externalRef: session.externalRef,
        code: verifyCode,
        message: verifyResp.message || 'Invalid verification code. Please check your SMS and try again.',
      });
    }

    return res.status(400).json({ ok: false, message: `Unsupported action: ${action}` });
  } catch (err) {
    console.error('api/moolre-payment error:', err);
    return res.status(500).json({
      ok: false,
      message: err instanceof Error ? err.message : 'Internal payment server error.',
    });
  }
}
