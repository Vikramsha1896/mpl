import React, { useMemo, useState } from 'react';
import { PlayerAvatar } from './PlayerAvatar.jsx';
import { downloadSampleExcel } from '../utils/excel.js';
import {
  ROLES,
  exportCsvFile,
  formatNumber,
  getTeamPalette,
  hasPreviousTeam
} from '../utils/auction.js';

export function PlayersView({ state, onOpenImport }) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('All');

  const counts = useMemo(() => {
    const c = { available: 0, sold: 0, unsold: 0, all: state.players.length };
    for (const p of state.players) {
      if (p.status in c) c[p.status] += 1;
    }
    return c;
  }, [state.players]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.players.filter(p => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (roleFilter !== 'All' && p.type !== roleFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.village} ${p.type} ${p.previousTeam || ''}`.toLowerCase().includes(q);
    });
  }, [state.players, statusFilter, roleFilter, search]);

  const handleExportPlayers = () => {
    const rows = state.players.map(p => {
      const team = p.soldTo ? state.teams.find(t => t.id === p.soldTo)?.name || p.soldTo : '';
      return [
        p.id,
        p.name,
        p.village,
        p.type,
        p.batting,
        p.bowling,
        hasPreviousTeam(p) ? p.previousTeam : 'New',
        p.status.toUpperCase(),
        team,
        p.soldPrice || 0
      ];
    });
    exportCsvFile(
      'mpl-season4-players.csv',
      ['ID', 'Name', 'Village', 'Role', 'Batting', 'Bowling', 'Previous Team', 'Status', 'Sold To', 'Sold Price (pts)'],
      rows
    );
  };

  return (
    <main className="wrap">
      <section className="section top-section">
        <div className="section-head">
          <div>
            <span className="kicker">PLAYER DIRECTORY</span>
            <h1>Registered players ({visible.length})</h1>
          </div>
          <div className="head-actions">
            <input
              className="search directory-search"
              placeholder="Search name, village, role, prev team…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <button type="button" className="btn-ghost" onClick={downloadSampleExcel}>↓ Sample Excel</button>
            <button type="button" className="btn-primary btn-sm" onClick={onOpenImport}>↑ Upload Excel</button>
            {state.players.length > 0 && (
              <button type="button" className="btn-ghost" onClick={handleExportPlayers}>Export CSV</button>
            )}
          </div>
        </div>

        <div className="filter-bar">
          <div className="filters">
            {['all', 'available', 'sold', 'unsold'].map(f => (
              <button
                key={f}
                className={statusFilter === f ? 'chosen' : ''}
                onClick={() => setStatusFilter(f)}
              >
                {f.toUpperCase()} ({counts[f]})
              </button>
            ))}
          </div>
          <div className="filters role-filters">
            {ROLES.map(r => (
              <button
                key={r}
                className={roleFilter === r ? 'chosen' : ''}
                onClick={() => setRoleFilter(r)}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>PLAYER</th>
                <th>VILLAGE</th>
                <th>ROLE</th>
                <th>BAT / BOWL</th>
                <th>PREV TEAM</th>
                <th>STATUS</th>
                <th>SOLD TO / POINTS</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(p => {
                const teamIndex = state.teams.findIndex(t => t.id === p.soldTo);
                const team = teamIndex >= 0 ? state.teams[teamIndex] : null;
                const pal = team ? getTeamPalette(team.id, teamIndex) : null;
                const isLive = state.currentPlayerId === p.id;
                return (
                  <tr key={p.id} className={isLive ? 'row-live' : ''}>
                    <td>
                      <div className="player-cell">
                        <PlayerAvatar player={p} size="sm" />
                        <b>{p.name}</b>
                        {isLive && <span className="pill-live-mini">ON BLOCK</span>}
                      </div>
                    </td>
                    <td>{p.village || '—'}</td>
                    <td>{p.type}</td>
                    <td>{p.batting} / {p.bowling}</td>
                    <td>{hasPreviousTeam(p) ? p.previousTeam : '—'}</td>
                    <td><span className={`status ${isLive ? 'live' : p.status}`}>{isLive ? 'ON BLOCK' : p.status}</span></td>
                    <td>
                      {p.status === 'sold' && team ? (
                        <span className="sold-cell" style={{ '--team-color': pal.color, '--team-soft': pal.soft }}>
                          <i className="dot" />
                          <span>{team.name}</span>
                          <strong className="tabular">{formatNumber(p.soldPrice)} pts</strong>
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                );
              })}
              {!visible.length && (
                <tr>
                  <td colSpan={7} className="table-empty">
                    {state.players.length === 0
                      ? 'No players uploaded yet. Click "Upload Excel" above to import players.'
                      : 'No players match your current filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
