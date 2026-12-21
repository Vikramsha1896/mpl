import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminDesk } from './components/AdminDesk.jsx';
import { LiveBoard } from './components/LiveBoard.jsx';
import { TeamsView } from './components/TeamsView.jsx';
import { PlayersView } from './components/PlayersView.jsx';
import { ImportExcelModal } from './components/ImportExcelModal.jsx';
import { AdminLogin } from './components/AdminLogin.jsx';
import {
  clearAdminSession,
  getAdminSessionUser,
  isAdminSessionActive
} from './utils/auth.js';
import { buildImportedPlayers } from './utils/excel.js';
import {
  getStorageMode,
  loadAuctionState,
  saveAuctionState,
  subscribeLocalUpdates
} from './utils/storage.js';
import {
  buildFreshState,
  evaluateTeamBid,
  formatPoints,
  normalizeState,
  validateFinishAuction,
  validateStartPlayer
} from './utils/auction.js';
import './style.css';

const ADMIN_TABS = [
  { id: 'live', label: 'Live board' },
  { id: 'admin', label: 'Admin' },
  { id: 'teams', label: 'Teams' },
  { id: 'players', label: 'Players' }
];

const USER_TABS = [
  { id: 'live', label: 'Live board' },
  { id: 'teams', label: 'Teams' }
];

function getInitialRoute() {
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const role = params.get('role');
  const tabParam = params.get('tab');

  const isAdmin = path === '/admin' || path.endsWith('/admin') || role === 'admin' || view === 'admin';
  if (isAdmin) {
    const valid = ADMIN_TABS.some(t => t.id === tabParam) ? tabParam : 'admin';
    return { isAdmin: true, tab: valid };
  }

  const candidate = tabParam || view;
  const valid = USER_TABS.some(t => t.id === candidate) ? candidate : 'live';
  return { isAdmin: false, tab: valid };
}

