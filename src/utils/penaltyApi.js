import { supabase } from '../config/supabase';

async function getAccessToken() {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Your session expired. Please sign in again.');
  return token;
}

export async function analyzePenaltyScreenshot({
  imageBase64,
  mimeType,
  gameMode,
  idempotencyKey,
  parentUploadId,
  seriesKick,
}) {
  const token = await getAccessToken();
  const res = await fetch('/api/penalty-analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      imageBase64,
      mimeType,
      gameMode,
      idempotencyKey,
      parentUploadId,
      seriesKick,
    }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return {
      httpStatus: res.status,
      ok: false,
      error_code: res.status === 404 ? 'API_NOT_RUNNING' : 'INVALID_SERVER_RESPONSE',
      error:
        res.status === 404
          ? 'Penalty API endpoint (/api/penalty-analyze) is not active on plain Vite dev server. Deploy to Vercel or run `vercel dev` to execute server-side analysis.'
          : `Server returned an unexpected response (${res.status}). No token was charged.`,
      charged: false,
    };
  }

  const data = await res.json().catch(() => ({}));
  return { httpStatus: res.status, ...data };
}

export async function fetchPenaltyHistory() {
  const token = await getAccessToken();
  const res = await fetch('/api/penalty-history', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to load penalty prediction history.');
  }
  return data.predictions || [];
}

export async function recordPenaltyOutcome(predictionId, actualOutcome) {
  const token = await getAccessToken();
  const res = await fetch('/api/penalty-history', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ predictionId, actualOutcome }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to record outcome.');
  }
  return data.prediction;
}

export async function fetchPenaltyAdminOverview() {
  const token = await getAccessToken();
  const res = await fetch('/api/penalty-admin', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Failed to load Penalty admin overview.');
  }
  return data;
}

export async function addPenaltyHistoricalRecord(record) {
  const token = await getAccessToken();
  const res = await fetch('/api/penalty-admin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: 'add_record', record }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to add historical record.');
  return data.record;
}

export async function importPenaltyHistoricalRecords(records) {
  const token = await getAccessToken();
  const res = await fetch('/api/penalty-admin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: 'import_records', records }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to import records.');
  return data.importedCount;
}

export async function deletePenaltyHistoricalRecord(recordId) {
  const token = await getAccessToken();
  const res = await fetch('/api/penalty-admin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action: 'delete_record', recordId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to delete record.');
  return true;
}
