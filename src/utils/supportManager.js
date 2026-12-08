/**
 * Support Ticket Manager for FlipCord HelpDesk
 * Persists tickets to Supabase `support_tickets` when configured, with local fallback.
 */

const STORAGE_KEY = 'flipcord_support_tickets_cache';

export function getCachedSupportTickets() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveCachedSupportTickets(tickets) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tickets));
  } catch {
    // Ignore storage quota errors
  }
}

export async function submitSupportTicket(
  supabase,
  {
    userId = null,
    userContact = 'guest@flippcord.fun',
    category = 'Payment Issue',
    message = '',
    referenceId = '',
    phoneNumber = '',
  }
) {
  const ticketId = 'TKT-' + Math.random().toString(36).substring(2, 8).toUpperCase();
  const timestamp = new Date().toISOString();

  const newTicket = {
    id: ticketId,
    user_id: userId,
    user_email: userContact,
    category,
    message,
    reference_id: referenceId,
    phone_number: phoneNumber,
    status: 'open',
    created_at: timestamp,
  };

  const existing = getCachedSupportTickets();
  saveCachedSupportTickets([newTicket, ...existing]);

  let syncedToCloud = false;
  if (supabase) {
    try {
      const { error } = await supabase.from('support_tickets').insert([newTicket]);
      if (!error) syncedToCloud = true;
    } catch {
      // Table may not exist yet — local cache still retains ticket
    }
  }

  return { success: true, syncedToCloud, ticket: newTicket };
}

export async function fetchAllSupportTickets(supabase) {
  const cached = getCachedSupportTickets();
  if (!supabase) return cached;

  try {
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (!error && Array.isArray(data)) {
      const byId = new Map();
      [...data, ...cached].forEach((t) => {
        if (t?.id && !byId.has(t.id)) byId.set(t.id, t);
      });
      const merged = Array.from(byId.values()).sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );
      saveCachedSupportTickets(merged);
      return merged;
    }
  } catch {
    // Fall back to local cache
  }

  return cached;
}

export async function resolveSupportTicket(supabase, ticketId) {
  const existing = getCachedSupportTickets();
  const updated = existing.map((t) => (t.id === ticketId ? { ...t, status: 'resolved' } : t));
  saveCachedSupportTickets(updated);

  if (supabase) {
    try {
      await supabase.from('support_tickets').update({ status: 'resolved' }).eq('id', ticketId);
    } catch {
      // Ignore if table not yet created
    }
  }

  return true;
}
