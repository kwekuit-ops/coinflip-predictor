import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  X, Users, Zap, RefreshCw, Shield, ShieldOff,
  Edit3, Check, ChevronLeft, AlertCircle, Loader2,
  Coins, CheckCircle2, Search, Link2, LifeBuoy,
  ShieldAlert, Eye, Power
} from 'lucide-react';
import { supabase } from '../config/supabase';
import { emailToPhone } from '../utils/phone';
import {
  fetchAllSupportTickets,
  resolveSupportTicket,
} from '../utils/supportManager';
import PenaltyAdminPanel from './PenaltyAdminPanel';

// ── Stat Card ────────────────────────────────────────────────
const StatCard = ({ icon: Icon, label, value, color = 'blue' }) => {
  const colors = {
    blue: 'bg-blue-500/10 border-blue-500/20 text-blue-400',
    emerald: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    amber: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
  };
  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-2xl border ${colors[color]}`}>
      <div className="w-9 h-9 rounded-xl bg-black/30 flex items-center justify-center shrink-0">
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold opacity-70 uppercase tracking-wider">{label}</p>
        <p className="text-xl font-black font-display leading-tight">{value}</p>
      </div>
    </div>
  );
};

const AdminDashboard = ({
  onClose,
  currentUserId,
  onSelfCreditsChange,
  maintenanceConfig,
  onSaveMaintenance,
  onPreviewMaintenance,
}) => {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Tabs: 'users' | 'transactions' | 'support' | 'system'
  const [activeTab, setActiveTab] = useState('users');
  const [txFilter, setTxFilter] = useState('all'); // 'all' | 'approved' | 'pending' | 'failed'
  const [searchQuery, setSearchQuery] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [processingTxId, setProcessingTxId] = useState(null);

  // Support tickets state
  const [tickets, setTickets] = useState([]);
  const [resolvingTicketId, setResolvingTicketId] = useState(null);

  // Maintenance settings form state (synced automatically with incoming maintenanceConfig updates)
  const [prevMaintKey, setPrevMaintKey] = useState(
    () => `${maintenanceConfig?.enabled}|${maintenanceConfig?.updatedAt || ''}`
  );
  const [maintEnabled, setMaintEnabled] = useState(Boolean(maintenanceConfig?.enabled));
  const [maintMessage, setMaintMessage] = useState(maintenanceConfig?.message || '');
  const [maintEta, setMaintEta] = useState(maintenanceConfig?.estimatedTime || '');
  const [savingMaint, setSavingMaint] = useState(false);
  const [maintSavedNotice, setMaintSavedNotice] = useState('');
  const noticeTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showMaintNotice = (msg) => {
    setMaintSavedNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setMaintSavedNotice(''), 4500);
  };

  const currentMaintKey = `${maintenanceConfig?.enabled}|${maintenanceConfig?.updatedAt || ''}`;
  if (maintenanceConfig && currentMaintKey !== prevMaintKey) {
    setPrevMaintKey(currentMaintKey);
    setMaintEnabled(Boolean(maintenanceConfig.enabled));
    setMaintMessage(maintenanceConfig.message || '');
    setMaintEta(maintenanceConfig.estimatedTime || '');
  }

  const pendingCount = transactions.filter((t) => t.status === 'pending').length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'resolved').length;

  const fetchProfiles = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const { data, error: rpcErr } = await supabase.rpc('get_all_profiles');
      if (rpcErr) throw rpcErr;
      setProfiles(data || []);
    } catch (err) {
      setError(err.message || 'Failed to load users.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const fetchTransactions = useCallback(async (silent = false) => {
    // Only set loading if this is the primary/visible fetch
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const { data, error: txErr } = await supabase
        .from('momo_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
        
      if (txErr) throw txErr;
      setTransactions(data || []);
    } catch (err) {
      setError(err.message || 'Failed to load transactions.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // On mount: load profiles, transactions, and support tickets cleanly
  useEffect(() => {
    let cancelled = false;

    const initLoad = async () => {
      try {
        const [{ data: profData, error: rpcErr }, { data: txData }, ticketList] = await Promise.all([
          supabase.rpc('get_all_profiles'),
          supabase
            .from('momo_transactions')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100),
          fetchAllSupportTickets(supabase),
        ]);
        if (rpcErr) throw rpcErr;
        if (!cancelled) {
          setProfiles(profData || []);
          setTransactions(txData || []);
          setTickets(ticketList || []);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || 'Failed to load admin data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    initLoad();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchTickets = useCallback(async () => {
    setRefreshing(true);
    try {
      const list = await fetchAllSupportTickets(supabase);
      setTickets(list || []);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const handleResolveTicket = async (ticketId) => {
    setResolvingTicketId(ticketId);
    try {
      await resolveSupportTicket(supabase, ticketId);
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, status: 'resolved' } : t)));
    } finally {
      setResolvingTicketId(null);
    }
  };

  const handleSaveMaintForm = async (e) => {
    e?.preventDefault();
    if (!onSaveMaintenance) return;
    setSavingMaint(true);
    setMaintSavedNotice('');
    try {
      const res = await onSaveMaintenance({
        enabled: maintEnabled,
        message: maintMessage,
        estimatedTime: maintEta,
      });
      const baseMsg = maintEnabled
        ? 'Maintenance Mode is ON'
        : 'Maintenance Mode is OFF (Site Live)';
      showMaintNotice(
        res && res.syncedToCloud === false
          ? `${baseMsg} (local only — run SUPABASE_HUB_SETUP.sql for global sync)`
          : baseMsg
      );
    } finally {
      setSavingMaint(false);
    }
  };

  const handleQuickToggleMaint = async () => {
    if (!onSaveMaintenance) return;
    const next = !maintEnabled;
    setMaintEnabled(next);
    setSavingMaint(true);
    setMaintSavedNotice('');
    try {
      const res = await onSaveMaintenance({
        enabled: next,
        message: maintMessage,
        estimatedTime: maintEta,
      });
      const baseMsg = next ? 'Maintenance Mode activated' : 'Platform is live again';
      showMaintNotice(
        res && res.syncedToCloud === false
          ? `${baseMsg} (local only — run SUPABASE_HUB_SETUP.sql for global sync)`
          : baseMsg
      );
    } finally {
      setSavingMaint(false);
    }
  };

  const handleSelectTab = (tab) => {
    setActiveTab(tab);
    if (tab === 'transactions') fetchTransactions(true);
    if (tab === 'support') fetchTickets();
  };

  const handleRefresh = () => {
    if (activeTab === 'users') {
      fetchProfiles(true);
      supabase
        .from('momo_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)
        .then(({ data }) => setTransactions(data || []));
    } else if (activeTab === 'transactions') {
      fetchTransactions(true);
    } else if (activeTab === 'support') {
      fetchTickets();
    }
  };

  const totalTokens = profiles.reduce((sum, p) => sum + (p.credits || 0), 0);

  const handleSaveCredits = async (profileId) => {
    const parsed = parseInt(editValue, 10);
    if (isNaN(parsed) || parsed < 0) return;
    setSaving(true);
    try {
      const { error: rpcErr } = await supabase.rpc('admin_set_credits', {
        target_id: profileId,
        new_credits: parsed,
      });
      if (rpcErr) throw rpcErr;
      setProfiles((prev) =>
        prev.map((p) => (p.id === profileId ? { ...p, credits: parsed } : p))
      );
      if (profileId === currentUserId) {
        onSelfCreditsChange?.(parsed);
      }
      setEditingId(null);
    } catch (err) {
      setError('Failed to update credits: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAdmin = async (profileId) => {
    setTogglingId(profileId);
    try {
      const { error: rpcErr } = await supabase.rpc('admin_toggle_admin', {
        target_id: profileId,
      });
      if (rpcErr) throw rpcErr;
      setProfiles((prev) =>
        prev.map((p) => (p.id === profileId ? { ...p, is_admin: !p.is_admin } : p))
      );
    } catch (err) {
      setError('Failed to toggle admin: ' + err.message);
    } finally {
      setTogglingId(null);
    }
  };

  const handleTransactionAction = async (txId, action) => {
    setProcessingTxId(txId);
    setError('');
    try {
      if (action === 'approve') {
        const { error: rpcErr } = await supabase.rpc('admin_approve_momo', { target_tx_id: txId });
        if (rpcErr) throw rpcErr;
      } else {
        const { data: updatedRows, error: updateErr } = await supabase
          .from('momo_transactions')
          .update({ status: 'rejected', updated_at: new Date().toISOString() })
          .eq('id', txId)
          .eq('status', 'pending')
          .select('id');
        if (updateErr) throw updateErr;
        if (!updatedRows || updatedRows.length === 0) {
          fetchTransactions(true);
          throw new Error('Transaction is no longer pending (it may have already been paid).');
        }
      }
      
      // Update status locally
      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      setTransactions((prev) =>
        prev.map((t) => (t.id === txId ? { ...t, status: nextStatus } : t))
      );
      
      // If approved, refresh profiles so the new tokens show up in stats
      if (action === 'approve') fetchProfiles(true);
      
    } catch (err) {
      setError(`Failed to ${action} transaction: ${err.message}`);
    } finally {
      setProcessingTxId(null);
    }
  };

  const formatDate = (ts) => {
    if (!ts) return '—';
    return new Date(ts).toLocaleDateString([], { day: 'numeric', month: 'short', year: '2-digit' });
  };

  const filteredProfiles = profiles.filter(p => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const phone = p.email ? emailToPhone(p.email).toLowerCase() : p.id.toLowerCase();
    const platform = (p.connected_platform || '').toLowerCase();
    const accId = (p.connected_account_id || '').toLowerCase();
    return phone.includes(q) || platform.includes(q) || accId.includes(q);
  });

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[150] bg-[#08080a] flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 border-b border-white/5 bg-black/40 backdrop-blur-md px-4 py-3 safe-top flex items-center gap-3">
        <button
          type="button"
          onClick={onClose}
          className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="font-display text-base font-bold text-white">Admin Dashboard</h2>
          <p className="text-[10px] text-zinc-500">{profiles.length} registered users</p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={refreshing}
          className="touch-target w-10 h-10 rounded-xl bg-white/5 border border-white/8 flex items-center justify-center text-zinc-400 hover:text-white transition-colors disabled:opacity-50"
          aria-label="Refresh"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Tabs */}
      <div className="shrink-0 px-4 pt-3 grid grid-cols-5 gap-1.5">
        <button
          onClick={() => handleSelectTab('users')}
          className={`py-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider rounded-xl border transition-colors ${
            activeTab === 'users'
              ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/35'
              : 'bg-white/5 text-zinc-500 border-transparent hover:text-zinc-300'
          }`}
        >
          Users
        </button>
        <button
          onClick={() => handleSelectTab('transactions')}
          className={`py-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider rounded-xl border transition-colors relative ${
            activeTab === 'transactions'
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
              : 'bg-white/5 text-zinc-500 border-transparent hover:text-zinc-300'
          }`}
        >
          MoMo
          {pendingCount > 0 && (
            <span className="inline-flex items-center justify-center ml-1 min-w-[15px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-black">
              {pendingCount}
            </span>
          )}
        </button>
        <button
          onClick={() => handleSelectTab('penalty')}
          className={`py-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider rounded-xl border transition-colors ${
            activeTab === 'penalty'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
              : 'bg-white/5 text-zinc-500 border-transparent hover:text-zinc-300'
          }`}
        >
          Penalty
        </button>
        <button
          onClick={() => handleSelectTab('support')}
          className={`py-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider rounded-xl border transition-colors relative ${
            activeTab === 'support'
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
              : 'bg-white/5 text-zinc-500 border-transparent hover:text-zinc-300'
          }`}
        >
          Support
          {openTicketsCount > 0 && (
            <span className="inline-flex items-center justify-center ml-1 min-w-[15px] h-4 px-1 rounded-full bg-yellow-500 text-black text-[9px] font-black">
              {openTicketsCount}
            </span>
          )}
        </button>
        <button
          onClick={() => handleSelectTab('system')}
          className={`py-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider rounded-xl border transition-colors relative ${
            activeTab === 'system'
              ? 'bg-red-500/20 text-red-300 border-red-500/35'
              : 'bg-white/5 text-zinc-500 border-transparent hover:text-zinc-300'
          }`}
        >
          System
          {maintEnabled && (
            <span className="inline-block ml-1 w-2 h-2 rounded-full bg-red-400 animate-pulse" />
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-4">

        {/* Stats */}
        <div className="grid grid-cols-2 gap-2">
          <StatCard icon={Users} label="Total Users" value={profiles.length} color="blue" />
          <StatCard icon={Coins} label="Tokens in Use" value={totalTokens} color="amber" />
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            <AlertCircle size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Lists */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-zinc-600">
            <Loader2 size={24} className="animate-spin" />
            <p className="text-sm">Loading…</p>
          </div>
        )}
        
        {!loading && activeTab === 'users' && (
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                placeholder="Search by phone number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-blue-500/50 focus:bg-white/10 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {profiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-zinc-600">
                <Users size={28} />
                <p className="text-sm">No users yet</p>
              </div>
            ) : filteredProfiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-zinc-600">
                <Search size={28} />
                <p className="text-sm">No users found</p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[10px] font-semibold text-zinc-600 uppercase tracking-wider px-1">
                  {searchQuery ? `Search Results (${filteredProfiles.length})` : 'All Users'}
                </p>

                {filteredProfiles.map((profile) => {
              const phone = profile.email ? emailToPhone(profile.email) : profile.id.slice(0, 8) + '…';
              const isEditing = editingId === profile.id;
              const isMe = profile.id === currentUserId;

              return (
                <motion.div
                  key={profile.id}
                  layout
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    profile.is_admin
                      ? 'bg-blue-500/5 border-blue-500/20'
                      : 'bg-white/[0.03] border-white/8'
                  }`}
                >
                  {/* User info row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-white font-display truncate">
                          {phone}
                        </span>
                        {profile.is_admin && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 uppercase tracking-wide">
                            Admin
                          </span>
                        )}
                        {isMe && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wide">
                            You
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-zinc-600 mt-0.5">
                        Last active: {formatDate(profile.updated_at)}
                      </p>
                      {profile.connected_accounts && typeof profile.connected_accounts === 'object' && Object.keys(profile.connected_accounts).length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mt-1 text-[10px] text-emerald-400 font-mono">
                          {Object.entries(profile.connected_accounts).map(([pName, pId]) => (
                            <span key={pName} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20">
                              <Link2 size={10} className="shrink-0" />
                              <strong className="text-white font-sans">{pName}:</strong> #{pId}
                            </span>
                          ))}
                        </div>
                      ) : (profile.connected_platform || profile.connected_account_id) ? (
                        <div className="flex items-center gap-1.5 mt-1 text-[10px] text-emerald-400 font-mono">
                          <Link2 size={11} className="shrink-0" />
                          <span>{profile.connected_platform || 'Linked'}: #{profile.connected_account_id}</span>
                        </div>
                      ) : null}
                    </div>

                    {/* Toggle admin */}
                    {!isMe && (
                      <button
                        type="button"
                        onClick={() => handleToggleAdmin(profile.id)}
                        disabled={togglingId === profile.id}
                        className={`shrink-0 w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                          profile.is_admin
                            ? 'bg-blue-500/15 border-blue-500/30 text-blue-400 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400'
                            : 'bg-white/5 border-white/10 text-zinc-600 hover:bg-blue-500/10 hover:border-blue-500/20 hover:text-blue-400'
                        }`}
                        title={profile.is_admin ? 'Remove admin' : 'Make admin'}
                      >
                        {togglingId === profile.id
                          ? <Loader2 size={13} className="animate-spin" />
                          : profile.is_admin ? <ShieldOff size={13} /> : <Shield size={13} />
                        }
                      </button>
                    )}
                  </div>

                  {/* Credits row */}
                  <div className="flex items-center gap-2">
                    <div className="flex-1 flex items-center gap-2 bg-black/30 rounded-xl px-3 py-2 border border-white/5">
                      <Zap size={12} className="text-blue-400 shrink-0" />
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="flex-1 bg-transparent text-sm font-bold text-white outline-none min-w-0"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveCredits(profile.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                        />
                      ) : (
                        <span className="flex-1 text-sm font-bold text-white tabular-nums">
                          {profile.credits} tokens
                        </span>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveCredits(profile.id)}
                          disabled={saving}
                          className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 transition-colors"
                        >
                          {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-zinc-500"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => { setEditingId(profile.id); setEditValue(String(profile.credits)); }}
                        className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-zinc-500 hover:text-white hover:bg-white/10 transition-colors"
                        title="Edit tokens"
                      >
                        <Edit3 size={14} />
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
              </div>
            )}
          </div>
        )}
        {!loading && activeTab === 'transactions' && (() => {
          const filteredTx = transactions.filter((t) => {
            if (txFilter === 'all') return true;
            if (txFilter === 'failed') return t.status === 'failed' || t.status === 'rejected';
            return t.status === txFilter;
          });

          return (
            <div className="space-y-3">
              {/* Filter pills */}
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { id: 'all', label: `All (${transactions.length})` },
                  { id: 'approved', label: 'Paid' },
                  { id: 'pending', label: `Pending (${pendingCount})` },
                  { id: 'failed', label: 'Failed' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTxFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border transition-colors shrink-0 ${
                      txFilter === f.id
                        ? 'bg-white/15 border-white/25 text-white'
                        : 'bg-white/[0.03] border-white/8 text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredTx.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 gap-2 text-zinc-600">
                  <CheckCircle2 size={28} className="text-zinc-700" />
                  <p className="text-sm">No transactions found</p>
                </div>
              ) : (
                filteredTx.map((tx) => {
                  const isProcessing = processingTxId === tx.id;
                  const isPending = tx.status === 'pending';
                  const isApproved = tx.status === 'approved';
                  const cardTone = isApproved
                    ? 'bg-emerald-500/5 border-emerald-500/20'
                    : isPending
                    ? 'bg-amber-500/5 border-amber-500/20'
                    : 'bg-red-500/5 border-red-500/20';

                  return (
                    <motion.div
                      key={tx.id}
                      layout
                      className={`rounded-2xl border p-3.5 space-y-3 ${cardTone}`}
                    >
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-white font-display">{tx.momo_phone}</span>
                            {tx.channel && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-zinc-200 uppercase">
                                {tx.channel}
                              </span>
                            )}
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                                isApproved
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : isPending
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-red-500/20 text-red-300'
                              }`}
                            >
                              {isApproved ? 'Paid' : tx.status}
                            </span>
                          </div>
                          <p className="text-[10px] text-zinc-400 font-mono mt-1 truncate">
                            {tx.external_ref || tx.tx_id}
                          </p>
                          <p className="text-[10px] text-zinc-500 mt-0.5">
                            {formatDate(tx.created_at)} • User: {tx.user_id?.slice(0, 8)}…
                            {tx.provider === 'moolre' ? ' • Moolre' : ''}
                          </p>
                          {tx.failure_reason && !isApproved && (
                            <p className="text-[10px] text-red-400/90 mt-1">{tx.failure_reason}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-yellow-400">₵{tx.amount_ghs}</p>
                          <p className="text-[10px] font-bold text-zinc-400">+{tx.tokens} tokens</p>
                        </div>
                      </div>

                      {isPending && (
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => handleTransactionAction(tx.id, 'reject')}
                            disabled={isProcessing}
                            className="flex-1 py-2 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-[11px] font-bold uppercase tracking-wider hover:bg-red-500/20 transition-colors disabled:opacity-50"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => handleTransactionAction(tx.id, 'approve')}
                            disabled={isProcessing}
                            className="flex-1 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[11px] font-bold uppercase tracking-wider hover:bg-emerald-500/20 transition-colors disabled:opacity-50 flex justify-center items-center gap-2"
                          >
                            {isProcessing && <Loader2 size={12} className="animate-spin" />}
                            Manual Approve
                          </button>
                        </div>
                      )}
                    </motion.div>
                  );
                })
              )}
            </div>
          );
        })()}

        {/* ── PENALTY SCREENSHOT PREDICTOR ADMIN TAB ── */}
        {!loading && activeTab === 'penalty' && <PenaltyAdminPanel />}

        {/* ── SUPPORT TICKETS TAB ── */}
        {!loading && activeTab === 'support' && (
          <div className="space-y-3">
            {tickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2 text-zinc-600">
                <LifeBuoy size={28} />
                <p className="text-sm">No support tickets yet</p>
              </div>
            ) : (
              tickets.map((t) => {
                const isResolved = t.status === 'resolved';
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-3.5 space-y-2.5 ${
                      isResolved
                        ? 'bg-white/[0.02] border-white/8 opacity-75'
                        : 'bg-yellow-500/5 border-yellow-500/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-yellow-400">{t.id}</span>
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-white/10 text-zinc-200 uppercase">
                            {t.category || 'Support'}
                          </span>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase ${
                              isResolved
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {isResolved ? 'Resolved' : 'Open'}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-500 mt-1">
                          From: {t.user_email || 'Guest'}
                          {t.phone_number ? ` · Ref/Phone: ${t.phone_number}` : ''} · {formatDate(t.created_at)}
                        </p>
                      </div>
                      {!isResolved && (
                        <button
                          type="button"
                          onClick={() => handleResolveTicket(t.id)}
                          disabled={resolvingTicketId === t.id}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold uppercase tracking-wider shrink-0 disabled:opacity-50"
                        >
                          {resolvingTicketId === t.id ? 'Saving…' : 'Mark Resolved'}
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">{t.message}</p>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ── SYSTEM / MAINTENANCE MODE TAB ── */}
        {!loading && activeTab === 'system' && (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border p-4 space-y-4 ${
                maintEnabled
                  ? 'bg-red-500/8 border-red-500/30'
                  : 'bg-emerald-500/5 border-emerald-500/20'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      maintEnabled
                        ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    }`}
                  >
                    <ShieldAlert size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-white">
                      Maintenance Mode
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      {maintEnabled
                        ? 'Platform is currently ON HOLD for non-admin users'
                        : 'Platform is LIVE & accepting predictions and top-ups'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleQuickToggleMaint}
                  disabled={savingMaint}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 border transition-all disabled:opacity-50 ${
                    maintEnabled
                      ? 'bg-emerald-500 text-black border-emerald-400'
                      : 'bg-red-500 text-white border-red-400'
                  }`}
                >
                  <Power size={13} />
                  <span>{maintEnabled ? 'Turn OFF' : 'Turn ON'}</span>
                </button>
              </div>

              <form onSubmit={handleSaveMaintForm} className="space-y-3 pt-2 border-t border-white/10">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                    Maintenance Notice Message
                  </label>
                  <textarea
                    rows={3}
                    value={maintMessage}
                    onChange={(e) => setMaintMessage(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/40 resize-none"
                    placeholder="Explain why the platform is temporarily paused..."
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
                    Estimated Completion Time
                  </label>
                  <input
                    type="text"
                    value={maintEta}
                    onChange={(e) => setMaintEta(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-yellow-500/40"
                    placeholder="e.g. Within 30 – 45 Minutes"
                  />
                </div>

                {maintSavedNotice && (
                  <p className="text-xs font-semibold text-emerald-400">{maintSavedNotice}</p>
                )}

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={savingMaint}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-xs font-black disabled:opacity-50"
                  >
                    {savingMaint ? 'Saving…' : 'Save Maintenance Settings'}
                  </button>
                  {onPreviewMaintenance && (
                    <button
                      type="button"
                      onClick={onPreviewMaintenance}
                      className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-zinc-300 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Eye size={13} />
                      <span>Preview</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default AdminDashboard;
