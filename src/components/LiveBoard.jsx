import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PlayerAvatar } from './PlayerAvatar.jsx';
import {
  formatNumber,
  formatPoints,
  formatTimeAgo,
  getTeamInitials,
  getTeamMetrics,
  getTeamPalette,
  hasPreviousTeam
} from '../utils/auction.js';

const CONFETTI_PIECES = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2;
  const dist = 120 + (i % 4) * 58;
  return {
    id: i,
    tx: `${Math.round(Math.cos(angle) * dist)}px`,
    ty: `${Math.round(Math.sin(angle) * dist - 30)}px`,
    rot: `${(i % 2 === 0 ? 1 : -1) * (160 + (i % 5) * 45)}deg`,
    delay: `${(i % 6) * 0.04}s`,
    colorIndex: i % 4
  };
});

export function LiveBoard({ state, lastSync }) {
  const [activeOverlay, setActiveOverlay] = useState(null); // { key, result, startedAt, duration }
  const seenResultKeyRef = useRef(null);

  const current = state.players.find(p => p.id === state.currentPlayerId) || null;
  const currentTeamIdx = state.teams.findIndex(t => t.id === state.currentTeamId);
  const currentTeam = currentTeamIdx >= 0 ? state.teams[currentTeamIdx] : null;
  const leaderPal = currentTeam ? getTeamPalette(currentTeam.id, currentTeamIdx) : null;
  const bidLog = state.currentBidLog || [];
  const hasBid = Boolean(current && currentTeam && bidLog.length > 0);
  const basePrice = state.rules.basePrice;
  const maxSlots = state.rules.maxSlots;

  const lastResult = state.lastResult || null;
  const resultKey = lastResult?.at ? `${lastResult.playerId}-${lastResult.at}` : '';

  // Trigger the cracking overlay purely on state transition (immune to device clock differences!).
  useEffect(() => {
    if (!resultKey) {
      seenResultKeyRef.current = '';
      setActiveOverlay(null);
      return;
    }

    // First snapshot on page load: don't slam an old past result over the user's screen,
    // unless the timestamp is genuinely fresh (within 5s of local clock).
    if (seenResultKeyRef.current === null) {
      seenResultKeyRef.current = resultKey;
      const age = Date.now() - new Date(lastResult.at).getTime();
      if (!current && Number.isFinite(age) && age >= -5000 && age < 5000) {
        const duration = lastResult.teamId ? 5500 : 4500;
        setActiveOverlay({ key: resultKey, result: lastResult, duration });
      }
      return;
    }

    // Any new SOLD / UNSOLD hammered while the Live Board is open always fires the full overlay!
    if (seenResultKeyRef.current !== resultKey) {
      seenResultKeyRef.current = resultKey;
      if (!current) {
        const duration = lastResult.teamId ? 5500 : 4500;
        setActiveOverlay({ key: resultKey, result: lastResult, duration });
      }
    }
  }, [resultKey, lastResult, current]);

  // Clear overlay immediately when the next player goes live.
  useEffect(() => {
    if (current && activeOverlay) {
      setActiveOverlay(null);
    }
  }, [current, activeOverlay]);

  // Auto-dismiss overlay after its exact local duration (always 5.5s SOLD / 4.5s UNSOLD).
  useEffect(() => {
    if (!activeOverlay) return undefined;
    const timer = window.setTimeout(() => setActiveOverlay(null), activeOverlay.duration);
    return () => window.clearTimeout(timer);
  }, [activeOverlay]);

  const showLastBanner = !current && Boolean(lastResult?.playerId);
  const showCrackOverlay = !current && Boolean(activeOverlay);
  const overlayResult = activeOverlay?.result || lastResult;
  const overlayDuration = activeOverlay?.duration || (overlayResult?.teamId ? 5500 : 4500);

  const dismissOverlay = () => setActiveOverlay(null);
  const replayOverlay = () => {
    if (!lastResult || current) return;
    const duration = lastResult.teamId ? 5500 : 4500;
    setActiveOverlay({ key: `${resultKey}-${Date.now()}`, result: lastResult, duration });
  };

  useEffect(() => {
    if (!showCrackOverlay) return undefined;
    const onKey = e => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        dismissOverlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCrackOverlay]);

  const counts = useMemo(() => {
    let available = 0;
    let sold = 0;
    let unsold = 0;
    for (const p of state.players) {
      if (p.status === 'available') available += 1;
      else if (p.status === 'sold') sold += 1;
      else if (p.status === 'unsold') unsold += 1;
    }
    return { available, sold, unsold };
  }, [state.players]);

  const topBuys = useMemo(() => {
    return state.players
      .filter(p => p.status === 'sold' && p.soldPrice > 0)
      .sort((a, b) => (b.soldPrice || 0) - (a.soldPrice || 0))
      .slice(0, 5);
  }, [state.players]);

  const bannerPlayer = showLastBanner ? state.players.find(p => p.id === lastResult.playerId) : null;
  const bannerTeamIdx = showLastBanner && lastResult.teamId
    ? state.teams.findIndex(t => t.id === lastResult.teamId)
    : -1;
  const bannerTeam = bannerTeamIdx >= 0 ? state.teams[bannerTeamIdx] : null;
  const bannerPal = bannerTeam ? getTeamPalette(bannerTeam.id, bannerTeamIdx) : null;

  const overlayPlayer = showCrackOverlay ? state.players.find(p => p.id === overlayResult?.playerId) : null;
  const overlayTeamIdx = showCrackOverlay && overlayResult?.teamId
    ? state.teams.findIndex(t => t.id === overlayResult.teamId)
    : -1;
  const overlayTeam = overlayTeamIdx >= 0 ? state.teams[overlayTeamIdx] : null;
  const overlayPal = overlayTeam ? getTeamPalette(overlayTeam.id, overlayTeamIdx) : null;

  return (
    <main className="wrap">
      {/* Fullscreen IPL-style Cracking SOLD / UNSOLD Overlay */}
      {showCrackOverlay && overlayPlayer && (
        <div
          key={activeOverlay.key}
          className={`crack-overlay ${overlayTeam ? 'is-sold' : 'is-unsold'}`}
          role="dialog"
          aria-live="assertive"
          aria-label={overlayTeam ? `${overlayPlayer.name} sold to ${overlayTeam.name}` : `${overlayPlayer.name} unsold`}
          onClick={dismissOverlay}
          style={overlayPal ? {
            '--crack-accent': overlayPal.color,
            '--crack-dark': overlayPal.dark,
            '--overlay-duration': `${overlayDuration}ms`
          } : {
            '--overlay-duration': `${overlayDuration}ms`
          }}
        >
          <div className="crack-stage" onClick={e => e.stopPropagation()}>
            {/* Radial shockwave ring */}
            <div className="crack-shockwave" aria-hidden="true" />

            {/* SOLD confetti burst OR UNSOLD shattering crack lines */}
            {overlayTeam ? (
              <div className="confetti-burst" aria-hidden="true">
                {CONFETTI_PIECES.map(piece => (
                  <i
                    key={piece.id}
                    className={`confetti-piece c${piece.colorIndex}`}
                    style={{
                      '--tx': piece.tx,
                      '--ty': piece.ty,
                      '--rot': piece.rot,
                      '--delay': piece.delay
                    }}
                  />
                ))}
              </div>
            ) : (
              <svg className="crack-svg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <path d="M300 185 L260 120 L215 92 L170 40" />
                <path d="M300 185 L345 128 L410 95 L465 30" />
                <path d="M300 185 L235 210 L175 265 L95 310" />
                <path d="M300 185 L368 218 L435 255 L520 330" />
                <path d="M300 185 L295 100 L315 20" />
                <path d="M300 185 L312 275 L288 375" />
                <path d="M260 120 L275 72" />
                <path d="M368 218 L392 162" />
              </svg>
            )}

            <button
              type="button"
              className="crack-close"
              aria-label="Close overlay"
              onClick={dismissOverlay}
            >
              ×
            </button>

            <div className="crack-gavel" aria-hidden="true">🔨</div>

            <div className="crack-avatar-ring">
              <PlayerAvatar player={overlayPlayer} size="xl" />
            </div>

            <div className={`crack-stamp ${overlayTeam ? 'sold' : 'unsold'}`}>
              {overlayTeam ? 'SOLD!' : 'UNSOLD'}
            </div>

            <h2 className="crack-player-name">{overlayPlayer.name}</h2>
            <p className="crack-player-meta">
              {overlayPlayer.village || 'Village N/A'} · {overlayPlayer.type}
            </p>

            {overlayTeam ? (
              <div className="crack-result-box sold">
                <div className="crack-winner">
                  <span className="leader-badge">{getTeamInitials(overlayTeam.name)}</span>
                  <div>
                    <small>SOLD TO</small>
                    <b>{overlayTeam.name}</b>
                  </div>
                </div>
                <div className="crack-price tabular">
                  <small>WINNING BID</small>
                  <strong>{formatNumber(overlayResult.price)} <span>PTS</span></strong>
                </div>
              </div>
            ) : (
              <div className="crack-result-box unsold">
                <strong>PASSED TO ROUND 2</strong>
                <small>No bids placed at base price {formatPoints(basePrice)}</small>
              </div>
            )}

            <span className="crack-tap-hint">Tap anywhere to dismiss</span>
            <div className="crack-progress" aria-hidden="true"><i /></div>
          </div>
        </div>
      )}

      <section className="hero">
        <div className="hero-top">
          <div>
            <span className="kicker">MPL SEASON 04 · LIVE AUCTION</span>
            <h1>{current ? 'Player on the block' : showLastBanner ? 'Hammer dropped!' : 'Auction floor'}</h1>
          </div>
          <span className="live-tag"><i /> {current ? 'BIDDING LIVE' : 'STANDBY'}</span>
        </div>

        {current ? (
          <>
            <div className="live-stage">
              <div className="live-player-col">
                <PlayerAvatar player={current} size="xl" />
                <div className="player-main">
                  <span className="kicker">NOW BIDDING · #{current.id.toUpperCase()}</span>
                  <h2 className="live-player-name">{current.name}</h2>
                  <p className="live-player-sub">{current.village || 'Village N/A'} · {current.type}</p>
                  <div className="chips">
                    <span>{current.batting} bat</span>
                    <span>{current.bowling} bowl</span>
                    {hasPreviousTeam(current) && <span className="chip-gold">Prev: {current.previousTeam}</span>}
                  </div>
                </div>
              </div>

              <div className="live-bid-col">
                <div className="live-points-box">
                  <small>{hasBid ? 'CURRENT BID' : 'BASE PRICE'}</small>
                  <strong className="live-points-num tabular" key={`${current.id}-${state.currentBid}`}>
                    {formatNumber(hasBid ? state.currentBid : basePrice)}
                    <span>PTS</span>
                  </strong>
                </div>

                <div
                  className={`live-team-box ${currentTeam ? 'active' : ''}`}
                  style={leaderPal ? { '--leader-color': leaderPal.color, '--leader-dark': leaderPal.dark } : undefined}
                >
                  <small>HIGHEST BIDDER</small>
                  {currentTeam ? (
                    <div className="live-team-badge">
                      <span className="leader-badge">{getTeamInitials(currentTeam.name)}</span>
                      <b>{currentTeam.name}</b>
                    </div>
                  ) : (
                    <b className="no-bid-text">Waiting for opening bid</b>
                  )}
                </div>
              </div>
            </div>

            {bidLog.length > 0 && (
              <div className="bid-trail bid-trail-hero">
                <span className="bid-trail-label">BIDDING WAR</span>
                <div className="bid-trail-items">
                  {bidLog.slice(-6).map((b, i, arr) => {
                    const tIdx = state.teams.findIndex(t => t.id === b.teamId);
                    const t = tIdx >= 0 ? state.teams[tIdx] : null;
                    const p = getTeamPalette(b.teamId, tIdx >= 0 ? tIdx : 0);
                    return (
                      <span
                        key={`${b.at}-${i}`}
                        className={`trail-chip ${i === arr.length - 1 ? 'latest' : ''}`}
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
          </>
        ) : showLastBanner && bannerPlayer ? (
          <div
            className={`hammer-banner ${bannerTeam ? 'sold-banner' : 'unsold-banner'}`}
            style={bannerPal ? { '--leader-color': bannerPal.color } : undefined}
            onClick={replayOverlay}
            role="button"
            tabIndex={0}
            title="Tap to replay celebration"
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                replayOverlay();
              }
            }}
          >
            <PlayerAvatar player={bannerPlayer} size="xl" />
            <div className="hammer-banner-body">
              <span className="hammer-stamp stamp-angled">{bannerTeam ? 'SOLD!' : 'UNSOLD'}</span>
              <h2>{bannerPlayer.name}</h2>
              <p>{bannerPlayer.village || 'Village N/A'} · {bannerPlayer.type}</p>
            </div>
            {bannerTeam ? (
              <div className="hammer-banner-price">
                <small>SOLD TO</small>
                <b>{bannerTeam.name}</b>
                <strong className="tabular">{formatPoints(lastResult.price)}</strong>
                <span className="hammer-replay-pill">Replay ↻</span>
              </div>
            ) : (
              <div className="hammer-banner-price">
                <small>STATUS</small>
                <b>Passed to Round 2</b>
                <span className="hammer-replay-pill">Replay ↻</span>
              </div>
            )}
          </div>
        ) : state.players.length === 0 ? (
          <div className="waiting">
            <div className="waiting-icon">📋</div>
            <h2>Waiting for player list</h2>
            <p>The admin will upload the player sheet shortly to begin the auction.</p>
          </div>
        ) : (
          <div className="waiting">
            <div className="waiting-icon">⚒</div>
            <h2>Waiting for next player</h2>
            <p>The auctioneer will bring the next player onto the block shortly.</p>
          </div>
        )}
      </section>

      <section className="summary">
        <div><small>REGISTERED</small><b className="tabular">{state.players.length}</b></div>
        <div><small>AVAILABLE</small><b className="tabular">{counts.available}</b></div>
        <div><small>SOLD</small><b className="tabular text-green">{counts.sold}</b></div>
        <div><small>UNSOLD</small><b className="tabular text-amber">{counts.unsold}</b></div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <span className="kicker">FRANCHISE PURSES</span>
            <h2>Points remaining</h2>
          </div>
          <span className="muted">Synced {lastSync || '—'}</span>
        </div>

        <div className="team-grid">
          {state.teams.map((team, idx) => {
            const pal = getTeamPalette(team.id, idx);
            const m = getTeamMetrics(team, state.rules);
            const isLeading = current && state.currentTeamId === team.id;
            return (
              <article
                key={team.id}
                className={`team-card ${isLeading ? 'team-card-leading' : ''}`}
                style={{ '--team-color': pal.color, '--team-soft': pal.soft, '--team-border': pal.border }}
              >
                <div className="team-card-head">
                  <span className="team-icon">{getTeamInitials(team.name)}</span>
                  <div className="team-card-title">
                    <b>{team.name}</b>
                    <small>{m.purchased}/{maxSlots} players</small>
                  </div>
                  {isLeading && <span className="lead-pill">BIDDING</span>}
                </div>

                <strong className="remaining tabular">{formatNumber(m.remaining)} <span>pts</span></strong>
                <div className="bar"><i style={{ width: `${m.spentPct}%` }} /></div>
                <div className="team-foot tabular">
                  <span>Spent {formatNumber(m.spent)}</span>
                  <span>{m.slotsLeft} left</span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <div className="live-bottom-grid">
        <section className="section">
          <div className="section-head">
            <div>
              <span className="kicker">RECENT RESULTS</span>
              <h2>Latest auction activity</h2>
            </div>
          </div>
          {state.history.length ? (
            <div className="history">
              {state.history.slice(0, 8).map((h, i) => {
                const p = state.players.find(x => x.id === h.playerId);
                const tIdx = h.teamId ? state.teams.findIndex(x => x.id === h.teamId) : -1;
                const t = tIdx >= 0 ? state.teams[tIdx] : null;
                const pal = t ? getTeamPalette(t.id, tIdx) : null;
                return (
                  <div className="history-row" key={`${h.playerId}-${h.at}-${i}`}>
                    <div className="history-player">
                      <b>{p?.name || 'Player'}</b>
                      <small>
                        {p?.type || ''}
                        {h.at ? ` · ${formatTimeAgo(h.at)}` : ''}
                      </small>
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
          ) : (
            <div className="panel muted-panel">No auction results yet.</div>
          )}
        </section>

        {topBuys.length > 0 && (
          <section className="section">
            <div className="section-head">
              <div>
                <span className="kicker">MARQUEE PICKS</span>
                <h2>Top buys</h2>
              </div>
            </div>
            <div className="history">
              {topBuys.map((p, i) => {
                const tIdx = state.teams.findIndex(x => x.id === p.soldTo);
                const t = tIdx >= 0 ? state.teams[tIdx] : null;
                const pal = t ? getTeamPalette(t.id, tIdx) : null;
                return (
                  <div className="history-row top-buy-row" key={p.id}>
                    <div className="history-player">
                      <span className="rank-num">#{i + 1}</span>
                      <div>
                        <b>{p.name}</b>
                        <small>{t?.name || '—'}</small>
                      </div>
                    </div>
                    <strong className="tabular top-buy-price" style={pal ? { color: pal.text } : undefined}>
                      {formatPoints(p.soldPrice)}
                    </strong>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
