import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Zap, Loader2, CheckCircle2, AlertCircle,
  Phone, ChevronLeft, ChevronRight, Smartphone,
  ShieldCheck, KeyRound, RefreshCw, XCircle
} from 'lucide-react';
import { CREDIT_PACKAGES } from '../config/packages';
import { emailToPhone } from '../utils/phone';
import {
  MOOLRE_NETWORKS,
  normalizeGhanaPhone,
  detectNetworkFromPhone,
  getNetworkMeta,
  initiateMoolrePayment,
  verifyMoolreOtp,
  checkMoolrePaymentStatus,
} from '../utils/moolre';

const POLL_INTERVAL_MS = 4000;
const MAX_POLL_ATTEMPTS = 45; // ~3 minutes of automatic polling

// ── Package card ──────────────────────────────────────────────
const PackageCard = ({ pkg, onSelect, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => onSelect(pkg)}
    className={`relative w-full min-h-[72px] p-4 rounded-2xl border text-left transition-all active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed ${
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
        <p className="text-[11px] text-zinc-500 mt-0.5">{pkg.label} pack</p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-display text-xl font-bold text-white">₵{pkg.price}</p>
        <div className="flex items-center justify-end gap-1 text-[10px] font-semibold text-emerald-400/90 mt-1">
          <Zap size={10} />
          <span>Instant MoMo</span>
        </div>
      </div>
    </div>
    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600">
      <ChevronRight size={16} />
    </div>
  </button>
);

// ── Main modal ────────────────────────────────────────────────
const CheckoutModal = ({ isOpen, onClose, onPaymentSuccess, user }) => {
  // 'packages' | 'pay' | 'otp' | 'awaiting' | 'done' | 'failed'
  const [step, setStep] = useState('packages');
  const [selectedPkg, setSelectedPkg] = useState(null);
  const [channel, setChannel] = useState('MTN');
  const [momoPhone, setMomoPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [externalRef, setExternalRef] = useState('');
  const [paymentToken, setPaymentToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [creditedBalance, setCreditedBalance] = useState(null);
  const [status, setStatus] = useState({ type: '', message: '' });

  const pollTimerRef = useRef(null);
  const pollCountRef = useRef(0);
  const completedRef = useRef(false);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // Pre-fill phone & network from user's account phone when opening
  const prefillUserPhone = useCallback(() => {
    if (!user?.email) return;
    const accountPhone = emailToPhone(user.email);
    const normalized = normalizeGhanaPhone(accountPhone);
    if (normalized) {
      setMomoPhone(normalized);
      const detected = detectNetworkFromPhone(normalized);
      if (detected) setChannel(detected);
    }
  }, [user]);

  const reset = useCallback(() => {
    stopPolling();
    pollCountRef.current = 0;
    completedRef.current = false;
    setStep('packages');
    setSelectedPkg(null);
    setOtpCode('');
    setExternalRef('');
    setPaymentToken('');
    setSubmitting(false);
    setCheckingStatus(false);
    setPollTimedOut(false);
    setCreditedBalance(null);
    setStatus({ type: '', message: '' });
  }, [stopPolling]);

  useEffect(() => {
    if (!isOpen) {
      stopPolling();
    }
    return () => stopPolling();
  }, [isOpen, stopPolling]);

  const handleClose = useCallback(() => {
    if (submitting) return;
    reset();
    onClose();
  }, [submitting, reset, onClose]);

  const handleSelectPackage = (pkg) => {
    setSelectedPkg(pkg);
    setStatus({ type: '', message: '' });
    if (!momoPhone) prefillUserPhone();
    setStep('pay');
  };

  const handlePhoneChange = (e) => {
    const val = e.target.value;
    setMomoPhone(val);
    const detected = detectNetworkFromPhone(val);
    if (detected) setChannel(detected);
  };

  const handlePaymentConfirmed = useCallback(
    (newCredits, addedTokens) => {
      if (completedRef.current) return;
      completedRef.current = true;
      stopPolling();
      setCreditedBalance(newCredits);
      setStep('done');
      if (onPaymentSuccess) {
        onPaymentSuccess(newCredits, addedTokens);
      }
    },
    [stopPolling, onPaymentSuccess]
  );

  // Run a single status check against Moolre via Vercel API
  const runStatusCheck = useCallback(
    async (token, { silent = false } = {}) => {
      if (!token || completedRef.current) return;
      if (!silent) setCheckingStatus(true);
      try {
        const res = await checkMoolrePaymentStatus(token);
        if (!res) return;

        if (res.txStatus === 'approved') {
          handlePaymentConfirmed(res.credits, res.tokens ?? selectedPkg?.amount ?? 0);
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
            message: 'Still waiting for approval on your phone. Enter your MoMo PIN to finish.',
          });
        }
      } catch (err) {
        if (!silent) {
          setStatus({
            type: 'error',
            message: err.message || 'Could not check status right now.',
          });
        }
      } finally {
        if (!silent) setCheckingStatus(false);
      }
    },
    [handlePaymentConfirmed, selectedPkg, stopPolling]
  );

  // Automatic polling while awaiting phone PIN approval
  useEffect(() => {
    if (step !== 'awaiting' || !paymentToken) {
      stopPolling();
      return;
    }

    completedRef.current = false;
    pollCountRef.current = 0;

    pollTimerRef.current = setInterval(() => {
      pollCountRef.current += 1;
      if (pollCountRef.current > MAX_POLL_ATTEMPTS) {
        stopPolling();
        setPollTimedOut(true);
        return;
      }
      runStatusCheck(paymentToken, { silent: true });
    }, POLL_INTERVAL_MS);

    return () => stopPolling();
  }, [step, paymentToken, runStatusCheck, stopPolling]);

  // Step 2 submit: initiate Moolre Direct MoMo collection
  const handleInitiate = async (e) => {
    e.preventDefault();
    const normalized = normalizeGhanaPhone(momoPhone);
    if (!normalized) {
      setStatus({
        type: 'error',
        message: 'Enter a valid 10-digit Ghana Mobile Money number (e.g. 0241234567).',
      });
      return;
    }

    setMomoPhone(normalized);
    setSubmitting(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await initiateMoolrePayment({
        packageId: selectedPkg.id,
        channel,
        phone: normalized,
      });

      if (res?.externalRef) setExternalRef(res.externalRef);
      if (res?.paymentToken) setPaymentToken(res.paymentToken);

      if (res?.step === 'otp_required') {
        setOtpCode('');
        setStatus({
          type: 'info',
          message: res.message || 'Enter the SMS verification code sent to your phone.',
        });
        setStep('otp');
      } else if (res?.step === 'prompt_sent') {
        setPollTimedOut(false);
        setStatus({ type: '', message: '' });
        setStep('awaiting');
      } else {
        setStatus({
          type: 'error',
          message: res?.message || 'Could not send payment prompt. Please try again.',
        });
      }
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message || 'Payment initiation failed. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Step 3 submit: verify SMS OTP & trigger prompt
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanedOtp = otpCode.trim().replace(/\s+/g, '');
    if (cleanedOtp.length < 4) {
      setStatus({ type: 'error', message: 'Enter the verification code sent to your SMS.' });
      return;
    }

    setSubmitting(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await verifyMoolreOtp({
        paymentToken,
        otpCode: cleanedOtp,
      });

      if (res?.step === 'prompt_sent') {
        setPollTimedOut(false);
        setStatus({ type: '', message: '' });
        setStep('awaiting');
      } else if (res?.step === 'otp_invalid') {
        setStatus({
          type: 'error',
          message: res.message || 'Invalid verification code. Please check your SMS and try again.',
        });
      } else {
        setStatus({
          type: 'error',
          message: res?.message || 'Verification failed. Please try again.',
        });
        if (res?.step === 'failed') setStep('failed');
      }
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.message || 'Could not verify code. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = () => {
    stopPolling();
    setExternalRef('');
    setPaymentToken('');
    setOtpCode('');
    setPollTimedOut(false);
    setStatus({ type: '', message: '' });
    setStep('pay');
  };

  const activeNetwork = getNetworkMeta(channel);

  const inputClass =
    'w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/40 focus:ring-1 focus:ring-yellow-500/20 transition-colors min-h-[48px]';

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          {/* Sheet */}
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full sm:max-w-md max-h-[94dvh] sm:max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-white/8 bg-[#111114] shadow-2xl overflow-hidden"
          >
            {/* Mobile handle */}
            <div className="sm:hidden w-10 h-1 bg-white/15 rounded-full mx-auto mt-3 mb-1 shrink-0" />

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
                      <p className="text-[11px] text-zinc-500 mt-0.5">Instant Mobile Money · Powered by Moolre</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="touch-target w-11 h-11 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-500 active:bg-white/15 transition-colors"
                    aria-label="Close"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-5 py-4 space-y-3">
                  <p className="text-[11px] text-zinc-500 font-medium">
                    Select a package — tokens credit automatically after MoMo approval:
                  </p>
                  {CREDIT_PACKAGES.map((pkg) => (
                    <PackageCard key={pkg.id} pkg={pkg} onSelect={handleSelectPackage} />
                  ))}
                </div>

                <p className="shrink-0 px-4 py-3 text-[10px] text-center text-zinc-500 border-t border-white/5 leading-normal">
                  🔒 Secured by Moolre · MTN, Telecel &amp; AT Money · Non-refundable · For entertainment use only
                </p>
              </>
            )}

            {/* ── STEP 2: ENTER NETWORK & PHONE ── */}
            {step === 'pay' && selectedPkg && (
              <>
                <div className="shrink-0 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-white/5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setStatus({ type: '', message: '' });
                      setStep('packages');
                    }}
                    disabled={submitting}
                    className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-400 disabled:opacity-40"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display text-base font-bold text-white tracking-tight">
                      Pay ₵{selectedPkg.price} via Mobile Money
                    </h3>
                    <p className="text-[11px] text-emerald-400 font-medium">
                      Instant credit: +{selectedPkg.amount} tokens ({selectedPkg.label})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={submitting}
                    className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-500 disabled:opacity-40"
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-5 py-4 space-y-4">
                  {/* Order Summary */}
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

                  <form onSubmit={handleInitiate} className="space-y-4">
                    {/* Network selector */}
                    <div>
                      <label className="text-[10px] font-semibold text-zinc-500 mb-2 block uppercase tracking-wider">
                        Select Mobile Money Network
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {MOOLRE_NETWORKS.map((net) => {
                          const active = channel === net.id;
                          return (
                            <button
                              key={net.id}
                              type="button"
                              disabled={submitting}
                              onClick={() => setChannel(net.id)}
                              className={`py-3 px-2 rounded-xl border text-xs font-bold flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50 ${
                                active
                                  ? net.activeClass
                                  : 'bg-white/[0.03] border-white/8 text-zinc-400 hover:border-white/15'
                              }`}
                            >
                              <span className={`w-2.5 h-2.5 rounded-full ${net.dotClass}`} />
                              <span>{net.short}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Phone number */}
                    <div>
                      <label className="text-[10px] font-semibold text-zinc-500 mb-1.5 block uppercase tracking-wider">
                        {activeNetwork.name} Number
                      </label>
                      <div className="relative">
                        <Phone
                          size={14}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none"
                        />
                        <input
                          type="tel"
                          inputMode="tel"
                          value={momoPhone}
                          onChange={handlePhoneChange}
                          placeholder="e.g. 0241234567"
                          className={`${inputClass} pl-9`}
                          disabled={submitting}
                          maxLength={15}
                          autoFocus
                        />
                      </div>
                      <p className="text-[10px] text-zinc-500 mt-1.5">
                        A payment prompt will pop up directly on this phone for you to enter your MoMo PIN.
                      </p>
                    </div>

                    {/* Status alert */}
                    <AnimatePresence>
                      {status.message && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className={`flex items-start gap-2 text-xs font-medium px-3 py-2.5 rounded-xl border ${
                            status.type === 'error'
                              ? 'text-red-400 bg-red-500/10 border-red-500/20'
                              : 'text-blue-300 bg-blue-500/10 border-blue-500/20'
                          }`}
                        >
                          <AlertCircle size={14} className="shrink-0 mt-0.5" />
                          <span>{status.message}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Submit */}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-sm font-black border border-yellow-400/30 shadow-[0_8px_24px_rgba(234,179,8,0.3)] active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Sending Payment Prompt…
                        </>
                      ) : (
                        <>
                          <Zap size={16} />
                          Pay ₵{selectedPkg.price} with {activeNetwork.short}
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-center gap-1.5 text-[10px] text-zinc-500">
                      <ShieldCheck size={12} className="text-emerald-400" />
                      <span>Direct prompt via Moolre · Automatic instant crediting</span>
                    </div>
                  </form>
                </div>
              </>
            )}

            {/* ── STEP 3: FIRST-TIME SMS OTP VERIFICATION (TP14) ── */}
            {step === 'otp' && selectedPkg && (
              <>
                <div className="shrink-0 px-4 sm:px-5 pt-4 sm:pt-5 pb-3 border-b border-white/5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleRetry}
                    disabled={submitting}
                    className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-400 disabled:opacity-40"
                  >
                    <ChevronLeft size={20} />
                  </button>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display text-base font-bold text-white tracking-tight">
                      Verify Your Number
                    </h3>
                    <p className="text-[11px] text-zinc-500">One-time SMS check for {momoPhone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={submitting}
                    className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-500 disabled:opacity-40"
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-5 py-5 space-y-4">
                  <div className="rounded-2xl border border-blue-500/20 bg-blue-500/8 p-4 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-500/20 flex items-center justify-center shrink-0">
                      <KeyRound size={18} className="text-blue-400" />
                    </div>
                    <div className="text-xs text-zinc-300 leading-relaxed">
                      Moolre sent a verification code via SMS to{' '}
                      <span className="font-bold text-white">{momoPhone}</span>. Enter it below to receive
                      the ₵{selectedPkg.price} payment prompt.
                    </div>
                  </div>

                  <form onSubmit={handleVerifyOtp} className="space-y-4">
                    <div>
                      <label className="text-[10px] font-semibold text-zinc-500 mb-1.5 block uppercase tracking-wider">
                        SMS Verification Code
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter SMS code (e.g. 123456)"
                        className={`${inputClass} text-center font-mono text-lg tracking-[0.3em] font-bold`}
                        disabled={submitting}
                        maxLength={8}
                        autoFocus
                      />
                    </div>

                    <AnimatePresence>
                      {status.message && status.type === 'error' && (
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
                      disabled={submitting}
                      className="w-full min-h-[52px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-sm font-black border border-yellow-400/30 shadow-[0_8px_24px_rgba(234,179,8,0.3)] active:scale-[0.98] transition-all disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          Verifying &amp; Sending Prompt…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={16} />
                          Verify &amp; Pay ₵{selectedPkg.price}
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </>
            )}

            {/* ── STEP 4: AWAITING USSD PIN APPROVAL ── */}
            {step === 'awaiting' && selectedPkg && (
              <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-7 flex flex-col items-center text-center gap-5">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full bg-yellow-500/15 border border-yellow-500/30 flex items-center justify-center">
                    <Smartphone className="w-9 h-9 text-yellow-400 animate-pulse" />
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#111114] border border-yellow-500/40 flex items-center justify-center">
                    <Loader2 className="w-4 h-4 text-yellow-400 animate-spin" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="font-display text-xl font-black text-white">
                    Approve Payment on Your Phone
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed max-w-xs mx-auto">
                    We sent a <span className="text-white font-bold">₵{selectedPkg.price}</span>{' '}
                    {activeNetwork.name} prompt to{' '}
                    <span className="text-yellow-400 font-bold">{momoPhone}</span>. Enter your MoMo
                    PIN to receive <span className="text-white font-bold">{selectedPkg.amount} tokens</span>{' '}
                    instantly.
                  </p>
                </div>

                {/* Network hint box */}
                <div className="w-full rounded-2xl border border-white/8 bg-white/[0.03] p-3.5 text-left space-y-1.5">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                    Didn&apos;t see the popup?
                  </p>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Dial <span className="font-mono font-bold text-yellow-400">{activeNetwork.dialHint}</span>
                  </p>
                  {externalRef && (
                    <p className="text-[10px] text-zinc-600 font-mono pt-1">Ref: {externalRef}</p>
                  )}
                </div>

                {status.message && (
                  <div
                    className={`w-full flex items-start gap-2 text-left text-xs font-medium px-3 py-2.5 rounded-xl border ${
                      status.type === 'error'
                        ? 'text-red-400 bg-red-500/10 border-red-500/20'
                        : 'text-blue-300 bg-blue-500/10 border-blue-500/20'
                    }`}
                  >
                    <AlertCircle size={14} className="shrink-0 mt-0.5" />
                    <span>{status.message}</span>
                  </div>
                )}

                {pollTimedOut && (
                  <p className="text-[11px] text-amber-400">
                    Auto-check paused. If you just approved on your phone, tap the button below.
                  </p>
                )}

                <div className="w-full space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => runStatusCheck(paymentToken, { silent: false })}
                    disabled={checkingStatus}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-yellow-500/15 border border-yellow-500/30 text-yellow-300 text-xs font-bold active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    {checkingStatus ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Checking Moolre…
                      </>
                    ) : (
                      <>
                        <RefreshCw size={14} />
                        I&apos;ve Approved — Verify Now
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleRetry}
                    className="w-full py-2.5 text-xs font-semibold text-zinc-500 hover:text-zinc-300 transition-colors"
                  >
                    Use a different number
                  </button>
                </div>
              </div>
            )}

            {/* ── STEP 5: SUCCESS / INSTANTLY CREDITED ── */}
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
                    <span className="text-emerald-400 font-bold">+{selectedPkg.amount} tokens</span> have
                    been credited to your account.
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

            {/* ── STEP 6: FAILED ── */}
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
                    onClick={handleRetry}
                    className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black text-sm active:scale-[0.98] transition-all"
                  >
                    Try Again
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full min-h-[44px] flex items-center justify-center rounded-2xl bg-white/5 border border-white/10 text-zinc-300 font-semibold text-xs"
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
