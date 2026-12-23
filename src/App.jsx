import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import {
  ArrowLeft,
  Volume2,
  VolumeX,
  Plus,
  User,
  CheckCircle2,
  AlertCircle,
  Info,
  LayoutDashboard,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import PredictorHub from './components/PredictorHub';
import CoinFlipApp from './apps/coinflip/CoinFlipApp';
import MinesApp from './apps/mines/MinesApp';
import CheckoutModal from './components/CheckoutModal';
import AuthModal from './components/AuthModal';
import UserProfileModal from './components/UserProfileModal';
import DisclaimerModal from './components/DisclaimerModal';
import PullToRefresh from './components/PullToRefresh';
import MaintenanceScreen from './components/MaintenanceScreen';
import HelpDeskBot from './components/HelpDeskBot';
import { emailToPhone } from './utils/phone';

const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const PenaltyApp = lazy(() => import('./apps/penalty/PenaltyApp'));
import {
  getCachedMaintenanceConfig,
  fetchMaintenanceConfig,
  saveMaintenanceConfig,
  MAINTENANCE_STORAGE_KEY,
} from './utils/maintenanceManager';
import { supabase, isSupabaseConfigured } from './config/supabase';

const getInitialView = () => {
  const hash = (window.location.hash || '').replace('#', '').toLowerCase();
  if (hash === 'coinflip' || hash === 'mines' || hash === 'penalty') return hash;
  return 'hub';
};

// ── Toast helper ──────────────────────────────────────────────
let toastId = 0;
const useToast = () => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.length = 0;
    };
  }, []);

  const addToast = useCallback((message, type = 'info', duration = 3500) => {
    const id = ++toastId;
    setToasts((prev) => [...prev, { id, message, type }]);
    const timer = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== timer);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
    timersRef.current.push(timer);
  }, []);
  return { toasts, addToast };
};

