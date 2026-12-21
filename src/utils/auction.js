export const BASE_PRICE = 100;
export const BID_STEP = 100;
export const MAX_SLOTS = 15;

export const DEFAULT_RULES = {
  basePrice: BASE_PRICE,
  bidStep: BID_STEP,
  maxSlots: MAX_SLOTS,
  reserveEnabled: true
};

// Distinct, high-contrast IPL-style team identities mapped by team ID (fallback cycles cleanly).
export const TEAM_PALETTES = [
  { color: '#2563eb', soft: '#eff6ff', border: '#bfdbfe', dark: '#1e3a8a', text: '#1d4ed8' }, // t1 Mathi Brothers - Royal Blue
  { color: '#dc2626', soft: '#fef2f2', border: '#fecaca', dark: '#991b1b', text: '#b91c1c' }, // t2 PKCC vallalar warriors - Crimson
  { color: '#d97706', soft: '#fffbeb', border: '#fde68a', dark: '#92400e', text: '#b45309' }, // t3 Rajthilak brothers - Gold
  { color: '#059669', soft: '#ecfdf5', border: '#a7f3d0', dark: '#065f46', text: '#047857' }, // t4 EMR Boys - Emerald
  { color: '#7c3aed', soft: '#f5f3ff', border: '#ddd6fe', dark: '#5b21b6', text: '#6d28d9' }, // t5 Rise of the kings - Violet
  { color: '#0284c7', soft: '#f0f9ff', border: '#bae6fd', dark: '#075985', text: '#0369a1' }, // t6 Alpha - Sky Cyan
  { color: '#ea580c', soft: '#fff7ed', border: '#fed7aa', dark: '#9a3412', text: '#c2410c' }, // t7 Ravanan Strikers - Fierce Orange
  { color: '#0f766e', soft: '#f0fdfa', border: '#99f6e4', dark: '#115e59', text: '#0f766e' }  // t8 OG Gansters - Teal
];

export const ROLES = ['All', 'Batsman', 'All Rounder', 'Bowler', 'Keeper'];

export function getTeamPalette(teamId, index = 0) {
  const num = Number.parseInt(String(teamId || '').replace(/\D/g, ''), 10);
  const idx = Number.isFinite(num) && num >= 1 ? (num - 1) % TEAM_PALETTES.length : index % TEAM_PALETTES.length;
  return TEAM_PALETTES[idx];
}

export function getTeamInitials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase() || 'TM';
}

export function formatPoints(n) {
  return `${Number(n || 0).toLocaleString('en-IN')} pts`;
}

export function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-IN');
}

export function getDriveFileId(url) {
  if (!url || typeof url !== 'string') return '';
  const openMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  const fileMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return openMatch?.[1] || fileMatch?.[1] || '';
}

export function getDriveImageCandidates(url, size = 400) {
  if (!url || typeof url !== 'string') return [];
  const trimmed = url.trim();
  const id = getDriveFileId(trimmed);
  if (id) {
    return [
      `https://lh3.googleusercontent.com/d/${id}=s${size}`,
      `https://drive.google.com/thumbnail?id=${id}&sz=w${size}`,
      `https://drive.usercontent.google.com/download?id=${id}&export=view`,
      `https://drive.google.com/uc?export=view&id=${id}`
    ];
  }
  if (/^(https?:\/\/|\/)/.test(trimmed)) return [trimmed];
  return [];
}

export function getDriveThumbnail(url, size = 400) {
  return getDriveImageCandidates(url, size)[0] || '';
}

