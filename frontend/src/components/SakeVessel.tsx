import React from 'react';
import { WordOption } from '../types';

export interface RippleEvent {
  id: number;
  color: string;
}

interface SakeVesselProps {
  selectedWords: WordOption[];
  hasFreeText: boolean;
  ripples: RippleEvent[];
  isSearching: boolean;
  loadingMessage?: string;
}

export const SakeVessel: React.FC<SakeVesselProps> = ({
  selectedWords,
  hasFreeText,
  ripples,
  isSearching,
  loadingMessage,
}) => {
  const totalCount = selectedWords.length + (hasFreeText ? 1 : 0);
  const latest = selectedWords[selectedWords.length - 1];
  const prev = selectedWords[selectedWords.length - 2];
  const older = selectedWords[selectedWords.length - 3];

  const c1 = latest?.tintColor ?? '#E8E4DA';
  const c2 = prev?.tintColor ?? latest?.dropColor ?? '#DCE4EC';
  const c3 = older?.tintColor ?? '#EAE6DD';
  const accent = latest?.dropColor ?? '#4E6385';

  return (
    <div className={`vessel-container ${isSearching ? 'is-searching' : ''}`}>
      <div className="vessel-stage">
        <svg className="vessel-ornament" viewBox="0 0 360 360" aria-hidden="true">
          <circle
            cx="180"
            cy="180"
            r="170"
            fill="none"
            stroke="rgba(27, 36, 50, 0.06)"
            strokeWidth="1"
            strokeDasharray="2 6"
          />
          <circle
            cx="180"
            cy="180"
            r="146"
            fill="none"
            stroke="rgba(27, 36, 50, 0.11)"
            strokeWidth="1"
          />
          <circle
            cx="180"
            cy="180"
            r="72"
            fill="none"
            stroke={totalCount > 0 ? `${accent}33` : 'rgba(27, 36, 50, 0.07)'}
            strokeWidth="1.5"
            className="vessel-janome"
          />
          <circle
            cx="180"
            cy="180"
            r="46"
            fill="none"
            stroke={totalCount > 0 ? `${accent}26` : 'rgba(27, 36, 50, 0.05)'}
            strokeWidth="1"
            className="vessel-janome"
          />
        </svg>

        <div className="vessel-surface">
          <div
            className={`vessel-liquid ${totalCount > 0 ? 'has-drops' : ''}`}
            style={{
              background:
                totalCount > 0
                  ? `radial-gradient(circle at 38% 36%, ${c1}D8 0%, ${c2}88 48%, ${c3}44 76%, transparent 100%)`
                  : 'radial-gradient(circle at 45% 40%, rgba(235, 232, 224, 0.55) 0%, rgba(249, 248, 245, 0.1) 70%)',
            }}
          />

          {ripples.map((r) => (
            <span
              key={r.id}
              className="vessel-ripple"
              style={{ borderColor: r.color }}
            />
          ))}

          {isSearching && <span className="vessel-spinner-ring" />}

          <div className="vessel-center-copy">
            {isSearching ? (
              <p className="vessel-loading-copy">{loadingMessage}</p>
            ) : totalCount === 0 ? (
              <span className="vessel-empty-kanji">雫</span>
            ) : (
              <>
                <span className="vessel-count-label">{totalCount}件 選択中</span>
                <div className="vessel-word-stack">
                  {selectedWords.slice(-3).map((w) => (
                    <span key={w.id} className="vessel-word-line">
                      <span
                        className="vessel-word-dot"
                        style={{ background: w.dropColor }}
                      />
                      {w.label}
                    </span>
                  ))}
                  {hasFreeText && (
                    <span className="vessel-word-line is-free">
                      <span className="vessel-word-dot" style={{ background: '#C48E4D' }} />
                      ひとこと入力済み
                    </span>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
