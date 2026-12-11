import { RefreshCw, ShieldAlert, Clock, Lock, ShieldCheck } from 'lucide-react';

export default function MaintenanceScreen({
  maintenanceConfig,
  onRefresh,
  isRefreshing,
  onOpenAdminSignIn,
  onSignOut,
  isPreview = false,
  onExitPreview,
}) {
  return (
    <div className="app-shell fixed inset-0 z-[180] flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-md glass-card rounded-3xl p-6 sm:p-8 text-center space-y-5 border border-yellow-500/25 shadow-2xl">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 text-[10px] font-bold uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse" />
          <span>System On Hold · Scheduled Maintenance</span>
        </div>

        <div className="w-16 h-16 rounded-2xl bg-yellow-500/15 border border-yellow-500/25 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8 text-yellow-400" />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl font-black text-white tracking-tight">
            Platform Temporarily On Hold
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
            {maintenanceConfig?.message ||
              'FlipCord Predictor Hub is currently undergoing scheduled upgrades and algorithm calibration.'}
          </p>
        </div>

        {maintenanceConfig?.estimatedTime && (
          <div className="rounded-2xl bg-yellow-500/5 border border-yellow-500/20 px-4 py-3 flex items-center justify-center gap-3">
            <Clock className="w-4 h-4 text-yellow-400 shrink-0" />
            <div className="text-left">
              <p className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                Estimated Completion
              </p>
              <p className="text-sm font-bold text-white">{maintenanceConfig.estimatedTime}</p>
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-white/[0.02] border border-white/8 p-3.5 text-left space-y-2 text-[11px] text-zinc-400">
          <div className="flex items-start gap-2">
            <ShieldCheck size={14} className="text-emerald-400 shrink-0 mt-0.5" />
            <span>All user token balances and linked accounts remain safe and preserved.</span>
          </div>
          <div className="flex items-start gap-2">
            <Lock size={14} className="text-yellow-400 shrink-0 mt-0.5" />
            <span>CoinFlip &amp; Mines predictions and MoMo top-ups are paused until maintenance finishes.</span>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          {isPreview && onExitPreview ? (
            <button
              type="button"
              onClick={onExitPreview}
              className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black text-sm active:scale-[0.98] transition-all"
            >
              Exit Maintenance Preview
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-black text-sm active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} />
                <span>{isRefreshing ? 'Checking Status…' : 'Check Status Again'}</span>
              </button>

              {onOpenAdminSignIn && (
                <button
                  type="button"
                  onClick={onOpenAdminSignIn}
                  className="w-full py-2 text-xs font-semibold text-zinc-500 hover:text-yellow-400 transition-colors"
                >
                  Admin Sign In
                </button>
              )}

              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full py-2 text-xs font-semibold text-zinc-500 hover:text-red-400 transition-colors"
                >
                  Sign Out / Switch Account
                </button>
              )}
            </>
          )}
        </div>

        <p className="text-[10px] text-zinc-600 uppercase tracking-widest font-semibold">
          FlipCord Predictor Hub
        </p>
      </div>
    </div>
  );
}
