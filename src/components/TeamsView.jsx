import React from 'react';
import {
  exportCsvFile,
  formatNumber,
  formatPoints,
  getRoleCounts,
  getRoleShort,
  getTeamInitials,
  getTeamMetrics,
  getTeamPalette
} from '../utils/auction.js';

export function TeamsView({ state, isAdmin = false }) {
  const maxSlots = state.rules.maxSlots;
  const totalBudget = state.teams.reduce((sum, t) => sum + Number(t.budget || 0), 0);
  const totalSpent = state.teams.reduce((sum, t) => sum + Number(t.spent || 0), 0);
  const totalBought = state.teams.reduce((sum, t) => sum + (t.players?.length || 0), 0);

  const handleExportRosters = () => {
    const rows = [];
    for (const team of state.teams) {
      const m = getTeamMetrics(team, state.rules);
      if (!team.players.length) {
        rows.push([team.name, '—', '—', '—', 0, m.spent, m.remaining, `${m.purchased}/${maxSlots}`]);
        continue;
      }
      for (const pid of team.players) {
        const p = state.players.find(x => x.id === pid);
        rows.push([
          team.name,
          p?.name || pid,
          p?.type || '',
          p?.village || '',
          p?.soldPrice || 0,
          m.spent,
          m.remaining,
          `${m.purchased}/${maxSlots}`
        ]);
      }
    }
    exportCsvFile(
      'mpl-season4-team-rosters.csv',
      ['Team', 'Player', 'Role', 'Village', 'Sold Price (pts)', 'Team Total Spent', 'Team Remaining', 'Slots Filled'],
      rows
    );
  };

  return (
    <main className="wrap">
      <section className="section top-section">
        <div className="section-head">
          <div>
            <span className="kicker">TEAM PURSES &amp; SQUADS</span>
            <h1>Franchise standings</h1>
          </div>
          <div className="head-actions">
            <div className="mini-stat-row">
              <span>Purse left <b>{formatPoints(totalBudget - totalSpent)}</b></span>
              <span>Players bought <b>{totalBought}/{state.teams.length * maxSlots}</b></span>
            </div>
            {isAdmin && (
              <button className="btn-ghost" onClick={handleExportRosters}>Export rosters CSV</button>
            )}
          </div>
        </div>

        <div className="team-grid team-grid-expanded">
          {state.teams.map((team, idx) => {
            const pal = getTeamPalette(team.id, idx);
            const m = getTeamMetrics(team, state.rules);
            const roles = getRoleCounts(team, state.players);
            const rosterPlayers = (team.players || [])
              .map(id => state.players.find(p => p.id === id))
              .filter(Boolean)
              .sort((a, b) => (b.soldPrice || 0) - (a.soldPrice || 0));

            return (
              <article
                key={team.id}
                className="team-card team-card-expanded"
                style={{ '--team-color': pal.color, '--team-soft': pal.soft, '--team-border': pal.border }}
              >
                <div className="team-card-head">
                  <span className="team-icon">{getTeamInitials(team.name)}</span>
                  <div className="team-card-title">
                    <b>{team.name}</b>
                    <small>{m.purchased}/{maxSlots} players · {m.slotsLeft} slots left</small>
                  </div>
                </div>

                <div className="team-purse-highlight">
                  <small>POINTS REMAINING</small>
                  <strong className="tabular">{formatNumber(m.remaining)} <span>pts</span></strong>
                </div>

                <div className="bar">
                  <i style={{ width: `${m.spentPct}%` }} />
                </div>

                <div className="team-foot tabular">
                  <span>Spent {formatNumber(m.spent)}</span>
                  <span>
                    {state.rules.reserveEnabled ? `Max bid ${formatNumber(m.maxBid)}` : `Avg ${formatNumber(m.avgPrice)}`}
                  </span>
                </div>

                <div className="role-pills">
                  <span><b>{roles.BAT}</b> BAT</span>
                  <span><b>{roles.AR}</b> AR</span>
                  <span><b>{roles.BOWL}</b> BOWL</span>
                  <span><b>{roles.WK}</b> WK</span>
                </div>

                <div className="roster">
                  {rosterPlayers.length ? (
                    rosterPlayers.map(p => (
                      <div key={p.id}>
                        <span className="roster-player">
                          <b>{p.name}</b>
                          <small>{getRoleShort(p.type)}</small>
                        </span>
                        <strong className="tabular">{formatNumber(p.soldPrice)}</strong>
                      </div>
                    ))
                  ) : (
                    <p className="roster-empty">No players purchased yet</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
