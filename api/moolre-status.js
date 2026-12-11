import {
  CREDIT_PACKAGES,
  getAuthenticatedSupabase,
  getSupabaseAdmin,
  callMoolreStatus,
  callMoolreAccountTransactions,
  verifyPaymentToken,
  setCors,
} from './_moolre.js';

function parsePaidAmount(data) {
  const raw = data?.amount !== undefined ? data.amount : data?.value;
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  return Number.isNaN(num) ? null : num;
}

async function findExistingApprovedOrPending(supabaseAdmin, { cleanTxId, moolreTxId, moolreExtRef }) {
  const checks = [];
  if (cleanTxId) {
    checks.push(
      supabaseAdmin
        .from('momo_transactions')
        .select('id, user_id, status, tokens, external_ref, moolre_transaction_id')
        .eq('tx_id', cleanTxId.toLowerCase())
        .maybeSingle()
    );
    checks.push(
      supabaseAdmin
        .from('momo_transactions')
        .select('id, user_id, status, tokens, external_ref, moolre_transaction_id')
        .eq('moolre_transaction_id', cleanTxId)
        .maybeSingle()
    );
  }
  if (moolreTxId && moolreTxId !== cleanTxId) {
    checks.push(
      supabaseAdmin
        .from('momo_transactions')
        .select('id, user_id, status, tokens, external_ref, moolre_transaction_id')
        .eq('moolre_transaction_id', moolreTxId)
        .maybeSingle()
    );
  }
  if (moolreExtRef) {
    checks.push(
      supabaseAdmin
        .from('momo_transactions')
        .select('id, user_id, status, tokens, external_ref, moolre_transaction_id')
        .eq('external_ref', moolreExtRef)
        .maybeSingle()
    );
  }

  const results = await Promise.all(checks);
  const rows = results.map((r) => r.data).filter(Boolean);
  const approved = rows.find((r) => r.status === 'approved') || null;
  const pending = rows.find((r) => r.status === 'pending') || null;
  return { approved, pending, rows };
}