export function getPlayerInitials(name = '') {
  const cleaned = name.replace(/\./g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || 'P';
}

export function getRoleShort(type = '') {
  const t = type.toLowerCase();
  if (t.includes('all')) return 'AR';
  if (t.includes('keep')) return 'WK';
  if (t.includes('bowl')) return 'BOWL';
  if (t.includes('bat')) return 'BAT';
  return type.slice(0, 3).toUpperCase() || 'PLR';
}

export function getRoleCounts(team, players) {
  const counts = { BAT: 0, BOWL: 0, AR: 0, WK: 0 };
  for (const pid of team.players || []) {
    const p = players.find(x => x.id === pid);
    if (!p) continue;
    const key = getRoleShort(p.type);
    if (key in counts) counts[key] += 1;
  }
  return counts;
}

export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      teams: [],
      players: [],
      currentPlayerId: null,
      currentBid: 0,
      currentTeamId: null,
      currentBidLog: [],
      history: [],
      lastResult: null,
      rules: { ...DEFAULT_RULES },
      auctionStatus: 'ready'
    };
  }

  const rules = {
    basePrice: Number(raw.rules?.basePrice) > 0 ? Number(raw.rules.basePrice) : BASE_PRICE,
    bidStep: Number(raw.rules?.bidStep) > 0 ? Number(raw.rules.bidStep) : BID_STEP,
    maxSlots: Number(raw.rules?.maxSlots) > 0 ? Number(raw.rules.maxSlots) : MAX_SLOTS,
    reserveEnabled: typeof raw.rules?.reserveEnabled === 'boolean' ? raw.rules.reserveEnabled : true
  };

  const currentPlayerId = raw.currentPlayerId || null;
  const currentTeamId = currentPlayerId ? (raw.currentTeamId || null) : null;
  let currentBidLog = Array.isArray(raw.currentBidLog) ? raw.currentBidLog.filter(b => b && b.teamId) : [];

  // Backward compatibility with legacy db.json where currentTeamId/currentBid existed without currentBidLog.
  if (currentPlayerId && currentTeamId && currentBidLog.length === 0) {
    currentBidLog = [{
      teamId: currentTeamId,
      amount: Number(raw.currentBid) > 0 ? Number(raw.currentBid) : rules.basePrice,
      at: raw.updatedAt || new Date().toISOString()
    }];
  }
  if (!currentPlayerId || !currentTeamId) {
    currentBidLog = [];
  }

  const currentBid = currentPlayerId && currentTeamId
    ? (Number(raw.currentBid) > 0 ? Number(raw.currentBid) : (currentBidLog.at(-1)?.amount || rules.basePrice))
    : 0;

  return {
    ...raw,
    teams: Array.isArray(raw.teams) ? raw.teams : [],
    players: Array.isArray(raw.players) ? raw.players : [],
    currentPlayerId,
    currentBid,
    currentTeamId,
    currentBidLog,
    history: Array.isArray(raw.history) ? raw.history : [],
    lastResult: raw.lastResult || null,
    rules,
    auctionStatus: currentPlayerId ? 'live' : 'ready'
  };
}

export function getNextBidAmount(state) {
  const { basePrice, bidStep } = state.rules || DEFAULT_RULES;
  const hasBid = Boolean(state.currentTeamId && state.currentBidLog?.length);
  return hasBid ? state.currentBid + bidStep : basePrice;
}

export function getTeamMetrics(team, rules = DEFAULT_RULES) {
  const budget = Number(team.budget || 0);
  const spent = Number(team.spent || 0);
  const remaining = Math.max(0, budget - spent);
  const purchased = Array.isArray(team.players) ? team.players.length : 0;
  const slotsLeft = Math.max(0, rules.maxSlots - purchased);
  const reserve = rules.reserveEnabled && slotsLeft > 0 ? Math.max(0, slotsLeft - 1) * rules.basePrice : 0;
  const maxBid = slotsLeft > 0 ? Math.max(0, remaining - reserve) : 0;
  const spentPct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const avgPrice = purchased > 0 ? Math.round(spent / purchased) : 0;

  return { budget, spent, remaining, purchased, slotsLeft, reserve, maxBid, spentPct, avgPrice };
}

