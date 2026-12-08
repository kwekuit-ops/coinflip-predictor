import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Volume2,
  VolumeX,
  Plus,
  ShieldCheck,
  ShieldAlert,
  Clock,
  User,
  CheckCircle2,
  AlertCircle,
  Info,
  LayoutDashboard,
  LayoutGrid,
  Coins,
  Grid3X3,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import Coin from './components/Coin';
import PredictorPanel from './components/PredictorPanel';
import PredictorHub from './components/PredictorHub';
import MinesPredictorView from './components/MinesPredictorView';
import CheckoutModal from './components/CheckoutModal';
import AuthModal from './components/AuthModal';
import AdminDashboard from './components/AdminDashboard';
import UserProfileModal from './components/UserProfileModal';
import DisclaimerModal from './components/DisclaimerModal';
import PullToRefresh from './components/PullToRefresh';
import MaintenanceScreen from './components/MaintenanceScreen';
import HelpDeskBot from './components/HelpDeskBot';
import { emailToPhone } from './utils/phone';
import { playFlipSound, playWinSound, playLossSound } from './utils/sounds';
import {
  getCachedMaintenanceConfig,
  fetchMaintenanceConfig,
  saveMaintenanceConfig,
  MAINTENANCE_STORAGE_KEY,
} from './utils/maintenanceManager';
import { supabase, isSupabaseConfigured } from './config/supabase';

