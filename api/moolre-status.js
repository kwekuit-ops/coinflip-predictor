import {
  getAuthenticatedSupabase,
  getSupabaseAdmin,
  callMoolreStatus,
  verifyPaymentToken,
  setCors,
} from './_moolre.js';

export default async function handler(req, res) {
  setCors(res);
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
    const paymentToken = String(body.paymentToken || '').trim();
    const session = verifyPaymentToken(paymentToken);

    if (!session || session.userId !== user.id) {
      return res.status(400).json({ ok: false, message: 'Invalid or expired payment session.' });
    }

    const { externalRef, phone, channel, amount, tokens, label } = session;
    const txKey = externalRef.toLowerCase();
    const supabaseAdmin = getSupabaseAdmin();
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
    const statusResp = await callMoolreStatus(externalRef);
    const data = statusResp?.data && !Array.isArray(statusResp.data) ? statusResp.data : {};
    const txStatusNum = data.txstatus !== undefined ? Number(data.txstatus) : 0;

    // txstatus === 1 -> Moolre confirmed payment succeeded!
    if (txStatusNum === 1) {
      if (data.amount !== undefined && Number(data.amount) > 0 && Number(data.amount) < Number(amount)) {
        return res.status(200).json({
          ok: true,
          txStatus: 'failed',
          externalRef,
          message: `Paid amount (₵${data.amount}) is less than package price (₵${amount}).`,
        });
      }

      const moolreTxId = data.transactionid ? String(data.transactionid) : null;

      // Preferred atomic path using service_role RPC (prevents race with webhook via FOR UPDATE lock)
      if (supabaseAdmin) {
        // Ensure the pending row exists before RPC
        if (!existingTx) {
          await supabaseAdmin.from('momo_transactions').insert({
            tx_id: txKey,
            external_ref: externalRef,
            provider: 'moolre',
            channel,
            momo_phone: phone,
            momo_name: `${channel} · Moolre`,
            amount_ghs: amount,
            tokens,
            package_label: label,
            user_id: user.id,
            status: 'pending',
          });
        }

        const { data: creditRes, error: rpcErr } = await supabaseAdmin.rpc(
          'credit_moolre_transaction',
          {
            p_external_ref: externalRef,
            p_moolre_tx_id: moolreTxId,
          }
        );

        if (rpcErr) {
          throw new Error('Payment confirmed, but crediting failed: ' + rpcErr.message);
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

      // Fallback path if SUPABASE_SERVICE_ROLE_KEY is not set
      const { error: insertErr } = await supabase.from('momo_transactions').insert({
        tx_id: txKey,
        external_ref: externalRef,
        provider: 'moolre',
        channel,
        momo_phone: phone,
        momo_name: `${channel} · Moolre`,
        amount_ghs: amount,
        tokens,
        package_label: label,
        user_id: user.id,
        status: 'approved',
      });

      if (insertErr && insertErr.code === '23505') {
        const { data: profile } = await supabase
          .from('profiles')
          .select('credits')
          .eq('id', user.id)
          .single();

        return res.status(200).json({
          ok: true,
          txStatus: 'approved',
          alreadyCredited: true,
          externalRef,
          tokens,
          credits: profile?.credits ?? 0,
        });
      }

      const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('credits')
        .eq('id', user.id)
        .single();
      if (profErr) throw new Error('Could not read user balance: ' + profErr.message);

      const newCredits = Number(profile?.credits || 0) + Number(tokens);
      const { error: updateErr } = await supabase
        .from('profiles')
        .update({ credits: newCredits, updated_at: new Date().toISOString() })
        .eq('id', user.id);
      if (updateErr) throw new Error('Payment confirmed, but failed to update balance: ' + updateErr.message);

      return res.status(200).json({
        ok: true,
        txStatus: 'approved',
        externalRef,
        tokens,
        credits: newCredits,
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
      message: 'Waiting for payment approval on your phone…',
    });
  } catch (err) {
    console.error('api/moolre-status error:', err);
    return res.status(500).json({
      ok: false,
      message: err instanceof Error ? err.message : 'Status check error.',
    });
  }
}