export function evaluateTeamBid(team, state) {
  const rules = state.rules || DEFAULT_RULES;
  const metrics = getTeamMetrics(team, rules);
  const hasBid = Boolean(state.currentTeamId && state.currentBidLog?.length);
  const nextBid = getNextBidAmount(state);

  if (!state.currentPlayerId) {
    return { canBid: false, code: 'IDLE', label: 'IDLE', reason: 'Select a player first.', nextBid, metrics };
  }
  if (state.currentTeamId === team.id) {
    return { canBid: false, code: 'LEADING', label: 'LEADING', reason: `${team.name} already holds the highest bid.`, nextBid, metrics };
  }
  if (metrics.slotsLeft <= 0) {
    return { canBid: false, code: 'FULL', label: 'SQUAD FULL', reason: `${team.name} has filled all ${rules.maxSlots} slots.`, nextBid, metrics };
  }
  if (metrics.remaining < nextBid) {
    return {
      canBid: false,
      code: 'LOW_PURSE',
      label: 'LOW PURSE',
      reason: `${team.name} has only ${formatPoints(metrics.remaining)} left (needs ${formatPoints(nextBid)}).`,
      nextBid,
      metrics
    };
  }
  if (rules.reserveEnabled && nextBid > metrics.maxBid) {
    return {
      canBid: false,
      code: 'RESERVE',
      label: 'RESERVE LIMIT',
      reason: `${team.name} must keep ${formatPoints(metrics.reserve)} for ${metrics.slotsLeft - 1} remaining slot(s). Max bid is ${formatPoints(metrics.maxBid)}.`,
      nextBid,
      metrics
    };
  }

  return {
    canBid: true,
    code: hasBid ? 'RAISE' : 'OPEN',
    label: hasBid ? `BID ${formatNumber(nextBid)}` : `OPEN ${formatNumber(nextBid)}`,
    reason: '',
    nextBid,
    metrics
  };
}

export function validateStartPlayer(player, state) {
  if (!player) return 'Player not found.';
  if (state.currentPlayerId) return 'Finish or reset the current player on the block first.';
  if (player.status === 'sold') return `${player.name} is already sold. Undo the sale first if this was a mistake.`;
  if (player.status !== 'available') return `${player.name} is currently ${player.status}. Move back to available to re-auction.`;
  return null;
}

export function validateFinishAuction(soldFlag, state) {
  const player = state.players.find(p => p.id === state.currentPlayerId);
  if (!player) return 'No player is currently on the block.';
  if (player.status !== 'available') return `${player.name} is no longer available (${player.status}).`;

  const hasBid = Boolean(state.currentTeamId && state.currentBidLog?.length && state.currentBid > 0);
  const rules = state.rules || DEFAULT_RULES;

  if (!soldFlag) {
    if (hasBid) {
      return 'Cannot mark UNSOLD after bidding has started. Mark SOLD or undo all bids first.';
    }
    return null;
  }

  if (!hasBid) {
    return 'Place at least one team bid before marking SOLD.';
  }

  const team = state.teams.find(t => t.id === state.currentTeamId);
  if (!team) return 'Leading team not found.';

  const metrics = getTeamMetrics(team, rules);
  if (metrics.slotsLeft <= 0) {
    return `${team.name} has already filled all ${rules.maxSlots} slots.`;
  }
  if (metrics.remaining < state.currentBid) {
    return `${team.name} does not have enough points left (${formatPoints(metrics.remaining)}).`;
  }
  if (rules.reserveEnabled && state.currentBid > metrics.maxBid) {
    return `Cannot sell above ${team.name}'s reserve-safe max bid (${formatPoints(metrics.maxBid)}). Turn off Reserve Rule or undo the last bid.`;
  }
  return null;
}

export function formatTimeAgo(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function hasPreviousTeam(player) {
  return player?.previouslyPlayed === 'Yes' && player?.previousTeam && player.previousTeam !== 'None';
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function buildFreshState(state) {
  return {
    ...state,
    teams: (state.teams || []).map(team => ({
      ...team,
      spent: 0,
      players: []
    })),
    players: (state.players || []).map(player => ({
      ...player,
      status: 'available',
      soldTo: null,
      soldPrice: 0
    })),
    currentPlayerId: null,
    currentBid: 0,
    currentTeamId: null,
    currentBidLog: [],
    history: [],
    lastResult: null,
    auctionStatus: 'ready'
  };
}

export function downloadJsonBackup(state) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const blob = new Blob([JSON.stringify({ state }, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mpl-auction-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsvFile(filename, headers, rows) {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
