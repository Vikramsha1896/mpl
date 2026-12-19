import seedDb from '../../db.json';

const LOCAL_KEY = 'mpl_s4_auction_state_v1';
const CHANNEL_NAME = 'mpl_s4_auction_sync_v1';

const configuredApi = (import.meta.env?.VITE_API_URL || '').trim().replace(/\/+$/, '');
const envMode = (import.meta.env?.VITE_STORAGE_MODE || '').trim().toLowerCase();

export function getStorageMode() {
  if (configuredApi) return 'remote';
  if (envMode === 'local') return 'local';
  if (typeof window !== 'undefined' && /\.github\.io$/i.test(window.location.hostname)) {
    return 'local';
  }
  return 'api';
}

function getApiEndpoint() {
  return configuredApi ? `${configuredApi}/state` : '/state';
}

function readLocalState() {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore storage read errors and fall back to bundled seed state.
  }
  return structuredClone(seedDb.state);
}

function writeLocalState(payload) {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(payload));
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: 'state-updated', updatedAt: payload.updatedAt });
    ch.close();
  }
  return payload;
}

export async function loadAuctionState() {
  if (getStorageMode() === 'local') {
    return readLocalState();
  }

  const res = await fetch(getApiEndpoint(), { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not read auction data from server.');
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('Server did not return JSON auction data.');
  }
  return res.json();
}

export async function saveAuctionState(payload) {
  if (getStorageMode() === 'local') {
    return writeLocalState(payload);
  }

  const res = await fetch(getApiEndpoint(), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Unable to save auction update. Please retry.');
  return res.json();
}

export function subscribeLocalUpdates(onChange) {
  if (getStorageMode() !== 'local' || typeof window === 'undefined') return () => {};

  const onStorage = e => {
    if (e.key === LOCAL_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);

  let ch = null;
  if (typeof BroadcastChannel !== 'undefined') {
    ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = () => onChange();
  }

  return () => {
    window.removeEventListener('storage', onStorage);
    if (ch) ch.close();
  };
}
