/**
 * Site-wide Maintenance Mode Manager
 * Uses Supabase `site_settings` table when available, with instant localStorage & event sync.
 */

export const DEFAULT_MAINTENANCE_CONFIG = {
  enabled: false,
  message:
    'FlipCord Predictor Hub is temporarily on hold for scheduled upgrades, signal calibration, and database maintenance. Services will resume shortly.',
  estimatedTime: 'Within 30 – 45 Minutes',
  updatedAt: new Date().toISOString(),
};

export const MAINTENANCE_STORAGE_KEY = 'flipcord_maintenance_config';

export function getCachedMaintenanceConfig() {
  try {
    const raw = localStorage.getItem(MAINTENANCE_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_MAINTENANCE_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_MAINTENANCE_CONFIG };
}

export async function fetchMaintenanceConfig(supabase) {
  let latest = getCachedMaintenanceConfig();
  if (!supabase) return latest;

  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value, updated_at')
      .eq('key', 'maintenance')
      .maybeSingle();

    if (!error && data?.value) {
      latest = {
        enabled: Boolean(data.value.enabled),
        message: data.value.message || DEFAULT_MAINTENANCE_CONFIG.message,
        estimatedTime: data.value.estimatedTime || DEFAULT_MAINTENANCE_CONFIG.estimatedTime,
        updatedAt: data.updated_at || data.value.updatedAt || new Date().toISOString(),
      };
      try {
        localStorage.setItem(MAINTENANCE_STORAGE_KEY, JSON.stringify(latest));
      } catch {
        // Ignore quota errors
      }
      return latest;
    }
  } catch {
    // Table may not exist yet — gracefully fall back to local cache
  }

  return latest;
}

export async function saveMaintenanceConfig(supabase, config) {
  const updated = {
    enabled: Boolean(config.enabled),
    message: config.message?.trim() || DEFAULT_MAINTENANCE_CONFIG.message,
    estimatedTime: config.estimatedTime?.trim() || DEFAULT_MAINTENANCE_CONFIG.estimatedTime,
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(MAINTENANCE_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota errors
  }
  window.dispatchEvent(new CustomEvent('flipcord_maintenance_updated', { detail: updated }));

  let syncedToCloud = false;
  if (supabase) {
    try {
      const { error } = await supabase.from('site_settings').upsert({
        key: 'maintenance',
        value: updated,
        updated_at: updated.updatedAt,
      });
      if (!error) syncedToCloud = true;
    } catch {
      // Fallback to local state if site_settings table is not yet created
    }
  }

  return { success: true, syncedToCloud, config: updated };
}