async function handleManualVerification({ res, user, supabaseAdmin, body }) {
  const cleanTxId = String(body.manualTxId || '').trim();
  if (cleanTxId.length < 4) {
    return res.status(400).json({
      ok: false,
      message: 'Enter a valid Transaction ID or MoMo Reference (at least 4 characters).',
    });
  }

  if (!supabaseAdmin) {
    return res.status(500).json({
      ok: false,
      message: 'Server payment processor is missing SUPABASE_SERVICE_ROLE_KEY.',
    });
  }

  // Resolve package expectations from verified paymentToken or packageId
  const paymentToken = String(body.paymentToken || '').trim();
  const session = paymentToken ? verifyPaymentToken(paymentToken) : null;
  const validSession = session && session.userId === user.id ? session : null;

  let pkgMeta;
  if (validSession) {
    pkgMeta = {
      amount: Number(validSession.amount),
      tokens: Number(validSession.tokens),
      label: validSession.label,
      sessionExternalRef: validSession.externalRef,
    };
  } else {
    const pkg = CREDIT_PACKAGES[Number(body.packageId)];
    if (!pkg) {
      return res.status(400).json({ ok: false, message: 'Invalid token package selected.' });
    }
    pkgMeta = {
      amount: pkg.price,
      tokens: pkg.amount,
      label: pkg.label,
      sessionExternalRef: null,
    };
  }

  // Fast replay check before calling Moolre
  const preCheck = await findExistingApprovedOrPending(supabaseAdmin, { cleanTxId });
  if (preCheck.approved) {
    if (
      preCheck.approved.user_id === user.id &&
      pkgMeta.sessionExternalRef &&
      preCheck.approved.external_ref === pkgMeta.sessionExternalRef
    ) {
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('credits')
        .eq('id', user.id)
        .single();
      return res.status(200).json({
        ok: true,
        txStatus: 'approved',
        alreadyCredited: true,
        externalRef: preCheck.approved.external_ref,
        tokens: preCheck.approved.tokens || pkgMeta.tokens,
        credits: profile?.credits ?? 0,
        moolreTransactionId: preCheck.approved.moolre_transaction_id || cleanTxId,
      });
    }
    return res.status(200).json({
      ok: true,
      txStatus: 'duplicate',
      message: 'This Transaction ID has already been credited.',
    });
  }

  // 1. Check Moolre with idtype = 2 (Moolre transaction ID)
  let matchedData = null;
  const respById = await callMoolreStatus(cleanTxId, 2);
  const respCode = String(respById?.code || '').toUpperCase();
  if (respCode.startsWith('AIN')) {
    return res.status(200).json({
      ok: true,
      txStatus: 'failed',
      message: `${respById?.message || 'Authentication Error'} (${respCode})`,
    });
  }
  const d1 = respById?.data && !Array.isArray(respById.data) ? respById.data : null;
  if (d1 && Number(d1.txstatus) === 1) {
    matchedData = d1;
  }

  // 2. Fallback: Check Moolre with idtype = 1 (external reference)
  if (!matchedData) {
    const respByRef = await callMoolreStatus(cleanTxId, 1);
    const d2 = respByRef?.data && !Array.isArray(respByRef.data) ? respByRef.data : null;
    if (d2 && Number(d2.txstatus) === 1) {
      matchedData = d2;
    }
  }

  // 3. Optional server-side fallback: recent account transactions (only when MOOLRE_API_KEY is configured)
  if (!matchedData) {
    const accResp = await callMoolreAccountTransactions(25);
    const txList = Array.isArray(accResp?.data?.transactions) ? accResp.data.transactions : [];
    const found = txList.find(
      (t) =>
        Number(t.txstatus) === 1 &&
        (String(t.transactionid || '') === cleanTxId ||
          String(t.externalref || '') === cleanTxId ||
          (t.thirdpartyref && String(t.thirdpartyref) === cleanTxId))
    );
    if (found) matchedData = found;
  }

  if (!matchedData) {
    return res.status(200).json({
      ok: true,
      txStatus: 'not_found',
      message:
        'Transaction ID not found or not yet completed. Please double-check the ID from your SMS/receipt and try again.',
    });
  }

  const paidAmount = parsePaidAmount(matchedData);
  if (paidAmount !== null && paidAmount < pkgMeta.amount) {
    return res.status(200).json({
      ok: true,
      txStatus: 'failed',
      message: `Underpayment detected: Paid ₵${paidAmount}, but the ${pkgMeta.label} pack (${pkgMeta.tokens} tokens) costs ₵${pkgMeta.amount}.`,
    });
  }

  const moolreTxId = matchedData.transactionid ? String(matchedData.transactionid) : cleanTxId;
  const moolreExtRef = matchedData.externalref ? String(matchedData.externalref).trim() : '';
  const payerPhone = matchedData.payer ? String(matchedData.payer) : 'Moolre Verified';

  // Replay & ownership check against Moolre's canonical transactionid & externalref
  const postCheck = await findExistingApprovedOrPending(supabaseAdmin, {
    cleanTxId,
    moolreTxId,
    moolreExtRef,
  });

  if (postCheck.approved) {
    if (
      postCheck.approved.user_id === user.id &&
      pkgMeta.sessionExternalRef &&
      postCheck.approved.external_ref === pkgMeta.sessionExternalRef
    ) {
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('credits')
        .eq('id', user.id)
        .single();
      return res.status(200).json({
        ok: true,
        txStatus: 'approved',
        alreadyCredited: true,
        externalRef: postCheck.approved.external_ref,
        tokens: postCheck.approved.tokens || pkgMeta.tokens,
        credits: profile?.credits ?? 0,
        moolreTransactionId: postCheck.approved.moolre_transaction_id || moolreTxId,
      });
    }
    return res.status(200).json({
      ok: true,
      txStatus: 'duplicate',
      message: 'This payment has already been credited.',
    });
  }

  // Block cross-account hijacking: never allow claiming another user's pending/existing transaction
  const otherUserTx = postCheck.rows.find((r) => r.user_id && r.user_id !== user.id);
  if (otherUserTx) {
    return res.status(200).json({
      ok: true,
      txStatus: 'failed',
      message: 'This Transaction ID belongs to a different FlipCord account.',
    });
  }

  // Decide which pending row to credit atomically
  let targetExternalRef;
  if (postCheck.pending && postCheck.pending.user_id === user.id && postCheck.pending.external_ref) {
    targetExternalRef = postCheck.pending.external_ref;
  } else {
    targetExternalRef = moolreExtRef || cleanTxId;
    const { error: insertErr } = await supabaseAdmin.from('momo_transactions').insert({
      tx_id: targetExternalRef.toLowerCase(),
      external_ref: targetExternalRef,
      moolre_transaction_id: moolreTxId,
      provider: 'moolre',
      channel: 'MANUAL_VERIFY',
      momo_phone: payerPhone,
      momo_name: 'Moolre Verified',
      amount_ghs: pkgMeta.amount,
      tokens: pkgMeta.tokens,
      package_label: pkgMeta.label,
      user_id: user.id,
      status: 'pending',
    });

    if (insertErr) {
      if (insertErr.code === '23505') {
        // Concurrent request already created/claimed this transaction
        return res.status(200).json({
          ok: true,
          txStatus: 'duplicate',
          message: 'This payment is already being processed or has been credited.',
        });
      }
      throw new Error('Could not record verified payment: ' + insertErr.message);
    }
  }

  const { data: creditRes, error: rpcErr } = await supabaseAdmin.rpc('credit_moolre_transaction', {
    p_external_ref: targetExternalRef,
    p_moolre_tx_id: moolreTxId,
    p_paid_amount: paidAmount,
  });

  if (rpcErr) {
    if (rpcErr.code === '23505') {
      return res.status(200).json({
        ok: true,
        txStatus: 'duplicate',
        message: 'This payment has already been credited.',
      });
    }
    throw new Error('Payment confirmed, but crediting failed: ' + rpcErr.message);
  }

  if (creditRes?.underpaid) {
    return res.status(200).json({
      ok: true,
      txStatus: 'failed',
      externalRef: targetExternalRef,
      message: 'Paid amount was less than the selected package price.',
    });
  }

  return res.status(200).json({
    ok: true,
    txStatus: 'approved',
    externalRef: targetExternalRef,
    tokens: creditRes?.tokens ?? pkgMeta.tokens,
    credits: creditRes?.credits ?? 0,
    moolreTransactionId: moolreTxId,
  });
}

