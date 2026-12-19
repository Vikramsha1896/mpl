import React, { useEffect, useRef, useState } from 'react';
import {
  downloadSampleExcel,
  getPlayerDuplicateKey,
  parsePlayersExcelFile
} from '../utils/excel.js';

const FIELD_LABELS = {
  name: 'Player Name',
  village: 'Village',
  type: 'Player Type',
  batting: 'Batting',
  bowling: 'Bowling',
  previouslyPlayed: 'Prev Played',
  previousTeam: 'Prev Team',
  photo: 'Photo'
};

export function ImportExcelModal({ open, state, busy, onClose, onConfirmImport }) {
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState(null);
  const [mode, setMode] = useState('replace');
  const fileInputRef = useRef(null);

  const existingCount = state.players.length;
  const soldCount = state.players.filter(p => p.status === 'sold').length;
  const hasLiveLot = Boolean(state.currentPlayerId);

  useEffect(() => {
    if (!open) return;
    setError('');
    setParsed(null);
    setDragging(false);
    setMode(existingCount > 0 ? 'append' : 'replace');
  }, [open, existingCount]);

  useEffect(() => {
    if (!open) return undefined;
    const onEsc = e => {
      if (e.key === 'Escape' && !busy && !parsing) onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, busy, parsing, onClose]);

  if (!open) return null;

  const handleFile = async file => {
    if (!file) return;
    setError('');
    setParsing(true);
    try {
      const result = await parsePlayersExcelFile(file);
      setParsed(result);
    } catch (e) {
      setParsed(null);
      setError(e.message || 'Could not read Excel file.');
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = e => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  };

  const newOnlyCount = (() => {
    if (!parsed) return 0;
    const existingKeys = new Set(state.players.map(getPlayerDuplicateKey));
    return parsed.players.filter(p => !existingKeys.has(getPlayerDuplicateKey(p))).length;
  })();

  const handleSubmit = async () => {
    if (!parsed || busy) return;
    const finalMode = existingCount === 0 ? 'replace' : mode;
    const ok = await onConfirmImport(parsed.players, finalMode, parsed.fileName);
    if (ok) onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-excel-title"
      onClick={() => (!busy && !parsing ? onClose() : undefined)}
    >
      <div className="modal-card modal-wide" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-icon-blue" aria-hidden="true">↑</span>
          <div>
            <h2 id="import-excel-title">Import players from Excel</h2>
            <p>Upload your Google Form sheet or Excel/CSV file (.xlsx, .xls, .csv).</p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="sr-only"
          onChange={e => handleFile(e.target.files?.[0])}
        />

        {!parsed ? (
          <>
            <div
              className={`dropzone ${dragging ? 'dragging' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >
              <div className="dropzone-icon">📄</div>
              <strong>{parsing ? 'Reading spreadsheet…' : 'Drop Excel / CSV file here or click to browse'}</strong>
              <span>Supports Google Form exports (Form responses 1) including Bating Type and Drive photo links</span>
            </div>

            {error && <div className="inline-error">{error}</div>}

            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={downloadSampleExcel}>
                ↓ Download sample Excel
              </button>
              <button type="button" className="btn-ghost" disabled={parsing} onClick={onClose}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="import-meta-bar">
              <div>
                <b>{parsed.fileName}</b>
                <small>Sheet: {parsed.sheetName}</small>
              </div>
              <button type="button" className="link-clear" onClick={() => setParsed(null)}>
                Choose another file
              </button>
            </div>

            <div className="modal-summary">
              <div>
                <b className="tabular">{parsed.players.length}</b>
                <span>Valid players</span>
              </div>
              <div>
                <b className="tabular">{Object.keys(parsed.mappedHeaders).length}</b>
                <span>Columns matched</span>
              </div>
              <div>
                <b className="tabular">{parsed.skippedDuplicates}</b>
                <span>Duplicates skipped</span>
              </div>
              <div>
                <b className="tabular">{parsed.skippedEmpty}</b>
                <span>Blank rows skipped</span>
              </div>
            </div>

            <div className="mapped-chips">
              {Object.keys(parsed.mappedHeaders).map(field => (
                <span key={field} className="chip-ok">✓ {FIELD_LABELS[field] || field}</span>
              ))}
            </div>

            {parsed.ignoredHeaders.length > 0 && (
              <div className="privacy-note">
                <b>Privacy protected:</b> Ignored extra columns (not stored):{' '}
                {parsed.ignoredHeaders.slice(0, 6).map(h => (h.length > 26 ? `${h.slice(0, 26)}…` : h)).join(', ')}
                {parsed.ignoredHeaders.length > 6 ? ` +${parsed.ignoredHeaders.length - 6} more` : ''}.
              </div>
            )}

            {existingCount > 0 && (
              <div className="import-mode-group">
                <label className={`mode-option ${mode === 'append' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="importMode"
                    value="append"
                    checked={mode === 'append'}
                    onChange={() => setMode('append')}
                  />
                  <div>
                    <b>Add new players only ({newOnlyCount} new)</b>
                    <small>Keeps current teams, sold prices, and auction history safe.</small>
                  </div>
                </label>

                <label className={`mode-option danger ${mode === 'replace' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="importMode"
                    value="replace"
                    checked={mode === 'replace'}
                    disabled={hasLiveLot}
                    onChange={() => setMode('replace')}
                  />
                  <div>
                    <b>Replace all players &amp; start fresh ({parsed.players.length})</b>
                    <small>
                      {hasLiveLot
                        ? 'Disabled while a player is live on the block.'
                        : soldCount > 0
                          ? `Clears ${soldCount} sold player(s), team purses, and history.`
                          : 'Replaces current player list and resets all teams.'}
                    </small>
                  </div>
                </label>
              </div>
            )}

            <div className="preview-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>PLAYER NAME</th>
                    <th>VILLAGE</th>
                    <th>ROLE</th>
                    <th>BAT / BOWL</th>
                    <th>PREV TEAM</th>
                    <th>PHOTO</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.players.slice(0, 5).map((p, i) => (
                    <tr key={`${p.name}-${i}`}>
                      <td className="tabular">{i + 1}</td>
                      <td><b>{p.name}</b></td>
                      <td>{p.village || '—'}</td>
                      <td>{p.type}</td>
                      <td>{p.batting} / {p.bowling}</td>
                      <td>{p.previousTeam !== 'None' ? p.previousTeam : '—'}</td>
                      <td>{p.photo ? '✓ Link' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsed.players.length > 5 && (
                <div className="preview-more">…and {parsed.players.length - 5} more player(s)</div>
              )}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={downloadSampleExcel}>
                ↓ Sample Excel
              </button>
              <div className="modal-actions-right">
                <button type="button" className="btn-ghost" disabled={busy} onClick={onClose}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={existingCount > 0 && mode === 'replace' && soldCount > 0 ? 'btn-danger' : 'btn-primary'}
                  disabled={busy || (existingCount > 0 && mode === 'append' && newOnlyCount === 0)}
                  onClick={handleSubmit}
                >
                  {busy
                    ? 'Importing…'
                    : existingCount === 0
                      ? `Import ${parsed.players.length} Players`
                      : mode === 'append'
                        ? `Add ${newOnlyCount} New Player${newOnlyCount === 1 ? '' : 's'}`
                        : `Replace with ${parsed.players.length} Players`}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