const ToastContainer = ({ toasts }) => (
  <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[220] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none">
    <AnimatePresence>
      {toasts.map((t) => (
        <motion.div
          key={t.id}
          initial={{ opacity: 0, y: -16, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95, y: -8 }}
          className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl border text-sm font-medium shadow-2xl backdrop-blur-md pointer-events-auto ${
            t.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-300'
              : t.type === 'error'
              ? 'bg-red-950/90 border-red-500/30 text-red-300'
              : 'bg-zinc-900/90 border-white/10 text-zinc-200'
          }`}
        >
          {t.type === 'success' && <CheckCircle2 size={16} className="shrink-0 text-emerald-400" />}
          {t.type === 'error' && <AlertCircle size={16} className="shrink-0 text-red-400" />}
          {t.type === 'info' && <Info size={16} className="shrink-0 text-yellow-400" />}
          <span>{t.message}</span>
        </motion.div>
      ))}
    </AnimatePresence>
  </div>
);

// ── Loading screen ────────────────────────────────────────────
const LoadingScreen = () => (
  <div className="app-shell h-dvh w-full flex flex-col items-center justify-center gap-4">
    <div className="w-12 h-12 rounded-2xl bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center">
      <Sparkles className="w-6 h-6 text-yellow-400 animate-pulse" />
    </div>
    <p className="text-sm text-zinc-500 font-medium">Loading FlipCord…</p>
  </div>
);

const App = () => {
  const { toasts, addToast } = useToast();

  // Active view: 'hub' | 'coinflip' | 'mines' + previous-page stack
  const [activeView, setActiveView] = useState(getInitialView);
  const [viewHistory, setViewHistory] = useState([]);
  const activeViewRef = useRef(activeView);
  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);
  const pendingViewRef = useRef(null);

  // Auth & modal state
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authLoading, setAuthLoading] = useState(() => isSupabaseConfigured());
  const [showAuth, setShowAuth] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showDisclaimer, setShowDisclaimer] = useState(false);

  // Maintenance state
  const [maintenanceConfig, setMaintenanceConfig] = useState(getCachedMaintenanceConfig);
  const [checkingMaintenance, setCheckingMaintenance] = useState(false);
  const [isPreviewingMaintenance, setIsPreviewingMaintenance] = useState(false);

  // CoinFlip per-platform connected accounts (scoped to CoinFlip only; Mines uses independent Session Telemetry)
  const [connectedAccounts, setConnectedAccounts] = useState({});

  // Shared token wallet balance
  const [credits, setCredits] = useState(0);

  // Shared audio preference & per-app busy flags (for PullToRefresh guard)
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isCoinFlipBusy, setIsCoinFlipBusy] = useState(false);
  const [isMinesBusy, setIsMinesBusy] = useState(false);
  const [isPenaltyBusy, setIsPenaltyBusy] = useState(false);
  const [penaltyMounted, setPenaltyMounted] = useState(() => getInitialView() === 'penalty');

  useEffect(() => {
    if (activeView === 'penalty') setPenaltyMounted(true);
  }, [activeView]);

  // Refs to avoid stale closures
  const creditsRef = useRef(credits);
  useEffect(() => {
    creditsRef.current = credits;
  }, [credits]);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const connectedAccountsRef = useRef(connectedAccounts);
  useEffect(() => {
    connectedAccountsRef.current = connectedAccounts;
  }, [connectedAccounts]);
  const syncInFlightRef = useRef(null);

  // ── Sync URL hash with activeView ─────────────────────────────
  useEffect(() => {
    const targetHash = activeView === 'hub' ? '' : `#${activeView}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash || window.location.pathname);
    }
  }, [activeView]);

  useEffect(() => {
    const onHashChange = () => {
      const next = getInitialView();
      if (next !== 'hub' && !userRef.current) {
        pendingViewRef.current = next;
        setActiveView('hub');
        setShowAuth(true);
      } else {
        setActiveView(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // ── Maintenance status loader & polling ───────────────────────
  const refreshMaintenance = useCallback(async () => {
    setCheckingMaintenance(true);
    try {
      const latest = await fetchMaintenanceConfig(supabase);
      setMaintenanceConfig(latest);
    } finally {
      setCheckingMaintenance(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchMaintenanceConfig(supabase).then((latest) => {
      if (mounted) setMaintenanceConfig(latest);
    });

    const interval = setInterval(() => {
      fetchMaintenanceConfig(supabase).then((latest) => {
        if (mounted) setMaintenanceConfig(latest);
      });
    }, 30000);

    const onMaintEvent = (e) => {
      if (e.detail && mounted) setMaintenanceConfig(e.detail);
    };
    const onStorage = (e) => {
      if (e.key === MAINTENANCE_STORAGE_KEY && e.newValue && mounted) {
        try {
          setMaintenanceConfig(JSON.parse(e.newValue));
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('flipcord_maintenance_updated', onMaintEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('flipcord_maintenance_updated', onMaintEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const handleSaveMaintenance = useCallback(
    async (nextConfig) => {
      const res = await saveMaintenanceConfig(supabase, nextConfig);
      setMaintenanceConfig(res.config);
      addToast(
        res.config.enabled
          ? 'Maintenance Mode is now ON'
          : 'Platform is now LIVE & operational',
        res.config.enabled ? 'info' : 'success'
      );
      return res;
    },
    [addToast]
  );

  // ── Sync shared credits & CoinFlip connected accounts from Supabase ──
  const syncCloudCredits = useCallback(
    async (u) => {
      if (!supabase || !u) return;
      if (syncInFlightRef.current === u.id) return;
      syncInFlightRef.current = u.id;

      try {
        let localAccs = {};
        try {
          const stored = localStorage.getItem(`predictor_accounts_${u.id}`);
          if (stored) {
            localAccs = JSON.parse(stored);
          } else {
            const oldSingle = localStorage.getItem(`predictor_account_${u.id}`);
            if (oldSingle) {
              const parsed = JSON.parse(oldSingle);
              if (parsed.platform && parsed.accountId) {
                localAccs = { [parsed.platform]: parsed.accountId };
              }
            }
          }
        } catch (e) {
          console.error('Local accounts parse error:', e);
        }

        const { data, error } = await supabase
          .from('profiles')
          .select('credits, is_admin, email')
          .eq('id', u.id)
          .single();

        if (error && error.code === 'PGRST116') {
          const { data: inserted } = await supabase
            .from('profiles')
            .insert({ id: u.id, credits: 0, email: u.email })
            .select('credits, is_admin')
            .single();
          if (inserted) {
            setCredits(inserted.credits);
            setIsAdmin(inserted.is_admin || false);
          }
          setConnectedAccounts(localAccs);
        } else if (data) {
          setCredits(data.credits);
          setIsAdmin(data.is_admin || false);

          try {
            const { data: accData, error: accErr } = await supabase
              .from('profiles')
              .select('connected_accounts, connected_platform, connected_account_id')
              .eq('id', u.id)
              .single();

            if (!accErr && accData) {
              let merged = { ...localAccs };
              if (accData.connected_accounts && typeof accData.connected_accounts === 'object') {
                merged = { ...merged, ...accData.connected_accounts };
              } else if (accData.connected_platform && accData.connected_account_id) {
                merged[accData.connected_platform] = accData.connected_account_id;
              }
              setConnectedAccounts(merged);
            } else {
              setConnectedAccounts(localAccs);
            }
          } catch {
            setConnectedAccounts(localAccs);
          }
        } else if (error) {
          console.error('Fetch profile error:', error);
          addToast(`Error loading profile: ${error.message}`, 'error', 6000);
          setConnectedAccounts(localAccs);
        }
        setAuthLoading(false);
      } finally {
        if (syncInFlightRef.current === u.id) {
          syncInFlightRef.current = null;
        }
      }
    },
    [addToast]
  );

  // ── Supabase auth listener ────────────────────────────────────
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) {
        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
          syncCloudCredits(u);
        } else {
          setAuthLoading(false);
        }
      } else {
        setCredits(0);
        setIsAdmin(false);
        setConnectedAccounts({});
        setAuthLoading(false);
        if (event === 'INITIAL_SESSION') {
          const requested = getInitialView();
          if (requested !== 'hub') {
            pendingViewRef.current = requested;
            setActiveView('hub');
            setShowAuth(true);
          } else {
            setActiveView('hub');
          }
        } else {
          setActiveView('hub');
        }
      }
    });

    return () => subscription.unsubscribe();
  }, [syncCloudCredits]);

  // ── Navigation handler (public Hub -> gated predictors) ───────
  const handleNavigate = useCallback(
    (viewId) => {
      if (viewId === activeViewRef.current) return;

      if (viewId === 'hub') {
        setViewHistory([]);
        setActiveView('hub');
        return;
      }
      if (!userRef.current) {
        pendingViewRef.current = viewId;
        addToast(
          `Sign in to launch ${
            viewId === 'mines'
              ? 'Mines Predictor'
              : viewId === 'penalty'
              ? 'Penalty Predictor'
              : 'CoinFlip Predictor'
          }`,
          'info',
          3000
        );
        setShowAuth(true);
        return;
      }
      setViewHistory((prev) => [...prev, activeViewRef.current]);
      setActiveView(viewId);
    },
    [addToast]
  );

  // ── Return to previous page (falls back to Hub) ───────────────
  const handleGoBack = useCallback(() => {
    setViewHistory((prev) => {
      if (prev.length === 0) {
        setActiveView('hub');
        return [];
      }
      const nextHistory = [...prev];
      const prevView = nextHistory.pop();
      setActiveView(prevView || 'hub');
      return nextHistory;
    });
  }, []);

  // ── Save CoinFlip connected account for a platform ────────────
  const handleConnectCoinFlipAccount = useCallback(
    async (platform, accountId) => {
      const currentUser = userRef.current;
      if (!currentUser) return false;

      const updated = { ...connectedAccountsRef.current, [platform]: accountId };
      connectedAccountsRef.current = updated;
      setConnectedAccounts(updated);

      try {
        localStorage.setItem(`predictor_accounts_${currentUser.id}`, JSON.stringify(updated));
      } catch (e) {
        console.error('LocalStorage save error:', e);
      }

      if (supabase) {
        const { error } = await supabase
          .from('profiles')
          .update({
            connected_accounts: updated,
            connected_platform: platform,
            connected_account_id: accountId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', currentUser.id);
        if (error) {
          console.warn('Supabase update profile account error:', error.message);
        }
      }

      addToast(`${platform} account linked successfully! (#${accountId})`, 'success', 4000);
      return true;
    },
    [addToast]
  );

  // ── Moolre payment confirmed ──────────────────────────────────
  const handlePaymentSuccess = useCallback(
    (newCredits, addedTokens) => {
      if (typeof newCredits === 'number' && !Number.isNaN(newCredits)) {
        setCredits(newCredits);
      } else if (userRef.current) {
        syncCloudCredits(userRef.current);
      }

      confetti({
        particleCount: 80,
        spread: 65,
        origin: { y: 0.55 },
        colors: ['#facc15', '#34d399', '#60a5fa'],
      });
      addToast(
        `Payment confirmed! +${addedTokens} tokens added to your shared wallet.`,
        'success',
        5500
      );
    },
    [addToast, syncCloudCredits]
  );

  // ── Shared Wallet Layer: Atomic server-side credit deduction ──
  // Uses single-call atomic `consume_credits(p_amount)` RPC when provisioned,
  // with safe fallback to legacy 1-token `consume_credit()` RPC.
  const handleConsumeCredits = useCallback(
    async (count = 1) => {
      const needed = Math.max(1, Math.floor(Number(count) || 1));
      if (creditsRef.current < needed) return false;
      if (!supabase || !userRef.current) return false;

      // 1. Primary path: atomic multi-credit RPC (1 round-trip, zero partial-deduction risk)
      const { data: atomicData, error: atomicErr } = await supabase.rpc('consume_credits', {
        p_amount: needed,
      });

      if (!atomicErr) {
        if (!atomicData?.ok) {
          if (typeof atomicData?.credits === 'number') setCredits(atomicData.credits);
          addToast('Not enough tokens available. Top up to continue.', 'error');
          return false;
        }
        setCredits(atomicData.credits);
        return true;
      }

      // Check if RPC is simply not provisioned yet vs genuine runtime error
      const isMissingRpc =
        atomicErr.code === '42883' ||
        atomicErr.code === 'PGRST202' ||
        /consume_credits/i.test(atomicErr.message || '');

      if (!isMissingRpc) {
        console.error('Failed to consume credits:', atomicErr.message);
        addToast('Could not verify token balance. Please try again.', 'error');
        return false;
      }

      // 2. Legacy fallback: single-credit `consume_credit` RPC
      if (needed > 1) {
        console.warn(
          '[FlipCord Wallet] `consume_credits(p_amount)` RPC not found. Run SUPABASE_HUB_SETUP.sql for atomic multi-token deduction.'
        );
      }

      let latestCredits = creditsRef.current;
      for (let i = 0; i < needed; i++) {
        const { data, error } = await supabase.rpc('consume_credit');
        if (error) {
          console.error('Failed to consume credit:', error.message);
          syncCloudCredits(userRef.current);
          addToast('Could not verify token balance. Please try again.', 'error');
          return false;
        }
        if (!data?.ok) {
          if (typeof data?.credits === 'number') setCredits(data.credits);
          else syncCloudCredits(userRef.current);
          addToast('Not enough tokens available. Top up to continue.', 'error');
          return false;
        }
        latestCredits = data.credits;
      }
      setCredits(latestCredits);
      return true;
    },
    [addToast, syncCloudCredits]
  );

  // ── Pull-to-refresh handler ───────────────────────────────────
  const handlePullRefresh = useCallback(async () => {
    if (!userRef.current) return;
    await syncCloudCredits(userRef.current);
    addToast('Balance & account synced', 'success', 2000);
  }, [syncCloudCredits, addToast]);

  // ── Auth success ──────────────────────────────────────────────
  const handleAuthSuccess = (u) => {
    setShowAuth(false);
    const display = u?.email ? emailToPhone(u.email) : '';
    addToast(`Welcome${display ? `, ${display}` : ''}! Tokens synced.`, 'success', 4000);
    if (pendingViewRef.current) {
      const target = pendingViewRef.current;
      pendingViewRef.current = null;
      setActiveView(target);
    }
  };

  // ── Sign out ──────────────────────────────────────────────────
  const handleSignOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setIsAdmin(false);
    setCredits(0);
    setShowAdmin(false);
    setShowProfile(false);
    setViewHistory([]);
    setActiveView('hub');
    addToast('Signed out successfully.', 'info');
  };

  const handleOpenTopUp = useCallback(() => {
    if (!userRef.current) {
      setShowAuth(true);
      return;
    }
    setShowCheckout(true);
  }, []);

  // ── Render states ─────────────────────────────────────────────
  if (authLoading) return <LoadingScreen />;

  const showMaintenanceWall =
    (maintenanceConfig.enabled && !isAdmin) || (isAdmin && isPreviewingMaintenance);

  if (showMaintenanceWall) {
    return (
      <div className="app-shell h-dvh w-full text-white">
        <ToastContainer toasts={toasts} />
        <MaintenanceScreen
          maintenanceConfig={maintenanceConfig}
          onRefresh={refreshMaintenance}
          isRefreshing={checkingMaintenance}
          onOpenAdminSignIn={!user ? () => setShowAuth(true) : undefined}
          onSignOut={user && !isAdmin ? handleSignOut : undefined}
          isPreview={isAdmin && isPreviewingMaintenance}
          onExitPreview={() => setIsPreviewingMaintenance(false)}
        />
        <AuthModal
          isOpen={showAuth}
          onClose={() => setShowAuth(false)}
          onAuthSuccess={handleAuthSuccess}
        />
      </div>
    );
  }

  return (
    <div className="app-shell h-dvh w-full text-white flex flex-col overflow-hidden">
      <ToastContainer toasts={toasts} />

      {/* Admin Maintenance Active Banner */}
      {isAdmin && maintenanceConfig.enabled && (
        <div className="shrink-0 z-[60] bg-amber-500/15 border-b border-amber-500/35 px-3 py-1.5 flex items-center justify-center gap-3 text-[11px] font-bold text-amber-300">
          <span>Maintenance Mode is ON (non-admins blocked)</span>
          <button
            type="button"
            onClick={() => setShowAdmin(true)}
            className="px-2 py-0.5 rounded-md bg-amber-500 text-black text-[10px] font-black"
          >
            Manage
          </button>
        </div>
      )}

      {/* Unified Top Header (Dashboard Navigation & Shared Wallet) */}
      <header className="shrink-0 z-50 border-b border-white/8 bg-black/40 backdrop-blur-md safe-top">
        <div className="w-full max-w-2xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          {/* Brand -> Hub */}
          <button
            type="button"
            onClick={() => handleNavigate('hub')}
            className="flex items-center gap-2 min-w-0 text-left group"
            title="Back to FlipCord Hub"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-yellow-500/15 border border-yellow-500/30 flex items-center justify-center shrink-0 group-hover:bg-yellow-500/25 transition-colors">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-400" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-black tracking-tight text-white leading-tight truncate">
                FlipCord
              </h1>
              <p className="text-[9px] text-yellow-400/80 font-semibold hidden sm:block truncate">
                CoinFlip &amp; Mines Hub
              </p>
            </div>
          </button>

          {/* Top Navigation (desktop inline) */}
          <nav className="hidden sm:flex items-center gap-6" aria-label="Primary navigation">
            {[
              { id: 'hub', label: 'Home' },
              { id: 'coinflip', label: 'CoinFlip' },
              { id: 'mines', label: 'Mines' },
              { id: 'penalty', label: 'Penalty' },
            ].map(({ id, label }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigate(id)}
                  className={`relative py-2 text-xs font-semibold tracking-wide transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span>{label}</span>
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-x-0 -bottom-[11px] h-[2px] rounded-full bg-yellow-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {user ? (
              <>
                {/* Shared Credits pill */}
                <div className="flex items-center gap-0.5 sm:gap-1 pl-2.5 pr-1 py-1 rounded-full bg-white/5 border border-yellow-500/20 shrink-0">
                  <span className="text-[13px] sm:text-sm font-bold tabular-nums min-w-[1ch]">
                    {credits}
                  </span>
                  <span className="text-[9px] font-bold text-yellow-400 uppercase mr-0.5">tk</span>
                  <button
                    type="button"
                    id="get-tokens-btn"
                    onClick={() => setShowCheckout(true)}
                    className="touch-target w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-full bg-yellow-500/20 active:bg-yellow-500/40 border border-yellow-500/35 flex items-center justify-center transition-colors"
                    title="Top up tokens"
                    aria-label="Top up tokens"
                  >
                    <Plus size={14} className="text-yellow-400" />
                  </button>
                </div>

                {/* Sound toggle */}
                <button
                  type="button"
                  id="sound-toggle-btn"
                  onClick={() => setSoundEnabled((s) => !s)}
                  className={`touch-target w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl border flex items-center justify-center transition-colors ${
                    soundEnabled
                      ? activeView === 'coinflip'
                        ? 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                        : 'bg-yellow-500/15 border-yellow-500/30 text-yellow-400'
                      : 'bg-white/5 border-white/8 text-zinc-500'
                  }`}
                  aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                >
                  {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>

                {/* Admin dashboard button */}
                {isAdmin && (
                  <button
                    type="button"
                    id="admin-btn"
                    onClick={() => setShowAdmin(true)}
                    title="Admin dashboard"
                    className="touch-target w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl bg-purple-500/10 border border-purple-500/25 flex items-center justify-center text-purple-400 hover:bg-purple-500/20 transition-colors"
                    aria-label="Admin dashboard"
                  >
                    <LayoutDashboard size={15} />
                  </button>
                )}

                {/* Profile button */}
                <button
                  type="button"
                  id="profile-btn"
                  onClick={() => setShowProfile(true)}
                  title={`${emailToPhone(user.email)} — tap for profile`}
                  className="touch-target w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                  aria-label="Profile"
                >
                  <User size={15} />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuth(true)}
                className="px-3.5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black text-xs font-black flex items-center gap-1.5 active:scale-[0.98] transition-colors"
              >
                <User size={14} />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Navigation Tabs */}
        <nav className="sm:hidden border-t border-white/[0.06] grid grid-cols-4" aria-label="Mobile navigation">
          {[
            { id: 'hub', label: 'Home' },
            { id: 'coinflip', label: 'CoinFlip' },
            { id: 'mines', label: 'Mines' },
            { id: 'penalty', label: 'Penalty' },
          ].map(({ id, label }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`relative py-2.5 text-xs font-semibold transition-colors ${
                  active ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <span>{label}</span>
                {active && (
                  <motion.span
                    layoutId="mobile-nav-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-x-4 bottom-0 h-[2px] rounded-full bg-yellow-400"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Contextual Back Bar (shown whenever a predictor tab is open) */}
      {activeView !== 'hub' && user && (() => {
        const previousView = viewHistory.length > 0 ? viewHistory[viewHistory.length - 1] : 'hub';
        const previousLabel =
          previousView === 'coinflip'
            ? 'CoinFlip'
            : previousView === 'mines'
            ? 'Mines'
            : previousView === 'penalty'
            ? 'Penalty'
            : 'Hub';

        return (
          <div className="shrink-0 z-40 border-b border-white/6 bg-black/45 backdrop-blur-md">
            <div
              className={`w-full ${
                activeView === 'mines' || activeView === 'penalty' ? 'max-w-4xl' : 'max-w-md'
              } mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2`}
            >
              <button
                type="button"
                id="back-to-prev-btn"
                onClick={handleGoBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 active:scale-[0.97] border border-white/10 text-xs font-bold text-zinc-200 hover:text-white transition-all cursor-pointer"
                aria-label={`Back to ${previousLabel}`}
              >
                <ArrowLeft size={14} className="text-blue-400" />
                <span>Back to {previousLabel}</span>
              </button>
              <span className="text-[11px] font-semibold text-zinc-400">
                {activeView === 'coinflip'
                  ? 'CoinFlip Predictor'
                  : activeView === 'penalty'
                  ? 'Penalty Predictor'
                  : 'Mines Predictor'}
              </span>
            </div>
          </div>
        );
      })()}

      {/* Main Scrollable Area with Pull-to-Refresh */}
      <PullToRefresh
        onRefresh={handlePullRefresh}
        disabled={
          !user ||
          showCheckout ||
          showAdmin ||
          showProfile ||
          showDisclaimer ||
          isCoinFlipBusy ||
          isMinesBusy ||
          isPenaltyBusy
        }
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain no-scrollbar"
      >
        {/* ── VIEW 1: PUBLIC PREDICTOR HUB (Two Selectable Tiles) ── */}
        {activeView === 'hub' && (
          <PredictorHub
            user={user}
            credits={credits}
            onSelectPredictor={handleNavigate}
            onOpenAuth={() => setShowAuth(true)}
            onOpenTopUp={handleOpenTopUp}
            onOpenDisclaimer={() => setShowDisclaimer(true)}
          />
        )}

        {/* ── INDEPENDENT APPLICATION MODULES (Kept mounted while signed in so tab switching never loses state or active predictions) ── */}
        {user && (
          <>
            <div className={activeView === 'coinflip' ? 'block' : 'hidden'}>
              <CoinFlipApp
                key={user.id}
                user={user}
                credits={credits}
                onConsumeCredits={handleConsumeCredits}
                connectedAccounts={connectedAccounts}
                onConnectAccount={handleConnectCoinFlipAccount}
                soundEnabled={soundEnabled}
                isActive={activeView === 'coinflip'}
                onBusyChange={setIsCoinFlipBusy}
                onOpenDisclaimer={() => setShowDisclaimer(true)}
              />
            </div>

            <div className={activeView === 'mines' ? 'block' : 'hidden'}>
              <MinesApp
                key={user.id}
                user={user}
                isAdmin={isAdmin}
                credits={credits}
                onConsumeCredits={handleConsumeCredits}
                onOpenTopUp={() => setShowCheckout(true)}
                onOpenDisclaimer={() => setShowDisclaimer(true)}
                onBusyChange={setIsMinesBusy}
                addToast={addToast}
              />
            </div>

            {penaltyMounted && (
              <div className={activeView === 'penalty' ? 'block' : 'hidden'}>
                <Suspense
                  fallback={
                    <div className="py-20 text-center text-xs text-zinc-500">
                      Loading Penalty Predictor…
                    </div>
                  }
                >
                  <PenaltyApp
                    key={user.id}
                    user={user}
                    credits={credits}
                    onCreditsSync={(nextCredits) => setCredits(nextCredits)}
                    onOpenTopUp={() => setShowCheckout(true)}
                    onOpenDisclaimer={() => setShowDisclaimer(true)}
                    onBusyChange={setIsPenaltyBusy}
                    addToast={addToast}
                  />
                </Suspense>
              </div>
            )}
          </>
        )}
      </PullToRefresh>

      {/* Floating HelpDesk Support Bot */}
      <HelpDeskBot
        supabase={supabase}
        user={user}
        credits={credits}
        onOpenTopUp={handleOpenTopUp}
        hidden={showCheckout || showAdmin || showAuth || showProfile}
      />

      {/* Shared Modals */}
      <AuthModal
        isOpen={showAuth}
        onClose={() => {
          setShowAuth(false);
          pendingViewRef.current = null;
        }}
        onAuthSuccess={handleAuthSuccess}
      />

      {user && (
        <CheckoutModal
          isOpen={showCheckout}
          onClose={() => setShowCheckout(false)}
          onPaymentSuccess={handlePaymentSuccess}
          user={user}
        />
      )}

      <DisclaimerModal
        isOpen={showDisclaimer}
        onClose={() => setShowDisclaimer(false)}
      />

      <AnimatePresence>
        {showAdmin && user && (
          <Suspense key="admin-dashboard" fallback={null}>
            <AdminDashboard
              onClose={() => setShowAdmin(false)}
              currentUserId={user.id}
              onSelfCreditsChange={(nextCredits) => setCredits(nextCredits)}
              maintenanceConfig={maintenanceConfig}
              onSaveMaintenance={handleSaveMaintenance}
              onPreviewMaintenance={() => {
                setShowAdmin(false);
                setIsPreviewingMaintenance(true);
              }}
            />
          </Suspense>
        )}
      </AnimatePresence>

      {user && (
        <UserProfileModal
          isOpen={showProfile}
          onClose={() => setShowProfile(false)}
          user={user}
          credits={credits}
          connectedAccounts={connectedAccounts}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
};

export default App;
