import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Zap, Loader2, CheckCircle2, AlertCircle,
  ChevronLeft, ChevronRight, Smartphone,
  ShieldCheck, KeyRound, RefreshCw, XCircle, ExternalLink
} from 'lucide-react';
import { CREDIT_PACKAGES } from '../config/packages';
import { emailToPhone } from '../utils/phone';
import {
  normalizeGhanaPhone,
  createMoolreCheckoutLink,
  checkMoolrePaymentStatus,
  verifyManualMoolreTransaction,
} from '../utils/moolre';

const INITIAL_POLL_DELAY_MS = 2500;
const POLL_INTERVAL_MS = 3500;
const MAX_POLL_ATTEMPTS = 100; // ~6 minutes of automatic polling

// ── Package card ──────────────────────────────────────────────
const PackageCard = ({ pkg, onSelect, disabled, loading }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => onSelect(pkg)}
    className={`relative w-full min-h-[72px] p-4 rounded-2xl border text-left transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed ${
      pkg.popular
        ? 'bg-yellow-500/8 border-yellow-500/30 ring-1 ring-yellow-500/15'
        : 'bg-white/[0.03] border-white/8 hover:border-white/15'
    }`}
  >
    {pkg.popular && (
      <span className="absolute -top-2.5 left-4 bg-yellow-500 text-black text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
        Best value
      </span>
    )}
    <div className="flex items-center justify-between gap-4 pr-5">
      <div>
        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-2xl font-bold text-white">{pkg.amount}</span>
          <span className="text-xs font-semibold text-yellow-400">tokens</span>
        </div>
        <p className="text-[11px] text-zinc-500 mt-0.5">
          {loading ? 'Opening Moolre Checkout…' : `${pkg.label} pack`}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-display text-xl font-bold text-white">₵{pkg.price}</p>
        <div className="flex items-center justify-end gap-1 text-[10px] font-semibold text-emerald-400/90 mt-1">
          <Zap size={10} />
          <span>Instant MoMo</span>
        </div>
      </div>
    </div>
    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500">
      {loading ? <Loader2 size={16} className="animate-spin text-yellow-400" /> : <ChevronRight size={16} />}
    </div>
  </button>
);

