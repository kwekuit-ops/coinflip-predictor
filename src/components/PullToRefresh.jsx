import { useState, useRef, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';

const THRESHOLD = 64;
const MAX_PULL = 96;

/**
 * Native-feeling in-app pull-to-refresh wrapper for scrollable main content.
 * Triggers `onRefresh` when the user pulls down from the top (scrollTop === 0).
 */
const PullToRefresh = ({ onRefresh, disabled = false, className = '', children }) => {
  const containerRef = useRef(null);
  const startYRef = useRef(null);
  const pullingRef = useRef(false);

  const [pullY, setPullY] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleTouchStart = useCallback(
    (e) => {
      if (disabled || refreshing) return;
      const el = containerRef.current;
      if (!el || el.scrollTop > 0) return;
      if (e.touches.length !== 1) return;
      startYRef.current = e.touches[0].clientY;
      pullingRef.current = true;
      setIsPulling(true);
    },
    [disabled, refreshing]
  );

  const handleTouchMove = useCallback(
    (e) => {
      if (!pullingRef.current || startYRef.current === null || disabled || refreshing) return;
      const el = containerRef.current;
      if (!el || el.scrollTop > 0) {
        pullingRef.current = false;
        setIsPulling(false);
        setPullY(0);
        return;
      }

      const delta = e.touches[0].clientY - startYRef.current;
      if (delta <= 0) {
        setPullY(0);
        return;
      }

      // Rubber-band resistance
      const damped = Math.min(MAX_PULL, delta * 0.45);
      setPullY(damped);
    },
    [disabled, refreshing]
  );

  const handleTouchEnd = useCallback(async () => {
    if (!pullingRef.current) return;
    pullingRef.current = false;
    setIsPulling(false);
    startYRef.current = null;

    if (pullY >= THRESHOLD && onRefresh && !refreshing) {
      setRefreshing(true);
      setPullY(52);
      const started = Date.now();
      try {
        await onRefresh();
      } finally {
        const elapsed = Date.now() - started;
        if (elapsed < 450) {
          await new Promise((r) => setTimeout(r, 450 - elapsed));
        }
        setRefreshing(false);
        setPullY(0);
      }
    } else {
      setPullY(0);
    }
  }, [pullY, onRefresh, refreshing]);

  const readyToRelease = pullY >= THRESHOLD;
  const progress = Math.min(1, pullY / THRESHOLD);

  return (
    <main
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`relative ${className}`}
    >
      {/* Pull-to-refresh indicator */}
      <div
        aria-hidden={!refreshing && pullY < 8}
        className="pointer-events-none sticky top-0 z-30 flex justify-center overflow-visible"
        style={{
          height: 0,
        }}
      >
        <div
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-900/95 border border-white/10 shadow-xl backdrop-blur-md text-[11px] font-semibold text-zinc-200 transition-opacity duration-150"
          style={{
            transform: `translateY(${Math.max(-44, pullY - 36)}px)`,
            opacity: refreshing ? 1 : progress,
            transition: isPulling ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
          }}
        >
          <RefreshCw
            size={13}
            className={`text-blue-400 ${refreshing ? 'animate-spin' : ''}`}
            style={
              refreshing
                ? undefined
                : { transform: `rotate(${Math.round(progress * 270)}deg)` }
            }
          />
          <span>
            {refreshing
              ? 'Refreshing…'
              : readyToRelease
              ? 'Release to refresh'
              : 'Pull to refresh'}
          </span>
        </div>
      </div>

      {/* Content shifted smoothly with the pull gesture */}
      <div
        style={{
          transform: pullY > 0 ? `translateY(${pullY}px)` : 'none',
          transition: isPulling ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {children}
      </div>
    </main>
  );
};

export default PullToRefresh;