const getInitialSignalTime = () => {
  const now = new Date();
  const randomMinutes = Math.floor(Math.random() * 4) + 2; // 2 to 5 minutes
  now.setMinutes(now.getMinutes() + randomMinutes);
  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

const getInitialView = () => {
  const hash = (window.location.hash || '').replace('#', '').toLowerCase();
  if (hash === 'coinflip' || hash === 'mines') return hash;
  return 'hub';
};

// ── Toast helper ──────────────────────────────────────────────
let toastId = 0;
const useToast = () => {
  const [toasts, setToasts] = useState([]);
  const addToast = useCallback((message, type = 'info', duration = 3500) => {
    const id = ++toastId;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration);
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

  // Active view: 'hub' | 'coinflip' | 'mines'
  const [activeView, setActiveView] = useState(getInitialView);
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

  // Connected per-platform accounts map (shared between CoinFlip & Mines)
  const [connectedAccounts, setConnectedAccounts] = useState({});

  // Shared token balance
  const [credits, setCredits] = useState(0);

  // CoinFlip state
  const [history, setHistory] = useState([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [result, setResult] = useState('HEAD');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [signalTime, setSignalTime] = useState(getInitialSignalTime);

  // Refs to avoid stale closures
  const creditsRef = useRef(credits);
  useEffect(() => {
    creditsRef.current = credits;
  }, [credits]);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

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
    },
    [addToast]
  );

  // ── Sync credits & connected accounts from Supabase ───────────
  const syncCloudCredits = useCallback(
    async (u) => {
      if (!supabase) return;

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
    },
    [addToast]
  );

  // ── Supabase auth listener ────────────────────────────────────
  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) syncCloudCredits(u);
      else {
        setAuthLoading(false);
        setActiveView('hub');
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setUser(u);
      if (u) syncCloudCredits(u);
      else {
        setCredits(0);
        setIsAdmin(false);
        setConnectedAccounts({});
        setActiveView('hub');
        setAuthLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [syncCloudCredits]);

  // ── Navigation handler (public Hub -> gated predictors) ───────
  const handleNavigate = useCallback(
    (viewId) => {
      if (viewId === 'hub') {
        setActiveView('hub');
        return;
      }
      if (!userRef.current) {
        pendingViewRef.current = viewId;
        addToast(
          `Sign in to launch ${viewId === 'mines' ? 'Mines Predictor' : 'CoinFlip Predictor'}`,
          'info',
          3000
        );
        setShowAuth(true);
        return;
      }
      setActiveView(viewId);
    },
    [addToast]
  );

  // ── Save connected account for a platform (shared by both engines) ──
  const handleConnectAccount = useCallback(
    async (platform, accountId) => {
      if (!userRef.current) return false;

      setConnectedAccounts((prev) => {
        const updated = { ...prev, [platform]: accountId };

        try {
          localStorage.setItem(`predictor_accounts_${userRef.current.id}`, JSON.stringify(updated));
        } catch (e) {
          console.error('LocalStorage save error:', e);
        }

        if (supabase) {
          supabase
            .from('profiles')
            .update({
              connected_accounts: updated,
              connected_platform: platform,
              connected_account_id: accountId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', userRef.current.id)
            .then(({ error }) => {
              if (error) console.warn('Supabase update profile account error:', error.message);
            });
        }

        return updated;
      });

      addToast(`${platform} linked for both CoinFlip & Mines! (#${accountId})`, 'success', 4000);
      return true;
    },
    [addToast]
  );

  // ── Sound helper ──────────────────────────────────────────────
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const playSoundEffect = useCallback((type) => {
    if (!soundEnabledRef.current) return;
    if (type === 'flip') playFlipSound();
    if (type === 'win') playWinSound();
    if (type === 'loss') playLossSound();
  }, []);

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
        colors: ['#facc15', '#34d399', '#f59e0b'],
      });
      addToast(`⚡ Payment confirmed! +${addedTokens} tokens added to your shared wallet.`, 'success', 5500);
    },
    [addToast, syncCloudCredits]
  );

  // ── Atomic server-side credit deduction (1 token for CoinFlip, 1..7 for Mines) ──
  const handleConsumeCredits = useCallback(
    async (count = 1) => {
      const needed = Math.max(1, Number(count) || 1);
      if (creditsRef.current < needed) return false;
      if (!supabase || !userRef.current) return false;

      let latestCredits = creditsRef.current;
      for (let i = 0; i < needed; i++) {
        const { data, error } = await supabase.rpc('consume_credit');
        if (error) {
          console.error('Failed to consume credit:', error.message);
          addToast('Could not verify token balance. Please try again.', 'error');
          return false;
        }
        if (!data?.ok) {
          if (typeof data?.credits === 'number') setCredits(data.credits);
          addToast('Not enough tokens available. Top up to continue.', 'error');
          return false;
        }
        latestCredits = data.credits;
      }
      setCredits(latestCredits);
      return true;
    },
    [addToast]
  );

  const handleStartPredict = useCallback(() => handleConsumeCredits(1), [handleConsumeCredits]);

  const handlePredictionTrigger = useCallback(
    (predictedSide) => {
      if (isSpinning) return;
      setIsSpinning(true);
      playSoundEffect('flip');

      setTimeout(() => {
        setResult(predictedSide);
        setIsSpinning(false);
        setHistory((prev) => [predictedSide, ...prev].slice(0, 10));
        playSoundEffect('win');
        confetti({
          particleCount: 60,
          spread: 50,
          origin: { y: 0.5 },
          colors: ['#facc15', '#f59e0b'],
        });
        const nextTime = new Date();
        const randomMinutes = Math.floor(Math.random() * 4) + 2;
        nextTime.setMinutes(nextTime.getMinutes() + randomMinutes);
        setSignalTime(nextTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }, 3000);
    },
    [isSpinning, playSoundEffect]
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
    addToast(`Welcome${display ? `, ${display}` : ''}! ☁️ Tokens synced.`, 'success', 4000);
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

      {/* Unified Top Header */}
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

          {/* Quick Predictor Switcher (desktop inline) */}
          <nav className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/8">
            {[
              { id: 'hub', label: 'Hub', Icon: LayoutGrid },
              { id: 'coinflip', label: 'CoinFlip', Icon: Coins },
              { id: 'mines', label: 'Mines', Icon: Grid3X3 },
            ].map(({ id, label, Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigate(id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                    active
                      ? 'bg-gradient-to-r from-yellow-500 to-amber-500 text-black shadow-sm'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon size={13} />
                  <span>{label}</span>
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
                      ? 'bg-yellow-500/15 border-yellow-500/30 text-yellow-400'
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
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-xs font-black flex items-center gap-1.5 shadow-[0_4px_16px_rgba(234,179,8,0.28)] active:scale-[0.98]"
              >
                <User size={14} />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Predictor Switcher bar */}
        <div className="sm:hidden px-3 pb-2.5">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/8">
            {[
              { id: 'hub', label: 'Hub', Icon: LayoutGrid },
              { id: 'coinflip', label: 'CoinFlip', Icon: Coins },
              { id: 'mines', label: 'Mines', Icon: Grid3X3 },
            ].map(({ id, label, Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigate(id)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all ${
                    active
                      ? 'bg-gradient-to-r from-yellow-500 to-amber-500 text-black'
                      : 'text-zinc-400'
                  }`}
                >
                  <Icon size={12} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Scrollable Area with Pull-to-Refresh */}
      <PullToRefresh
        onRefresh={handlePullRefresh}
        disabled={!user || showCheckout || showAdmin || showProfile || showDisclaimer || isSpinning}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain no-scrollbar"
      >
        {/* ── VIEW 1: PUBLIC PREDICTOR HUB ── */}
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

        {/* ── VIEW 2: COINFLIP PREDICTOR ── */}
        {activeView === 'coinflip' && user && (
          <>
            <section className="relative grid-bg flex items-center justify-center px-3 py-2 sm:py-6 min-h-[26dvh] sm:min-h-[30dvh] max-h-[36dvh] sm:max-h-none">
              <div
                className="absolute top-0 inset-x-0 h-16 sm:h-24 bg-gradient-to-b from-[#08080a] to-transparent pointer-events-none z-10"
                aria-hidden
              />
              <Coin result={result} isSpinning={isSpinning} />
              <div
                className="absolute bottom-0 inset-x-0 h-20 sm:h-32 bg-gradient-to-t from-[#08080a] via-[#08080a]/90 to-transparent pointer-events-none z-10"
                aria-hidden
              />
            </section>

            <section className="px-3 sm:px-4 pb-16 safe-bottom">
              <div className="w-full max-w-md mx-auto space-y-2.5 sm:space-y-3">
                <PredictorPanel
                  history={history}
                  credits={credits}
                  onStartPredict={handleStartPredict}
                  onPredict={handlePredictionTrigger}
                  connectedAccounts={connectedAccounts}
                  onConnectAccount={handleConnectAccount}
                />

                <div className="glass-card rounded-xl px-3.5 py-3 sm:px-4 flex items-center gap-3">
                  <div className="shrink-0 w-10 h-10 rounded-lg bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center">
                    <Clock className="w-4 h-4 text-yellow-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-zinc-500 font-medium">Time to play</p>
                    <p className="text-sm font-bold text-white">{signalTime}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 px-3 py-2 rounded-xl border bg-emerald-500/5 border-emerald-500/15 text-emerald-500 text-[10px] font-medium justify-between">
                  <span className="truncate">☁️ Synced · {emailToPhone(user.email)}</span>
                  {Object.keys(connectedAccounts || {}).length > 0 && (
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-md bg-yellow-500/15 text-yellow-300 border border-yellow-500/30 shrink-0">
                      {Object.keys(connectedAccounts).length} Platform
                      {Object.keys(connectedAccounts).length > 1 ? 's' : ''} Linked
                    </span>
                  )}
                </div>

                <div className="pt-1 pb-2 flex flex-col items-center gap-1.5 text-[10px] text-zinc-500">
                  <div className="flex items-center justify-center gap-1.5 font-medium">
                    <ShieldCheck size={12} className="text-zinc-500 shrink-0" />
                    <span>For entertainment &amp; simulation purposes only</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDisclaimer(true)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-400 hover:text-amber-400 underline underline-offset-2 transition-colors"
                  >
                    <ShieldAlert size={11} className="text-amber-500/90" />
                    <span>Read Full Legal &amp; Risk Disclaimer (18+)</span>
                  </button>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ── VIEW 3: MINES PREDICTOR ── */}
        {activeView === 'mines' && user && (
          <MinesPredictorView
            credits={credits}
            onConsumeCredits={handleConsumeCredits}
            onOpenTopUp={() => setShowCheckout(true)}
            connectedAccounts={connectedAccounts}
            onConnectAccount={handleConnectAccount}
            soundEnabled={soundEnabled}
            addToast={addToast}
          />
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
          <AdminDashboard
            onClose={() => setShowAdmin(false)}
            currentUserId={user.id}
            maintenanceConfig={maintenanceConfig}
            onSaveMaintenance={handleSaveMaintenance}
            onPreviewMaintenance={() => {
              setShowAdmin(false);
              setIsPreviewingMaintenance(true);
            }}
          />
        )}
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
      </AnimatePresence>
    </div>
  );
};

export default App;