// ── Main modal ────────────────────────────────────────────────
const CheckoutModal = ({ isOpen, onClose, onPaymentSuccess, user }) => {
  // 'packages' | 'checkout' | 'manual' | 'done' | 'failed'
  const [step, setStep] = useState('packages');
  const [selectedPkg, setSelectedPkg] = useState(null);
  const [loadingPkgId, setLoadingPkgId] = useState(null);
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [externalRef, setExternalRef] = useState('');
  const [paymentToken, setPaymentToken] = useState('');
  const [manualTxId, setManualTxId] = useState('');
  const [verifyingManual, setVerifyingManual] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [creditedBalance, setCreditedBalance] = useState(null);
  const [creditedTokens, setCreditedTokens] = useState(null);
  const [status, setStatus] = useState({ type: '', message: '' });

  const initialTimerRef = useRef(null);
  const pollTimerRef = useRef(null);
  const pollCountRef = useRef(0);
  const completedRef = useRef(false);

  const stopPolling = useCallback(() => {
    if (initialTimerRef.current) {
      clearTimeout(initialTimerRef.current);
      initialTimerRef.current = null;
    }
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    stopPolling();
    pollCountRef.current = 0;
    completedRef.current = false;
    setStep('packages');
    setSelectedPkg(null);
    setLoadingPkgId(null);
    setCheckoutUrl('');
    setIframeLoaded(false);
    setExternalRef('');
    setPaymentToken('');
    setManualTxId('');
    setVerifyingManual(false);
    setCheckingStatus(false);
    setPollTimedOut(false);
    setCreditedBalance(null);
    setCreditedTokens(null);
    setStatus({ type: '', message: '' });
  }, [stopPolling]);

  useEffect(() => {
    if (!isOpen) {
      stopPolling();
    }
    return () => stopPolling();
  }, [isOpen, stopPolling]);

  const handleClose = useCallback(() => {
    if (loadingPkgId !== null || verifyingManual) return;
    reset();
    onClose();
  }, [loadingPkgId, verifyingManual, reset, onClose]);

  const handlePaymentConfirmed = useCallback(
    (newCredits, addedTokens, confirmedRef) => {
      if (completedRef.current) return;
      completedRef.current = true;
      stopPolling();
      if (confirmedRef) setExternalRef(confirmedRef);
      setCreditedBalance(newCredits);
      setCreditedTokens(addedTokens);
      setStatus({ type: '', message: '' });
      setStep('done');
      if (onPaymentSuccess) {
        onPaymentSuccess(newCredits, addedTokens);
      }
    },
    [stopPolling, onPaymentSuccess]
  );

  // Run a single live status check against Moolre via Vercel API
  const runStatusCheck = useCallback(
    async (token, { silent = false } = {}) => {
      if (!token || completedRef.current) return;
      if (!silent) {
        setCheckingStatus(true);
        setStatus({ type: '', message: '' });
      }
      try {
        const res = await checkMoolrePaymentStatus(token);
        if (!res) return;

        if (res.txStatus === 'approved') {
          handlePaymentConfirmed(
            res.credits,
            res.tokens ?? selectedPkg?.amount ?? 0,
            res.externalRef
          );
        } else if (res.txStatus === 'failed') {
          stopPolling();
          setStatus({
            type: 'error',
            message: res.message || 'Payment was declined or failed.',
          });
          setStep('failed');
        } else if (!silent) {
          setStatus({
            type: 'info',
            message: 'Payment not yet confirmed. Complete the MoMo prompt or tap Manual ID if you already paid.',
          });
        }
      } catch (err) {
        if (!silent) {
          setStatus({
            type: 'error',
            message: err.message || 'Could not check payment status right now.',
          });
        }
      } finally {
        if (!silent) setCheckingStatus(false);
      }
    },
    [handlePaymentConfirmed, selectedPkg, stopPolling]
  );

  // Background auto-polling while the Moolre checkout iframe is open
  useEffect(() => {
    if (step !== 'checkout' || !paymentToken) {
      stopPolling();
      return;
    }

    completedRef.current = false;
    pollCountRef.current = 0;

    const tick = () => {
      pollCountRef.current += 1;
      if (pollCountRef.current > MAX_POLL_ATTEMPTS) {
        stopPolling();
        setPollTimedOut(true);
        return;
      }
      runStatusCheck(paymentToken, { silent: true });
    };

    initialTimerRef.current = setTimeout(() => {
      tick();
      pollTimerRef.current = setInterval(tick, POLL_INTERVAL_MS);
    }, INITIAL_POLL_DELAY_MS);

    return () => stopPolling();
  }, [step, paymentToken, runStatusCheck, stopPolling]);

  // Step 1 → Step 2: Generate dynamic Moolre Hosted Checkout URL via /api/moolre-payment
  const handleSelectPackage = async (pkg) => {
    setSelectedPkg(pkg);
    setLoadingPkgId(pkg.id);
    setStatus({ type: '', message: '' });
    setPollTimedOut(false);
    setIframeLoaded(false);

    const accountPhone = user?.email ? normalizeGhanaPhone(emailToPhone(user.email)) : null;

    try {
      const res = await createMoolreCheckoutLink({
        packageId: pkg.id,
        phone: accountPhone || undefined,
      });

      if (res?.step === 'checkout_ready' && res?.checkoutUrl) {
        setCheckoutUrl(res.checkoutUrl);
        setExternalRef(res.externalRef || '');
        setPaymentToken(res.paymentToken || '');
        setStep('checkout');
      } else {
        const errText = res?.message || 'Could not open Moolre checkout. Please try again.';
        setStatus({
          type: 'error',
          message: res?.code ? `${errText} (${res.code})` : errText,
        });
      }
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message || 'Could not connect to Moolre checkout. Please try again.',
      });
    } finally {
      setLoadingPkgId(null);
    }
  };

  // Step 3 submit: Manual Transaction ID verification
  const handleManualVerify = async (e) => {
    e.preventDefault();
    const cleaned = manualTxId.trim();
    if (cleaned.length < 4) {
      setStatus({
        type: 'error',
        message: 'Enter a valid Transaction ID or MoMo Reference (at least 4 characters).',
      });
      return;
    }

    setVerifyingManual(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await verifyManualMoolreTransaction({
        paymentToken: paymentToken || undefined,
        packageId: selectedPkg?.id,
        manualTxId: cleaned,
      });

      if (res?.txStatus === 'approved') {
        handlePaymentConfirmed(
          res.credits,
          res.tokens ?? selectedPkg?.amount ?? 0,
          res.externalRef || cleaned
        );
      } else {
        setStatus({
          type: 'error',
          message:
            res?.message ||
            'Transaction ID not found or unverified. Make sure payment is complete and try again.',
        });
      }
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message || 'Could not verify Transaction ID right now.',
      });
    } finally {
      setVerifyingManual(false);
    }
  };

  const handleBackToPackages = () => {
    stopPolling();
    setCheckoutUrl('');
    setIframeLoaded(false);
    setExternalRef('');
    setPaymentToken('');
    setManualTxId('');
    setPollTimedOut(false);
    setStatus({ type: '', message: '' });
    setStep('packages');
  };

  const isCheckoutStep = step === 'checkout';

  const inputClass =
    'w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/40 focus:ring-1 focus:ring-yellow-500/20 transition-colors min-h-[48px]';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className={`fixed inset-0 z-[100] flex justify-center ${
            isCheckoutStep ? 'items-stretch sm:items-center p-0 sm:p-4' : 'items-end sm:items-center p-0 sm:p-4'
          }`}
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />

          {/* Sheet */}
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative flex flex-col border border-white/8 bg-[#111114] shadow-2xl overflow-hidden ${
              isCheckoutStep
                ? 'w-full h-[100dvh] sm:h-[90dvh] sm:max-w-2xl sm:rounded-3xl'
                : 'w-full sm:max-w-md max-h-[94dvh] sm:max-h-[88dvh] rounded-t-3xl sm:rounded-3xl'
            }`}
          >
            {/* Mobile handle (hidden in full-screen checkout) */}
            {!isCheckoutStep && (
              <div className="sm:hidden w-10 h-1 bg-white/15 rounded-full mx-auto mt-3 mb-1 shrink-0" />
            )}

            {/* Top accent */}
            <div className="h-1 bg-gradient-to-r from-transparent via-yellow-500/70 to-transparent shrink-0" />

            {/* ── STEP 1: PACKAGES ── */}
            {step === 'packages' && (
              <>
                <div className="shrink-0 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-white/5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center">
                      <Smartphone className="w-5 h-5 text-yellow-400" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-white tracking-tight">Get Tokens</h3>
                      <p className="text-[11px] text-zinc-500 mt-0.5">Moolre Checkout · Instant MoMo Credit</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={loadingPkgId !== null}
                    className="touch-target w-11 h-11 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-500 active:bg-white/15 transition-colors disabled:opacity-40"
                    aria-label="Close"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-5 py-4 space-y-3">
                  <p className="text-[11px] text-zinc-500 font-medium">
                    Select a package to open Moolre Checkout — tokens credit automatically once approved:
                  </p>

                  {CREDIT_PACKAGES.map((pkg) => (
                    <PackageCard
                      key={pkg.id}
                      pkg={pkg}
                      onSelect={handleSelectPackage}
                      disabled={loadingPkgId !== null}
                      loading={loadingPkgId === pkg.id}
                    />
                  ))}

                  <AnimatePresence>
                    {status.message && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="flex items-start gap-2 text-xs font-medium px-3 py-2.5 rounded-xl border text-red-400 bg-red-500/10 border-red-500/20"
                      >
                        <AlertCircle size={14} className="shrink-0 mt-0.5" />
                        <span>{status.message}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <p className="shrink-0 px-4 py-3 text-[10px] text-center text-zinc-500 border-t border-white/5 leading-normal">
                  🔒 Secured by Moolre · MTN, Telecel &amp; AT Money · Non-refundable · For entertainment use only
                </p>
              </>
            )}

            {/* ── STEP 2: MOOLRE HOSTED CHECKOUT IFRAME (kept mounted while in Manual ID view so iframe doesn't reload) ── */}
            {(step === 'checkout' || step === 'manual') && selectedPkg && checkoutUrl && (
              <div className={step === 'checkout' ? 'flex flex-col flex-1 min-h-0' : 'hidden'}>
                <div className="shrink-0 px-3 sm:px-4 py-2.5 border-b border-white/8 bg-[#141418] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={handleBackToPackages}
                      className="touch-target w-9 h-9 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-300 active:bg-white/10 shrink-0"
                      title="Back to packages"
                      aria-label="Back to packages"
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                        <span className="text-xs font-bold text-white truncate">
                          ₵{selectedPkg.price} · +{selectedPkg.amount} tokens
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-500 truncate">
                        Auto-crediting once MoMo is approved
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => runStatusCheck(paymentToken, { silent: false })}
                      disabled={checkingStatus}
                      className="h-9 px-2.5 rounded-xl bg-yellow-500/15 border border-yellow-500/35 text-yellow-300 text-[11px] font-bold flex items-center gap-1.5 active:scale-[0.98] disabled:opacity-50"
                      title="Check payment status now"
                    >
                      {checkingStatus ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <RefreshCw size={13} />
                      )}
                      <span className="hidden sm:inline">Verify</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setStatus({ type: '', message: '' });
                        setStep('manual');
                      }}
                      className="h-9 px-2.5 rounded-xl bg-white/5 border border-white/10 text-zinc-300 text-[11px] font-semibold flex items-center gap-1 active:bg-white/10"
                      title="Enter Transaction ID manually"
                    >
                      <KeyRound size={12} />
                      <span>Manual ID</span>
                    </button>

                    {checkoutUrl && (
                      <a
                        href={checkoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center"
                        title="Open Moolre Checkout in new tab"
                        aria-label="Open Moolre Checkout in new tab"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-9 h-9 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-400 active:bg-white/15"
                      aria-label="Close"
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>

                {/* Inline status bar when user taps Verify or polling times out */}
                {(status.message || pollTimedOut) && (
                  <div
                    className={`shrink-0 px-3.5 py-2 text-[11px] font-medium flex items-center justify-between gap-2 border-b ${
                      status.type === 'error'
                        ? 'bg-red-500/10 border-red-500/20 text-red-300'
                        : 'bg-blue-500/10 border-blue-500/20 text-blue-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle size={13} className="shrink-0" />
                      <span className="truncate">
                        {status.message || 'Auto-check paused. Tap Verify or Manual ID once you finish paying.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStatus({ type: '', message: '' });
                        setPollTimedOut(false);
                      }}
                      className="text-[10px] opacity-70 hover:opacity-100 shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Embedded Moolre POS Checkout Terminal */}
                <div className="relative flex-1 bg-white">
                  {!iframeLoaded && (
                    <div className="absolute inset-0 bg-[#111114] flex flex-col items-center justify-center gap-3 z-10">
                      <Loader2 className="w-8 h-8 text-yellow-400 animate-spin" />
                      <p className="text-xs font-medium text-zinc-400">Loading Moolre Checkout…</p>
                    </div>
                  )}
                  <iframe
                    src={checkoutUrl}
                    title="Moolre Checkout Terminal"
                    onLoad={() => setIframeLoaded(true)}
                    allow="payment *"
                    className="w-full h-full border-0"
                  />
                </div>

                <div className="shrink-0 px-3 py-2 bg-[#111114] border-t border-white/5 flex items-center justify-between text-[10px] text-zinc-500">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck size={12} className="text-emerald-400" />
                    <span>Secured by Moolre</span>
                  </div>
                  {externalRef && <span className="font-mono text-zinc-600">Ref: {externalRef}</span>}
                </div>
              </div>
            )}

            {/* ── STEP 3: MANUAL TRANSACTION ID VERIFICATION ── */}
            {step === 'manual' && selectedPkg && (
              <>
                <div className="shrink-0 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-white/5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStatus({ type: '', message: '' });
                      setStep(checkoutUrl ? 'checkout' : 'packages');
                    }}
                    disabled={verifyingManual}
                    className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-400 disabled:opacity-40"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display text-base font-bold text-white tracking-tight">
                      Verify Transaction ID
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      {selectedPkg.amount} tokens · Expected ₵{selectedPkg.price} GHS
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={verifyingManual}
                    className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-500 disabled:opacity-40"
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-5 py-5 space-y-4">
                  <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 px-4 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold text-yellow-400 uppercase tracking-wider">
                        {selectedPkg.label} Pack
                      </p>
                      <p className="text-sm font-bold text-white mt-0.5">
                        {selectedPkg.amount} Prediction Tokens
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-display text-2xl font-black text-white">₵{selectedPkg.price}</p>
                      <p className="text-[10px] text-zinc-500">GHS</p>
                    </div>
                  </div>

                  <form onSubmit={handleManualVerify} className="space-y-4">
                    <div>
                      <label className="text-[10px] font-semibold text-zinc-500 mb-1.5 block uppercase tracking-wider">
                        Moolre Transaction ID / MoMo Reference
                      </label>
                      <input
                        type="text"
                        value={manualTxId}
                        onChange={(e) => {
                          setManualTxId(e.target.value);
                          setStatus({ type: '', message: '' });
                        }}
                        placeholder="e.g. 54875742 or SMS Transaction ID"
                        className={`${inputClass} font-mono`}
                        disabled={verifyingManual}
                        autoFocus
                      />
                      <p className="text-[10px] text-zinc-500 mt-1.5 leading-relaxed">
                        Paste the Transaction ID from your Moolre receipt or MoMo SMS. We verify it live with Moolre and credit your tokens immediately.
                      </p>
                    </div>

                    <AnimatePresence>
                      {status.message && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className="flex items-start gap-2 text-xs font-medium px-3 py-2.5 rounded-xl border text-red-400 bg-red-500/10 border-red-500/20"
                        >
                          <AlertCircle size={14} className="shrink-0 mt-0.5" />
                          <span>{status.message}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <button
                      type="submit"
                      disabled={verifyingManual || !manualTxId.trim()}
                      className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-sm font-black border border-yellow-400/30 shadow-[0_8px_24px_rgba(234,179,8,0.3)] active:scale-[0.98] transition-all disabled:opacity-50"
                    >
                      {verifyingManual ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Verifying with Moolre…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={16} />
                          Verify &amp; Credit {selectedPkg.amount} Tokens
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </>
            )}

            {/* ── STEP 4: SUCCESS / INSTANTLY CREDITED ── */}
            {step === 'done' && selectedPkg && (
              <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center gap-5">
                <motion.div
                  initial={{ scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                  className="w-20 h-20 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center"
                >
                  <CheckCircle2 className="w-11 h-11 text-emerald-400" />
                </motion.div>

                <div className="space-y-1.5">
                  <h3 className="font-display text-2xl font-black text-white">Payment Successful!</h3>
                  <p className="text-sm text-zinc-400">
                    <span className="text-emerald-400 font-bold">
                      +{creditedTokens ?? selectedPkg.amount} tokens
                    </span>{' '}
                    have been credited to your account.
                  </p>
                  {creditedBalance !== null && (
                    <p className="text-xs text-zinc-500 pt-1">
                      New balance: <span className="text-white font-bold">{creditedBalance} tokens</span>
                    </p>
                  )}
                  {externalRef && (
                    <p className="text-[10px] text-zinc-600 font-mono pt-1">Ref: {externalRef}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full max-w-xs min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-black font-black text-sm active:scale-[0.98] transition-all"
                >
                  <Zap size={16} />
                  Back to Predictor
                </button>
              </div>
            )}

            {/* ── STEP 5: FAILED ── */}
            {step === 'failed' && selectedPkg && (
              <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center gap-5">
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="w-20 h-20 rounded-full bg-red-500/15 border border-red-500/25 flex items-center justify-center"
                >
                  <XCircle className="w-11 h-11 text-red-400" />
                </motion.div>

                <div className="space-y-1.5">
                  <h3 className="font-display text-xl font-black text-white">Payment Not Completed</h3>
                  <p className="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">
                    {status.message || 'The mobile money payment was declined, cancelled, or timed out.'}
                  </p>
                </div>

                <div className="w-full max-w-xs space-y-2">
                  <button
                    type="button"
                    onClick={handleBackToPackages}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black text-sm active:scale-[0.98] transition-all"
                  >
                    Try Again
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatus({ type: '', message: '' });
                      setStep('manual');
                    }}
                    className="w-full py-2.5 text-xs font-semibold text-yellow-400/90 hover:text-yellow-300 transition-colors"
                  >
                    Already paid? Enter Transaction ID
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full py-2 text-xs font-semibold text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default CheckoutModal;
