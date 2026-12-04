import {
  getAuthenticatedSupabase,
  callMoolreStatus,
  verifyPaymentToken,
  setCors,
} from './_moolre.js';

// In-memory lock per warm serverless instance to avoid overlapping polls crediting twice
const activeCredits = new Set();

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

    // 1. Check if this transaction was already recorded & credited
    const { data: existingTx } = await supabase
      .from('momo_transactions')
      .select('id, status, tokens')
      .eq('tx_id', txKey)
      .maybeSingle();

    if (existingTx && existingTx.status === 'approved') {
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
        tokens: existingTx.tokens || tokens,
        credits: profile?.credits ?? 0,
      });
    }

    // 2. Ask Moolre Payment Status API directly
    const statusResp = await callMoolreStatus(externalRef);
    const data = statusResp?.data && !Array.isArray(statusResp.data) ? statusResp.data : {};
    const txStatusNum = data.txstatus !== undefined ? Number(data.txstatus) : 0;

    // txstatus === 1 -> Moolre confirmed payment succeeded!
    if (txStatusNum === 1) {
      if (activeCredits.has(txKey)) {
        return res.status(200).json({
          ok: true,
          txStatus: 'pending',
          externalRef,
          message: 'Finalizing your token credit…',
        });
      }

      activeCredits.add(txKey);
      try {
        // Double-check amount if returned by Moolre
        if (data.amount !== undefined && Number(data.amount) > 0 && Number(data.amount) < Number(amount)) {
          return res.status(200).json({
            ok: true,
            txStatus: 'failed',
            externalRef,
            message: `Paid amount (₵${data.amount}) is less than package price (₵${amount}).`,
          });
        }

        // Re-check DB right before crediting
        const { data: recheckTx } = await supabase
          .from('momo_transactions')
          .select('id, status')
          .eq('tx_id', txKey)
          .maybeSingle();

        if (recheckTx && recheckTx.status === 'approved') {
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

        // Record approved transaction in existing momo_transactions schema (zero DB migration required!)
        const { error: insertErr } = await supabase.from('momo_transactions').insert({
          tx_id: txKey,
          momo_phone: phone,
          momo_name: `${channel} · Moolre`,
          amount_ghs: amount,
          tokens,
          package_label: label,
          user_id: user.id,
          status: 'approved',
        });

        // If unique constraint fires (23505), another request just credited this exact payment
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

        if (insertErr) {
          console.error('momo_transactions insert warning:', insertErr.message);
        }

        // Credit user's profile balance
        const { data: profile, error: profErr } = await supabase
          .from('profiles')
          .select('credits')
          .eq('id', user.id)
          .single();

        if (profErr) {
          throw new Error('Could not read user balance: ' + profErr.message);
        }

        const newCredits = Number(profile?.credits || 0) + Number(tokens);
        const { error: updateErr } = await supabase
          .from('profiles')
          .update({
            credits: newCredits,
            updated_at: new Date().toISOString(),
          })
          .eq('id', user.id);

        if (updateErr) {
          throw new Error('Payment confirmed, but failed to update balance: ' + updateErr.message);
        }

        return res.status(200).json({
          ok: true,
          txStatus: 'approved',
          externalRef,
          tokens,
          credits: newCredits,
          moolreTransactionId: data.transactionid ? String(data.transactionid) : null,
        });
      } finally {
        activeCredits.delete(txKey);
      }
    }

    // txstatus === 2 -> Declined / Failed
    if (txStatusNum === 2) {
      return res.status(200).json({
        ok: true,
        txStatus: 'failed',
        externalRef,
        message: statusResp.message || 'Payment failed or was declined on your phone.',
      });
    }

    // txstatus === 0 -> Still awaiting user approval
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
