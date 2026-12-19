import React, { useEffect, useMemo, useState } from 'react';
import { getDriveFileId, getDriveImageCandidates, getPlayerInitials } from '../utils/auction.js';

export function PlayerAvatar({ player, size = 'md', className = '', showFallbackLink = false }) {
  const thumbSize = size === 'xl' || size === 'lg' ? 600 : 200;
  const driveId = useMemo(() => getDriveFileId(player?.photo), [player?.photo]);
  const candidates = useMemo(
    () => getDriveImageCandidates(player?.photo, thumbSize),
    [player?.photo, thumbSize]
  );
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [usePreview, setUsePreview] = useState(false);

  useEffect(() => {
    setCandidateIdx(0);
    setUsePreview(false);
  }, [player?.id, player?.photo, thumbSize]);

  const src = candidates[candidateIdx] || '';
  const showImage = Boolean(src) && !usePreview;
  const showPreview = Boolean(usePreview && driveId);
  const eager = size === 'lg' || size === 'xl';

  const handleImageError = () => {
    setCandidateIdx(idx => idx + 1);
  };

  return (
    <div className={`avatar-wrap ${className}`.trim()}>
      <div className={`avatar avatar-${size}`} aria-hidden={!showImage && !showPreview}>
        {showPreview ? (
          <iframe
            src={`https://drive.google.com/file/d/${driveId}/preview`}
            title={`${player?.name || 'Player'} photo`}
            allow="autoplay"
            loading="eager"
          />
        ) : showImage ? (
          <img
            key={src}
            src={src}
            alt={player?.name || 'Player'}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={handleImageError}
          />
        ) : (
          <span>{getPlayerInitials(player?.name)}</span>
        )}
      </div>
      {!showImage && showFallbackLink && player?.photo && (
        <div className="avatar-actions">
          {driveId && (
            <button
              type="button"
              className="avatar-open-link"
              onClick={() => setUsePreview(v => !v)}
              title="Toggle embedded Google Drive preview (works when signed into Google in Chrome)."
            >
              {usePreview ? 'Hide' : 'Preview'}
            </button>
          )}
          <a
            className="avatar-open-link"
            href={player.photo}
            target="_blank"
            rel="noopener noreferrer"
            title="Open photo directly in Google Drive to check sharing permission ('Anyone with the link → Viewer')."
          >
            Open ↗
          </a>
        </div>
      )}
    </div>
  );
}