export default async function handler(req, res) {
  setCors(req, res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  try {
    const { user, supabase } = await getAuthenticatedSupabase(req);
    if (!user || !supabase) {
      return res.status(401).json({ ok: false, message: 'Unauthorized. Please sign in again.' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const supabaseAdmin = getSupabaseAdmin();

    // ── MODE B: MANUAL TRANSACTION ID VERIFICATION ───────────────
    if (body.manualTxId) {
      return await handleManualVerification({ res, user, supabaseAdmin, body });
    }

    // ── MODE A: SESSION POLLING BY SIGNED PAYMENT TOKEN ──────────
    const paymentToken = String(body.paymentToken || '').trim();
    const session = verifyPaymentToken(paymentToken);

    if (!session || session.userId !== user.id) {
      return res.status(400).json({ ok: false, message: 'Invalid or expired payment session.' });
    }

    const { externalRef, phone, channel, amount, tokens, label } = session;
    const txKey = externalRef.toLowerCase();
    const db = supabaseAdmin || supabase;

    // 1. Fast path: webhook already approved or failed this transaction in the background
    const { data: existingTx } = await db
      .from('momo_transactions')
      .select('id, status, tokens, failure_reason, moolre_transaction_id')
      .eq('tx_id', txKey)
      .maybeSingle();

    if (existingTx && existingTx.status === 'approved') {
      const { data: profile } = await db
        .from('profiles')
        .select('credits')
        .eq('id', user.id)
        .single();

      return res.status(200).json({
        ok: true,
        txStatus: 'approved',
        alreadyCredited: true,
        externalRef,
        tokens: existingTx.tokens || tokens,
        credits: profile?.credits ?? 0,
        moolreTransactionId: existingTx.moolre_transaction_id || null,
      });
    }

    if (existingTx && (existingTx.status === 'failed' || existingTx.status === 'rejected')) {
      return res.status(200).json({
        ok: true,
        txStatus: 'failed',
        externalRef,
        message: existingTx.failure_reason || 'Payment failed or was declined.',
      });
    }

    // 2. Ask Moolre Payment Status API directly
    const statusResp = await callMoolreStatus(externalRef, 1);
    const data = statusResp?.data && !Array.isArray(statusResp.data) ? statusResp.data : {};
    const txStatusNum = data.txstatus !== undefined ? Number(data.txstatus) : 0;

    // txstatus === 1 -> Moolre confirmed payment succeeded!
    if (txStatusNum === 1) {
      const paidAmount = parsePaidAmount(data);
      if (paidAmount !== null && paidAmount < Number(amount)) {
        return res.status(200).json({
          ok: true,
          txStatus: 'failed',
          externalRef,
          message: `Paid amount (₵${paidAmount}) is less than package price (₵${amount}).`,
        });
      }

      const moolreTxId = data.transactionid ? String(data.transactionid) : null;

      if (!supabaseAdmin) {
        return res.status(500).json({
          ok: false,
          message: 'Server payment processor is missing SUPABASE_SERVICE_ROLE_KEY.',
        });
      }

      // Ensure the pending row exists before atomic RPC
      if (!existingTx) {
        await supabaseAdmin.from('momo_transactions').insert({
          tx_id: txKey,
          external_ref: externalRef,
          provider: 'moolre',
          channel,
          momo_phone: data.payer || phone,
          momo_name: `${channel} · Moolre`,
          amount_ghs: amount,
          tokens,
          package_label: label,
          user_id: user.id,
          status: 'pending',
        });
      } else if (data.payer) {
        await supabaseAdmin
          .from('momo_transactions')
          .update({ momo_phone: String(data.payer) })
          .eq('tx_id', txKey)
          .eq('status', 'pending');
      }

      const { data: creditRes, error: rpcErr } = await supabaseAdmin.rpc(
        'credit_moolre_transaction',
        {
          p_external_ref: externalRef,
          p_moolre_tx_id: moolreTxId,
          p_paid_amount: paidAmount,
        }
      );

      if (rpcErr) {
        throw new Error('Payment confirmed, but crediting failed: ' + rpcErr.message);
      }

      if (creditRes?.underpaid) {
        return res.status(200).json({
          ok: true,
          txStatus: 'failed',
          externalRef,
          message: 'Paid amount was less than the selected package price.',
        });
      }

      return res.status(200).json({
        ok: true,
        txStatus: 'approved',
        externalRef,
        tokens: creditRes?.tokens ?? tokens,
        credits: creditRes?.credits ?? 0,
        moolreTransactionId: moolreTxId,
      });
    }

    // txstatus === 2 -> Declined / Failed
    if (txStatusNum === 2) {
      const failMsg = statusResp.message || 'Payment failed or was declined on your phone.';
      if (supabaseAdmin) {
        await supabaseAdmin.rpc('fail_moolre_transaction', {
          p_external_ref: externalRef,
          p_reason: failMsg,
        });
      }
      return res.status(200).json({
        ok: true,
        txStatus: 'failed',
        externalRef,
        message: failMsg,
      });
    }

    return res.status(200).json({
      ok: true,
      txStatus: 'pending',
      externalRef,
      message: 'Waiting for payment confirmation…',
    });
  } catch (err) {
    console.error('api/moolre-status error:', err);
    return res.status(500).json({
      ok: false,
      message: err instanceof Error ? err.message : 'Status check error.',
    });
  }
}