function App() {
  const initialRoute = getInitialRoute();
  const isAdmin = initialRoute.isAdmin;
  const tabs = isAdmin ? ADMIN_TABS : USER_TABS;
  const storageMode = getStorageMode();
  const baseUrl = import.meta.env.BASE_URL || '/';

  const [state, setState] = useState(() => normalizeState(null));
  const [loaded, setLoaded] = useState(false);
  const [tab, setTabState] = useState(initialRoute.tab);
  const [adminAuthed, setAdminAuthed] = useState(() => (initialRoute.isAdmin ? isAdminSessionActive() : false));
  const [adminUser, setAdminUser] = useState(() => (initialRoute.isAdmin ? getAdminSessionUser() : ''));
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lastSync, setLastSync] = useState('');
  const [syncOffline, setSyncOffline] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [importOpen, setImportOpen] = useState(false);

  const stateRef = useRef(state);
  const savingRef = useRef(false);
  const pollingRef = useRef(false);
  const versionRef = useRef(0);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const showToast = useCallback((message, type = 'info', duration = 2600) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), duration);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const setTab = useCallback(nextTab => {
    const allowed = isAdmin ? ADMIN_TABS : USER_TABS;
    if (!allowed.some(t => t.id === nextTab)) return;
    setTabState(nextTab);
    try {
      const url = new URL(window.location.href);
      if (isAdmin) {
        if (!url.pathname.replace(/\/+$/, '').endsWith('/admin')) {
          url.searchParams.set('view', 'admin');
        }
        url.searchParams.set('tab', nextTab);
      } else {
        url.searchParams.delete('view');
        url.searchParams.delete('role');
        if (nextTab === 'live') url.searchParams.delete('tab');
        else url.searchParams.set('tab', nextTab);
      }
      window.history.replaceState({}, '', url);
    } catch {
      // Ignore history errors in restricted contexts.
    }
  }, [isAdmin]);

  const refresh = useCallback(async () => {
    if (savingRef.current || pollingRef.current) return;
    pollingRef.current = true;
    const reqVersion = versionRef.current;
    try {
      const raw = await loadAuctionState();
      // Drop stale poll responses if a save started or finished while polling.
      if (savingRef.current || versionRef.current !== reqVersion) return;
      const normalized = normalizeState(raw);
      setState(normalized);
      stateRef.current = normalized;
      setLoaded(true);
      setLoadError('');
      setSyncOffline(false);
      setLastSync(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (e) {
      if (!loaded) {
        setLoadError(e.message || 'Unable to connect to JSON Server on port 4000.');
      } else {
        setSyncOffline(true);
      }
    } finally {
      pollingRef.current = false;
    }
  }, [loaded]);

  useEffect(() => {
    if (isAdmin && !adminAuthed) return undefined;
    refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);

    if (storageMode === 'local') {
      const unsub = subscribeLocalUpdates(refresh);
      return () => {
        document.removeEventListener('visibilitychange', onVisible);
        unsub();
      };
    }

    const timer = window.setInterval(refresh, 2000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [isAdmin, adminAuthed, storageMode, refresh]);

  const save = useCallback(async (nextRaw, successMessage, successType = 'success') => {
    if (savingRef.current) return false;
    savingRef.current = true;
    versionRef.current += 1;
    setBusy(true);
    try {
      const payload = {
        ...nextRaw,
        updatedAt: new Date().toISOString()
      };
      const saved = normalizeState(await saveAuctionState(payload));
      versionRef.current += 1;
      setState(saved);
      stateRef.current = saved;
      setLoaded(true);
      setSyncOffline(false);
      setLastSync(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      if (successMessage) showToast(successMessage, successType, 2600);
      return true;
    } catch (e) {
      showToast(e.message || 'Failed to save changes.', 'error', 3500);
      return false;
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  }, [showToast]);

  const handleSelectPlayer = useCallback(player => {
    const current = stateRef.current;
    const error = validateStartPlayer(player, current);
    if (error) return showToast(error, 'warning', 3200);

    save(
      {
        ...current,
        currentPlayerId: player.id,
        currentBid: 0,
        currentTeamId: null,
        currentBidLog: [],
        auctionStatus: 'live'
      },
      `${player.name} is on the block · Base ${formatPoints(current.rules.basePrice)}`,
      'info'
    );
  }, [save, showToast]);

  const handleTeamBid = useCallback(teamId => {
    const current = stateRef.current;
    const team = current.teams.find(t => t.id === teamId);
    if (!team) return showToast('Team not found.', 'error');

    const check = evaluateTeamBid(team, current);
    if (!check.canBid) return showToast(check.reason, 'warning', 3200);

    const nextBid = check.nextBid;
    const nextLog = [
      ...(current.currentBidLog || []),
      { teamId: team.id, amount: nextBid, at: new Date().toISOString() }
    ];

    save(
      {
        ...current,
        currentBid: nextBid,
        currentTeamId: team.id,
        currentBidLog: nextLog,
        auctionStatus: 'live'
      },
      `${team.name} · ${formatPoints(nextBid)}`,
      'info'
    );
  }, [save, showToast]);

  const handleUndoBid = useCallback(() => {
    const current = stateRef.current;
    if (!current.currentPlayerId) return;
    const log = current.currentBidLog || [];
    if (!log.length) return showToast('No bids to undo.', 'warning');

    const nextLog = log.slice(0, -1);
    const prev = nextLog.at(-1) || null;
    save(
      {
        ...current,
        currentBidLog: nextLog,
        currentTeamId: prev ? prev.teamId : null,
        currentBid: prev ? prev.amount : 0,
        auctionStatus: 'live'
      },
      prev
        ? `Undid bid — back to ${formatPoints(prev.amount)}`
        : 'All bids undone — player back at base price (UNSOLD unlocked).',
      'info'
    );
  }, [save, showToast]);

  const handleFinish = useCallback(soldFlag => {
    const current = stateRef.current;
    const error = validateFinishAuction(soldFlag, current);
    if (error) return showToast(error, 'error', 3600);

    const next = structuredClone(current);
    const player = next.players.find(p => p.id === next.currentPlayerId);
    const now = new Date().toISOString();

    if (soldFlag) {
      const team = next.teams.find(t => t.id === next.currentTeamId);
      const finalBid = next.currentBid;
      player.status = 'sold';
      player.soldTo = team.id;
      player.soldPrice = finalBid;
      team.spent = Number(team.spent || 0) + finalBid;
      team.players.push(player.id);

      next.history.unshift({
        playerId: player.id,
        teamId: team.id,
        price: finalBid,
        bids: next.currentBidLog.length,
        at: now
      });
      next.lastResult = {
        playerId: player.id,
        teamId: team.id,
        price: finalBid,
        result: 'sold',
        at: now
      };
      next.currentPlayerId = null;
      next.currentBid = 0;
      next.currentTeamId = null;
      next.currentBidLog = [];
      next.auctionStatus = 'ready';

      save(next, `SOLD! ${player.name} → ${team.name} · ${formatPoints(finalBid)}`, 'success');
    } else {
      player.status = 'unsold';
      player.soldTo = null;
      player.soldPrice = 0;
      next.history.unshift({
        playerId: player.id,
        teamId: null,
        price: 0,
        bids: 0,
        at: now
      });
      next.lastResult = {
        playerId: player.id,
        teamId: null,
        price: 0,
        result: 'unsold',
        at: now
      };
      next.currentPlayerId = null;
      next.currentBid = 0;
      next.currentTeamId = null;
      next.currentBidLog = [];
      next.auctionStatus = 'ready';

      save(next, `${player.name} marked UNSOLD.`, 'warning');
    }
  }, [save, showToast]);

  const handleCancelLot = useCallback(() => {
    const current = stateRef.current;
    if (!current.currentPlayerId) return;
    const player = current.players.find(p => p.id === current.currentPlayerId);
    save(
      {
        ...current,
        currentPlayerId: null,
        currentBid: 0,
        currentTeamId: null,
        currentBidLog: [],
        auctionStatus: 'ready'
      },
      `${player?.name || 'Player'} returned to available pool.`,
      'info'
    );
  }, [save, showToast]);

  const handleUndoLastResult = useCallback(() => {
    const current = stateRef.current;
    if (current.currentPlayerId) {
      return showToast('Finish or reset the current active player before undoing the last result.', 'warning', 3200);
    }
    const last = current.history[0];
    if (!last) return showToast('No recent result to undo.', 'warning');

    const next = structuredClone(current);
    const player = next.players.find(p => p.id === last.playerId);
    if (!player) return showToast('Player record not found.', 'error');

    if (last.teamId) {
      const team = next.teams.find(t => t.id === last.teamId);
      if (team) {
        team.spent = Math.max(0, Number(team.spent || 0) - Number(last.price || 0));
        team.players = team.players.filter(id => id !== player.id);
      }
    }

    player.status = 'available';
    player.soldTo = null;
    player.soldPrice = 0;
    next.history.shift();
    if (next.lastResult?.playerId === player.id) {
      next.lastResult = null;
    }

    save(
      next,
      last.teamId
        ? `Undid sale of ${player.name} and refunded ${formatPoints(last.price)}.`
        : `Returned ${player.name} to available pool.`,
      'info'
    );
  }, [save, showToast]);

  const handleReopenPlayer = useCallback((playerId, startImmediately = false) => {
    const current = stateRef.current;
    if (startImmediately && current.currentPlayerId) {
      return showToast('Finish or reset the current player first.', 'warning');
    }
    const next = structuredClone(current);
    const player = next.players.find(p => p.id === playerId);
    if (!player) return showToast('Player not found.', 'error');
    if (player.status !== 'unsold') return showToast('Only unsold players can be re-auctioned.', 'warning');

    player.status = 'available';
    player.soldTo = null;
    player.soldPrice = 0;
    if (startImmediately) {
      next.currentPlayerId = player.id;
      next.currentBid = 0;
      next.currentTeamId = null;
      next.currentBidLog = [];
      next.auctionStatus = 'live';
    }

    save(
      next,
      startImmediately
        ? `${player.name} is back on the block · Base ${formatPoints(next.rules.basePrice)}`
        : `${player.name} moved to available pool.`,
      'info'
    );
  }, [save, showToast]);

  const handleReopenAllUnsold = useCallback(() => {
    const current = stateRef.current;
    const next = structuredClone(current);
    let count = 0;
    for (const p of next.players) {
      if (p.status === 'unsold') {
        p.status = 'available';
        p.soldTo = null;
        p.soldPrice = 0;
        count += 1;
      }
    }
    if (!count) return showToast('No unsold players to re-open.', 'info');
    save(next, `Moved ${count} unsold player${count === 1 ? '' : 's'} back to available pool.`, 'success');
  }, [save, showToast]);

  const handleToggleReserve = useCallback(() => {
    const current = stateRef.current;
    if (current.currentPlayerId) {
      return showToast('Finish the current player before changing the reserve rule.', 'warning');
    }
    const nextVal = !current.rules.reserveEnabled;
    save(
      {
        ...current,
        rules: {
          ...current.rules,
          reserveEnabled: nextVal
        }
      },
      nextVal
        ? `Reserve rule ON (${current.rules.basePrice} pts kept per remaining slot).`
        : 'Reserve rule OFF (teams can spend full purse).',
      'info'
    );
  }, [save, showToast]);

  const handleFreshStart = useCallback(() => {
    const current = stateRef.current;
    const fresh = buildFreshState(current);
    return save(
      fresh,
      `Fresh start complete — ${fresh.players.length} players available, ${fresh.teams.length} teams reset to full budget.`,
      'success'
    );
  }, [save]);

  const handleImportPlayers = useCallback((rows, mode, fileName) => {
    const current = stateRef.current;
    if (mode === 'replace' && current.currentPlayerId) {
      showToast('Finish or reset the current player before replacing the player list.', 'warning');
      return Promise.resolve(false);
    }

    const { players, added, skippedExisting } = buildImportedPlayers(current.players, rows, mode);
    const nextState = mode === 'replace'
      ? buildFreshState({ ...current, players })
      : { ...current, players };

    const msg = mode === 'replace'
      ? `Imported ${players.length} player${players.length === 1 ? '' : 's'} from ${fileName}.`
      : `Added ${added} new player${added === 1 ? '' : 's'}${skippedExisting ? ` (${skippedExisting} duplicate${skippedExisting === 1 ? '' : 's'} skipped)` : ''}.`;

    return save(nextState, msg, 'success');
  }, [save, showToast]);

  const handleLogout = useCallback(() => {
    clearAdminSession();
    setAdminAuthed(false);
    setAdminUser('');
    setImportOpen(false);
    setTabState('admin');
  }, []);

  if (isAdmin && !adminAuthed) {
    return (
      <AdminLogin
        onSuccess={user => {
          setAdminUser(user);
          setAdminAuthed(true);
          showToast(`Welcome, ${user}!`, 'success', 2000);
        }}
      />
    );
  }

  if (!loaded) {
    return (
      <div className="loading">
        <div className="loading-card">
          <div className="brand-mark loading-mark">M</div>
          <h2>{loadError ? 'Cannot reach auction server' : 'Loading MPL Season 04 Auction…'}</h2>
          {loadError && (
            <>
              <p>{loadError}</p>
              <button className="btn-start" onClick={refresh}>Retry</button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span className="brand-mark">M</span>
          <div>
            <b>MPL SEASON 04</b>
            <small>{isAdmin ? 'ADMIN CONSOLE' : 'LIVE AUCTION'}</small>
          </div>
        </div>

        <nav aria-label="Primary navigation">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? 'active' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.id === 'live' && state.currentPlayerId && <i className="nav-live-dot" aria-label="Live" />}
            </button>
          ))}
        </nav>

        <div className="header-right">
          {isAdmin && (
            <>
              <a
                className="user-view-link"
                href={baseUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open the public User view (Live board & Teams only) in a new tab"
              >
                User board ↗
              </a>
              <button
                type="button"
                className="btn-logout"
                onClick={handleLogout}
                title={`Sign out (${adminUser})`}
              >
                Logout
              </button>
            </>
          )}
          <div className="sync">
            <i className={busy ? 'saving' : syncOffline ? 'offline' : ''} />
            {busy
              ? 'Saving…'
              : syncOffline
                ? 'Reconnecting…'
                : storageMode === 'local'
                  ? 'Local mode · same browser'
                  : `Live · 2s · ${lastSync || 'syncing'}`}
          </div>
        </div>
      </header>

      {toast && (
        <div className={`toast toast-${toast.type}`} role="status" aria-live="polite">
          <span>{toast.message}</span>
          <button type="button" aria-label="Dismiss message" onClick={() => setToast(null)}>×</button>
        </div>
      )}

      {tab === 'live' && <LiveBoard state={state} lastSync={lastSync} />}

      {isAdmin && tab === 'admin' && (
        <AdminDesk
          state={state}
          busy={busy}
          onSelectPlayer={handleSelectPlayer}
          onTeamBid={handleTeamBid}
          onUndoBid={handleUndoBid}
          onFinish={handleFinish}
          onCancelLot={handleCancelLot}
          onUndoLastResult={handleUndoLastResult}
          onReopenPlayer={handleReopenPlayer}
          onReopenAllUnsold={handleReopenAllUnsold}
          onToggleReserve={handleToggleReserve}
          onFreshStart={handleFreshStart}
          onOpenImport={() => setImportOpen(true)}
        />
      )}

      {tab === 'teams' && <TeamsView state={state} isAdmin={isAdmin} />}

      {isAdmin && tab === 'players' && (
        <PlayersView state={state} onOpenImport={() => setImportOpen(true)} />
      )}

      {isAdmin && (
        <ImportExcelModal
          open={importOpen}
          state={state}
          busy={busy}
          onClose={() => setImportOpen(false)}
          onConfirmImport={handleImportPlayers}
        />
      )}

      <footer>
        MPL SEASON 04 <span>·</span> {state.teams.length} TEAMS <span>·</span> {state.rules.maxSlots} SLOTS/TEAM <span>·</span> BASE {formatPoints(state.rules.basePrice)}
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
