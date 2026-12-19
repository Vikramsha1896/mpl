import React, { useEffect, useMemo, useState } from 'react';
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

export function LiveBoard({ state, lastSync }) {
  const [now, setNow] = useState(Date.now());
  const current = state.players.find(p => p.id === state.currentPlayerId) || null;
  const currentTeamIdx = state.teams.findIndex(t => t.id === state.currentTeamId);
  const currentTeam = currentTeamIdx >= 0 ? state.teams[currentTeamIdx] : null;
  const leaderPal = currentTeam ? getTeamPalette(currentTeam.id, currentTeamIdx) : null;
  const bidLog = state.currentBidLog || [];
  const hasBid = Boolean(current && currentTeam && bidLog.length > 0);
  const basePrice = state.rules.basePrice;
  const maxSlots = state.rules.maxSlots;

  // Keep fresh "HAMMERED!" banner visible for 15 seconds after a sale/unsold event.
  useEffect(() => {
    if (!state.lastResult?.at) return undefined;
    const t = setInterval(() => setNow(Date.now()), 2000);
    return () => clearInterval(t);
  }, [state.lastResult?.at]);

  const showLastBanner = useMemo(() => {
    if (current || !state.lastResult?.at) return false;
    const ageMs = now - new Date(state.lastResult.at).getTime();
    return Number.isFinite(ageMs) && ageMs >= -5000 && ageMs < 15000;
  }, [current, state.lastResult, now]);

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

  const bannerPlayer = showLastBanner ? state.players.find(p => p.id === state.lastResult.playerId) : null;
  const bannerTeamIdx = showLastBanner && state.lastResult.teamId
    ? state.teams.findIndex(t => t.id === state.lastResult.teamId)
    : -1;
  const bannerTeam = bannerTeamIdx >= 0 ? state.teams[bannerTeamIdx] : null;
  const bannerPal = bannerTeam ? getTeamPalette(bannerTeam.id, bannerTeamIdx) : null;

  return (
    <main className="wrap">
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
          >
            <PlayerAvatar player={bannerPlayer} size="xl" />
            <div className="hammer-banner-body">
              <span className="hammer-stamp">{bannerTeam ? 'SOLD!' : 'UNSOLD'}</span>
              <h2>{bannerPlayer.name}</h2>
              <p>{bannerPlayer.village} · {bannerPlayer.type}</p>
            </div>
            {bannerTeam ? (
              <div className="hammer-banner-price">
                <small>SOLD TO</small>
                <b>{bannerTeam.name}</b>
                <strong className="tabular">{formatPoints(state.lastResult.price)}</strong>
              </div>
            ) : (
              <div className="hammer-banner-price">
                <small>STATUS</small>
                <b>Passed to Round 2</b>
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
                  <span>{m.slotsLeft} slots left</span>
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
                      <small>{p?.type || ''} {h.at ? `· ${formatTimeAgo(h.at)}` : ''}</small>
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
