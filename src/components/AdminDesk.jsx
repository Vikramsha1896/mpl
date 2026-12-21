import React, { useEffect, useMemo, useState } from 'react';
import { PlayerAvatar } from './PlayerAvatar.jsx';
import { downloadSampleExcel } from '../utils/excel.js';
import {
  ROLES,
  downloadJsonBackup,
  evaluateTeamBid,
  formatNumber,
  formatPoints,
  formatTimeAgo,
  getNextBidAmount,
  getTeamInitials,
  getTeamMetrics,
  getTeamPalette,
  hasPreviousTeam
} from '../utils/auction.js';

export function AdminDesk({
  state,
  busy,
  onSelectPlayer,
  onTeamBid,
  onUndoBid,
  onFinish,
  onCancelLot,
  onUndoLastResult,
  onReopenPlayer,
  onReopenAllUnsold,
  onToggleReserve,
  onFreshStart,
  onOpenImport
}) {
  const [search, setSearch] = useState('');
  const [poolTab, setPoolTab] = useState('available');
  const [roleFilter, setRoleFilter] = useState('All');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmUndoLast, setConfirmUndoLast] = useState(false);
  const [confirmReopenAll, setConfirmReopenAll] = useState(false);
  const [showFreshAlert, setShowFreshAlert] = useState(false);
  const [resetPhrase, setResetPhrase] = useState('');

  const current = state.players.find(p => p.id === state.currentPlayerId) || null;
  const currentTeamIdx = state.teams.findIndex(t => t.id === state.currentTeamId);
  const currentTeam = currentTeamIdx >= 0 ? state.teams[currentTeamIdx] : null;
  const currentTeamPalette = currentTeam ? getTeamPalette(currentTeam.id, currentTeamIdx) : null;
  const bidLog = state.currentBidLog || [];
  const hasBid = Boolean(current && currentTeam && bidLog.length > 0);
  const nextBid = getNextBidAmount(state);
  const basePrice = state.rules.basePrice;
  const maxSlots = state.rules.maxSlots;

  // Reset inline confirmation prompts whenever the active lot or bid count changes.
  useEffect(() => {
    setConfirmCancel(false);
  }, [state.currentPlayerId, bidLog.length]);

  useEffect(() => {
    setConfirmUndoLast(false);
  }, [state.history.length]);

  useEffect(() => {
    setConfirmReopenAll(false);
  }, [poolTab]);

  // Allow Escape to close the Fresh Start alert modal safely.
  useEffect(() => {
    if (!showFreshAlert) return undefined;
    const onEsc = e => {
      if (e.key === 'Escape' && !busy) {
        setShowFreshAlert(false);
        setResetPhrase('');
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [showFreshAlert, busy]);

  // Fast keyboard controls: 1-8 click team paddles, Z undoes last bid (never single-key SOLD/UNSOLD).
  useEffect(() => {
    if (!current || showFreshAlert) return undefined;
    const onKeyDown = e => {
      if (busy) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const idx = Number.parseInt(e.key, 10) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < state.teams.length) {
        const team = state.teams[idx];
        const check = evaluateTeamBid(team, state);
        if (check.canBid) {
          e.preventDefault();
          onTeamBid(team.id);
        }
        return;
      }
      if ((e.key === 'z' || e.key === 'Z') && hasBid) {
        e.preventDefault();
        onUndoBid();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [current, showFreshAlert, busy, state, hasBid, onTeamBid, onUndoBid]);

  const counts = useMemo(() => {
    const c = { available: 0, unsold: 0, sold: 0 };
    for (const p of state.players) {
      if (p.status in c) c[p.status] += 1;
    }
    return c;
  }, [state.players]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.players.filter(p => {
      if (p.status !== poolTab) return false;
      if (roleFilter !== 'All' && p.type !== roleFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.village} ${p.type} ${p.previousTeam || ''}`.toLowerCase().includes(q);
    });
  }, [state.players, poolTab, roleFilter, search]);

  const availablePool = useMemo(() => {
    return state.players.filter(p => p.status === 'available' && (roleFilter === 'All' || p.type === roleFilter));
  }, [state.players, roleFilter]);

  const teamEvaluations = useMemo(() => {
    return state.teams.map((team, idx) => ({
      team,
      idx,
      palette: getTeamPalette(team.id, idx),
      eval: evaluateTeamBid(team, state)
    }));
  }, [state]);

  const eligibleCount = teamEvaluations.filter(x => x.eval.canBid).length;
  const leadingAfterWin = currentTeam
    ? Math.max(0, getTeamMetrics(currentTeam, state.rules).remaining - state.currentBid)
    : null;

  const latestHistory = state.history[0] || null;
  const totalSpent = state.teams.reduce((sum, t) => sum + Number(t.spent || 0), 0);
  const hasAuctionData = counts.sold > 0 || counts.unsold > 0 || state.history.length > 0 || Boolean(current);
  const requiresResetWord = counts.sold > 0;
  const canConfirmFresh = !requiresResetWord || resetPhrase.trim().toUpperCase() === 'RESET';

  const openFreshAlert = () => {
    setResetPhrase('');
    setShowFreshAlert(true);
  };

  const closeFreshAlert = () => {
    if (busy) return;
    setShowFreshAlert(false);
    setResetPhrase('');
  };

  const confirmFreshStart = async () => {
    if (!canConfirmFresh || busy) return;
    const ok = await onFreshStart();
    if (ok) {
      setShowFreshAlert(false);
      setResetPhrase('');
      setPoolTab('available');
      setRoleFilter('All');
      setSearch('');
    }
  };

  const pickRandomPlayer = () => {
    if (!availablePool.length || busy) return;
    const pick = availablePool[Math.floor(Math.random() * availablePool.length)];
    onSelectPlayer(pick);
  };

  return (
    <main className="wrap admin-wrap">
      {/* Compact Top Control Bar */}
      <div className="admin-topbar">
        <div className="admin-topbar-title">
          <span className="kicker">AUCTION CONTROL</span>
          <h1>{current ? 'Live bidding' : 'Admin desk'}</h1>
        </div>
        <div className="admin-topbar-stats">
          <span className="stat-pill stat-avail"><b>{counts.available}</b> Available</span>
          <span className="stat-pill stat-unsold"><b>{counts.unsold}</b> Unsold</span>
          <span className="stat-pill stat-sold"><b>{counts.sold}</b> Sold</span>
          <button
            type="button"
            className={`rule-toggle ${state.rules.reserveEnabled ? 'on' : 'off'}`}
            disabled={busy || Boolean(current)}
            title={
              current
                ? 'Finish the current player before changing the reserve rule.'
                : `When ON, teams keep ${basePrice} pts per remaining open slot.`
            }
            onClick={onToggleReserve}
          >
            Reserve {basePrice}/slot: <b>{state.rules.reserveEnabled ? 'ON' : 'OFF'}</b>
          </button>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={downloadSampleExcel}
            title="Download sample Excel template"
          >
            ↓ Sample
          </button>
          <button
            type="button"
            className="btn-primary btn-sm"
            disabled={busy || Boolean(current)}
            title={current ? 'Finish or reset the current player before uploading.' : 'Upload players from Excel/CSV'}
            onClick={onOpenImport}
          >
            ↑ Upload Excel
          </button>
          <button
            type="button"
            className="btn-fresh-start"
            disabled={busy || !hasAuctionData}
            title={hasAuctionData ? 'Reset all teams, players, and history for a fresh auction' : 'Auction is already fresh'}
            onClick={openFreshAlert}
          >
            ↻ Fresh start
          </button>
        </div>
      </div>

      {current ? (
        /* ==================== LIVE BIDDING MODE (SINGLE-SCREEN COCKPIT) ==================== */
        <section className="live-desk">
          {/* Zone 1: Spotlight — Player Name + Bid Points + Leading Team */}
          <div className="spotlight">
            <div className="spotlight-grid">
              <div className="spotlight-player">
                <PlayerAvatar player={current} size="lg" showFallbackLink />
                <div className="spotlight-player-info">
                  <span className="spotlight-kicker">ON THE BLOCK · #{current.id.toUpperCase()}</span>
                  <h2 className="spotlight-name">{current.name}</h2>
                  <div className="spotlight-meta">
                    <span className="meta-chip role">{current.type}</span>
                    {current.village && <span className="meta-chip">{current.village}</span>}
                    <span className="meta-chip">{current.batting} bat · {current.bowling} bowl</span>
                    {hasPreviousTeam(current) && (
                      <span className="meta-chip prev">Prev: {current.previousTeam}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="spotlight-bid">
                <span className="spotlight-kicker">{hasBid ? 'CURRENT BID' : `BASE PRICE · NO BIDS`}</span>
                <div className="spotlight-points tabular" key={`${current.id}-${state.currentBid}`}>
                  {formatNumber(hasBid ? state.currentBid : basePrice)}
                  <small>PTS</small>
                </div>
                <span className="spotlight-sub">
                  {hasBid
                    ? `${bidLog.length} ${bidLog.length === 1 ? 'bid' : 'bids'} · Next +${formatNumber(state.rules.bidStep)} → ${formatNumber(nextBid)}`
                    : `First team click opens at ${formatNumber(basePrice)} pts`}
                </span>
              </div>

              <div
                className={`spotlight-leader ${currentTeam ? 'has-leader' : ''}`}
                style={currentTeamPalette ? {
                  '--leader-color': currentTeamPalette.color,
                  '--leader-dark': currentTeamPalette.dark
                } : undefined}
              >
                <span className="spotlight-kicker">HIGHEST BIDDER</span>
                {currentTeam ? (
                  <>
                    <div className="leader-name-row">
                      <span className="leader-badge">{getTeamInitials(currentTeam.name)}</span>
                      <strong className="leader-name">{currentTeam.name}</strong>
                    </div>
                    <span className="leader-sub tabular">
                      After win: {formatPoints(leadingAfterWin)} left · {currentTeam.players.length + 1}/{maxSlots}
                    </span>
                  </>
                ) : (
                  <>
                    <strong className="leader-empty">No bids yet</strong>
                    <span className="leader-sub">Click a team below to open</span>
                  </>
                )}
              </div>
            </div>

            {bidLog.length > 0 && (
              <div className="bid-trail">
                <span className="bid-trail-label">BID TRAIL</span>
                <div className="bid-trail-items">
                  {bidLog.slice(-6).map((b, i, arr) => {
                    const tIdx = state.teams.findIndex(t => t.id === b.teamId);
                    const t = tIdx >= 0 ? state.teams[tIdx] : null;
                    const p = getTeamPalette(b.teamId, tIdx >= 0 ? tIdx : 0);
                    const isLatest = i === arr.length - 1;
                    return (
                      <span
                        key={`${b.at}-${i}`}
                        className={`trail-chip ${isLatest ? 'latest' : ''}`}
                        style={{ '--team-color': p.color }}
                      >
                        <i className="dot" />
                        <b>{t?.name || b.teamId}</b>
                        <em className="tabular">{formatNumber(b.amount)}</em>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Zone 2: 8 Team Bidding Paddles */}
          <div className="paddles-section">
            <div className="paddles-head">
              <div>
                <strong>Tap a team to {hasBid ? `bid ${formatPoints(nextBid)}` : `open at ${formatPoints(basePrice)}`}</strong>
                <span className="paddles-hint">Shortcuts: keys 1–8 to bid · Z to undo</span>
              </div>
              <span className="next-bid-pill tabular">
                {hasBid ? `NEXT: ${formatNumber(nextBid)} PTS` : `OPEN: ${formatNumber(basePrice)} PTS`}
              </span>
            </div>

            {eligibleCount === 0 && (
              <div className="inline-alert">
                {hasBid
                  ? `No other team can beat ${formatPoints(state.currentBid)}. Drop the hammer SOLD to ${currentTeam?.name}.`
                  : `No team is eligible to open at ${formatPoints(basePrice)}. Mark UNSOLD to move on.`}
              </div>
            )}

            <div className="paddle-grid">
              {teamEvaluations.map(({ team, idx, palette, eval: ev }) => {
                const { metrics } = ev;
                const isLeading = ev.code === 'LEADING';
                const stateClass = isLeading ? 'is-leading' : ev.canBid ? 'is-ready' : 'is-blocked';
                return (
                  <button
                    key={team.id}
                    type="button"
                    className={`team-paddle ${stateClass}`}
                    style={{
                      '--team-color': palette.color,
                      '--team-soft': palette.soft,
                      '--team-border': palette.border,
                      '--team-text': palette.text
                    }}
                    disabled={busy || !ev.canBid}
                    title={ev.reason || `Click to bid ${formatPoints(ev.nextBid)} for ${team.name}`}
                    onClick={() => onTeamBid(team.id)}
                  >
                    <div className="paddle-top">
                      <span className="paddle-key">{idx + 1}</span>
                      <span className="paddle-badge">{getTeamInitials(team.name)}</span>
                      <span className={`paddle-action ${isLeading ? 'leading' : ev.canBid ? 'go' : 'lock'}`}>
                        {isLeading ? '★ LEADING' : ev.label}
                      </span>
                    </div>

                    <div className="paddle-name">{team.name}</div>

                    <div className="paddle-points-row">
                      <strong className="paddle-points tabular">{formatNumber(metrics.remaining)}</strong>
                      <span className="paddle-pts-unit">pts left</span>
                    </div>

                    <div className="paddle-bar">
                      <i style={{ width: `${metrics.spentPct}%` }} />
                    </div>

                    <div className="paddle-foot tabular">
                      <span>{metrics.purchased}/{maxSlots} players</span>
                      <span>
                        {ev.canBid || isLeading
                          ? (state.rules.reserveEnabled ? `Max ${formatNumber(metrics.maxBid)}` : `${metrics.slotsLeft} slots left`)
                          : (ev.code === 'RESERVE' ? `Keep ${formatNumber(metrics.reserve)}` : `${metrics.slotsLeft} left`)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Zone 3: Hammer Control Bar */}
          <div className="hammer-bar">
            <button
              type="button"
              className="hammer-btn hammer-undo"
              disabled={busy || !hasBid}
              title={hasBid ? `Revert last bid (${formatPoints(state.currentBid)})` : 'No bids to undo'}
              onClick={onUndoBid}
            >
              ↩ Undo Bid{hasBid ? ` (${formatNumber(state.currentBid)})` : ''}
            </button>

            <button
              type="button"
              className="hammer-btn hammer-sold"
              disabled={busy || !hasBid}
              title={hasBid ? `Sell ${current.name} to ${currentTeam?.name} for ${formatPoints(state.currentBid)}` : 'Place at least one bid before marking SOLD'}
              onClick={() => onFinish(true)}
            >
              {hasBid
                ? `✓ SOLD · ${currentTeam?.name} · ${formatNumber(state.currentBid)} PTS`
                : '✓ SOLD (Waiting for bid)'}
            </button>

            <button
              type="button"
              className="hammer-btn hammer-unsold"
              disabled={busy || hasBid}
              title={hasBid ? 'Locked: cannot mark UNSOLD after bidding has started. Mark SOLD or undo all bids.' : `Mark ${current.name} as unsold`}
              onClick={() => onFinish(false)}
            >
              {hasBid ? '🔒 UNSOLD (Bid started)' : '✕ Mark Unsold'}
            </button>

            {confirmCancel ? (
              <div className="inline-confirm">
                <span>Clear {bidLog.length} {bidLog.length === 1 ? 'bid' : 'bids'}?</span>
                <button
                  type="button"
                  className="confirm-yes"
                  disabled={busy}
                  onClick={() => {
                    setConfirmCancel(false);
                    onCancelLot();
                  }}
                >
                  Yes, reset
                </button>
                <button
                  type="button"
                  className="confirm-no"
                  disabled={busy}
                  onClick={() => setConfirmCancel(false)}
                >
                  Keep
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="hammer-btn hammer-cancel"
                disabled={busy}
                onClick={() => (hasBid ? setConfirmCancel(true) : onCancelLot())}
              >
                Reset to pool
              </button>
            )}
          </div>
        </section>
      ) : (
        /* ==================== IDLE MODE (FAST PLAYER SELECTION) ==================== */
        <>
          {/* Compact 8-Team Purse Strip */}
          <section className="purse-strip" aria-label="Team purse overview">
            {state.teams.map((team, idx) => {
              const pal = getTeamPalette(team.id, idx);
              const m = getTeamMetrics(team, state.rules);
              return (
                <div
                  key={team.id}
                  className={`purse-chip ${m.slotsLeft === 0 ? 'full' : ''}`}
                  style={{ '--team-color': pal.color }}
                >
                  <div className="purse-chip-top">
                    <i className="dot" />
                    <span className="purse-chip-name">{team.name}</span>
                  </div>
                  <strong className="tabular">{formatNumber(m.remaining)} <em>pts</em></strong>
                  <small className="tabular">{m.purchased}/{maxSlots} · {m.slotsLeft} left</small>
                </div>
              );
            })}
          </section>

          {/* Clean Player Picker or Empty Upload Card */}
          {state.players.length === 0 ? (
            <section className="panel upload-empty-panel">
              <div className="upload-empty-icon">📊</div>
              <h2>No players uploaded yet</h2>
              <p>
                Players are not pre-loaded by default. Upload your Excel or CSV sheet to load players into the auction.
                Your Google Form export (with <code>Bating Type</code> and Drive photo links) works directly —
                Aadhar, Mobile, Email, and Payment columns are automatically ignored.
              </p>
              <div className="upload-empty-actions">
                <button type="button" className="btn-primary" onClick={onOpenImport}>
                  ↑ Upload Players Excel
                </button>
                <button type="button" className="btn-ghost" onClick={downloadSampleExcel}>
                  ↓ Download Sample Excel
                </button>
              </div>
            </section>
          ) : (
          <section className="panel picker-panel">
            <div className="picker-head">
              <div className="filters">
                {[
                  { id: 'available', label: `AVAILABLE (${counts.available})` },
                  { id: 'unsold', label: `UNSOLD (${counts.unsold})` },
                  { id: 'sold', label: `SOLD (${counts.sold})` }
                ].map(t => (
                  <button
                    key={t.id}
                    type="button"
                    className={poolTab === t.id ? 'chosen' : ''}
                    onClick={() => setPoolTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="picker-actions">
                {poolTab === 'available' && availablePool.length > 0 && (
                  <button
                    type="button"
                    className="btn-random"
                    disabled={busy}
                    onClick={pickRandomPlayer}
                  >
                    🎲 Pick random{roleFilter !== 'All' ? ` ${roleFilter}` : ''}
                  </button>
                )}
                {poolTab === 'unsold' && counts.unsold > 0 && (
                  confirmReopenAll ? (
                    <div className="inline-confirm">
                      <span>Re-open all {counts.unsold} unsold?</span>
                      <button
                        type="button"
                        className="confirm-yes"
                        disabled={busy}
                        onClick={() => {
                          setConfirmReopenAll(false);
                          onReopenAllUnsold();
                          setPoolTab('available');
                        }}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        className="confirm-no"
                        onClick={() => setConfirmReopenAll(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={busy}
                      onClick={() => setConfirmReopenAll(true)}
                    >
                      Re-open all unsold ({counts.unsold})
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="picker-filters">
              <input
                className="search picker-search"
                placeholder="Search player name, village, or previous team…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <div className="filters role-filters">
                {ROLES.map(r => (
                  <button
                    key={r}
                    type="button"
                    className={roleFilter === r ? 'chosen' : ''}
                    onClick={() => setRoleFilter(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="picker-count">
              Showing <b>{filteredPlayers.length}</b> {poolTab} player{filteredPlayers.length === 1 ? '' : 's'}
              {search && (
                <button type="button" className="link-clear" onClick={() => setSearch('')}>Clear search</button>
              )}
            </div>

            {filteredPlayers.length ? (
              <div className="picker-grid">
                {filteredPlayers.map(p => {
                  const soldIdx = p.soldTo ? state.teams.findIndex(t => t.id === p.soldTo) : -1;
                  const soldTeam = soldIdx >= 0 ? state.teams[soldIdx] : null;
                  const soldPal = soldTeam ? getTeamPalette(soldTeam.id, soldIdx) : null;

                  return (
                    <div key={p.id} className="picker-card">
                      <PlayerAvatar player={p} size="md" />
                      <div className="picker-card-info">
                        <b>{p.name}</b>
                        <small>{p.village || 'Village N/A'} · {p.type}</small>
                        <div className="picker-card-tags">
                          <span>{p.batting}/{p.bowling}</span>
                          {hasPreviousTeam(p) && <span className="tag-prev">Prev: {p.previousTeam}</span>}
                        </div>
                      </div>

                      {poolTab === 'available' && (
                        <button
                          type="button"
                          className="btn-start"
                          disabled={busy}
                          onClick={() => onSelectPlayer(p)}
                        >
                          START
                        </button>
                      )}
                      {poolTab === 'unsold' && (
                        <button
                          type="button"
                          className="btn-reauction"
                          disabled={busy}
                          onClick={() => onReopenPlayer(p.id, true)}
                        >
                          RE-AUCTION
                        </button>
                      )}
                      {poolTab === 'sold' && soldTeam && (
                        <div className="picker-sold-tag" style={{ '--team-color': soldPal.color, '--team-soft': soldPal.soft }}>
                          <span>{soldTeam.name}</span>
                          <strong className="tabular">{formatNumber(p.soldPrice)}</strong>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-box">
                <b>No {poolTab} players found</b>
                <p>Try clearing the search or choosing a different role filter.</p>
              </div>
            )}
          </section>
          )}
        </>
      )}

      {/* Recent Results Strip with safe Undo Last Result */}
      {latestHistory && (
        <section className="section recent-admin">
          <div className="section-head compact">
            <div>
              <span className="kicker">RECENT RESULTS</span>
              <h2>Latest activity</h2>
            </div>
            {confirmUndoLast ? (
              <div className="inline-confirm">
                <span>
                  Undo {state.players.find(p => p.id === latestHistory.playerId)?.name || 'last result'}
                  {latestHistory.teamId ? ' & refund points' : ''}?
                </span>
                <button
                  type="button"
                  className="confirm-yes"
                  disabled={busy}
                  onClick={() => {
                    setConfirmUndoLast(false);
                    onUndoLastResult();
                  }}
                >
                  Yes, undo
                </button>
                <button
                  type="button"
                  className="confirm-no"
                  onClick={() => setConfirmUndoLast(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-ghost btn-sm"
                disabled={busy || Boolean(current)}
                title={current ? 'Finish or reset the active player first.' : 'Undo the most recent sold/unsold decision'}
                onClick={() => setConfirmUndoLast(true)}
              >
                ↩ Undo last result
              </button>
            )}
          </div>

          <div className="history">
            {state.history.slice(0, 5).map((h, i) => {
              const p = state.players.find(x => x.id === h.playerId);
              const tIdx = h.teamId ? state.teams.findIndex(x => x.id === h.teamId) : -1;
              const t = tIdx >= 0 ? state.teams[tIdx] : null;
              const pal = t ? getTeamPalette(t.id, tIdx) : null;
              return (
                <div key={`${h.playerId}-${h.at}-${i}`} className="history-row">
                  <div className="history-player">
                    <b>{p?.name || h.playerId}</b>
                    <small>{p?.type || ''} {h.at ? `· ${formatTimeAgo(h.at)}` : ''}</small>
                    <span className="history-mobile-team">
                      {t ? (
                        <span className="team-inline-badge badge-xs" style={{ '--team-color': pal.color, '--team-soft': pal.soft }}>
                          <i className="dot" /> {t.name}
                        </span>
                      ) : (
                        <span className="status unsold badge-xs">UNSOLD</span>
                      )}
                    </span>
                  </div>
                  <div className="history-team">
                    {t ? (
                      <span className="team-inline-badge" style={{ '--team-color': pal.color, '--team-soft': pal.soft }}>
                        <i className="dot" /> {t.name}
                      </span>
                    ) : (
                      <span className="status unsold">UNSOLD</span>
                    )}
                  </div>
                  <strong className={`tabular ${t ? 'price-sold' : 'price-unsold'}`}>
                    {t ? formatPoints(h.price) : 'UNSOLD'}
                  </strong>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Fresh Start Confirmation Alert Modal */}
      {showFreshAlert && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fresh-start-title"
          onClick={closeFreshAlert}
        >
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-warn-icon" aria-hidden="true">⚠</span>
              <div>
                <h2 id="fresh-start-title">Refresh &amp; start fresh auction?</h2>
                <p>This will clear the current auction progress and reset everything to zero.</p>
              </div>
            </div>

            <div className="modal-summary">
              <div>
                <b className="tabular">{counts.sold}</b>
                <span>Sold → Available</span>
              </div>
              <div>
                <b className="tabular">{counts.unsold}</b>
                <span>Unsold → Available</span>
              </div>
              <div>
                <b className="tabular">{state.teams.length}</b>
                <span>Teams reset to full</span>
              </div>
              <div>
                <b className="tabular">{state.history.length}</b>
                <span>History cleared</span>
              </div>
            </div>

            {totalSpent > 0 && (
              <p className="modal-note">
                Total spent points being refunded: <strong className="tabular">{formatPoints(totalSpent)}</strong>.
                {current ? ` Active lot (${current.name}) will also be cleared.` : ''}
              </p>
            )}
            {totalSpent === 0 && current && (
              <p className="modal-note">
                Active lot (<strong>{current.name}</strong>) will be cleared back to available.
              </p>
            )}

            {requiresResetWord && (
              <label className="modal-confirm-field">
                <span>Type <b>RESET</b> to confirm wiping {counts.sold} sold player{counts.sold === 1 ? '' : 's'}</span>
                <input
                  type="text"
                  className="search"
                  autoFocus
                  placeholder="Type RESET"
                  value={resetPhrase}
                  disabled={busy}
                  onChange={e => setResetPhrase(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && canConfirmFresh) confirmFreshStart();
                  }}
                />
              </label>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="btn-ghost"
                disabled={busy}
                onClick={() => downloadJsonBackup(state)}
              >
                ↓ Download backup JSON
              </button>
              <div className="modal-actions-right">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={busy}
                  onClick={closeFreshAlert}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  disabled={busy || !canConfirmFresh}
                  onClick={confirmFreshStart}
                >
                  {busy ? 'Resetting…' : 'Yes, Start Fresh'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
