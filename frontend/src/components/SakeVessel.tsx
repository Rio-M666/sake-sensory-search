import { useId, useState } from 'react';
import type { CSSProperties } from 'react';
import { ChevronUp, Dices, LoaderCircle, RotateCcw, Search, X } from 'lucide-react';
import { FLAVOR_AXES } from '../types';
import type { WordOption } from '../types';

interface Props {
  words: WordOption[];
  note: string;
  searching: boolean;
  error: string;
  onRemove: (word?: WordOption) => void;
  onReset: () => void;
  onShuffle: () => void;
  onLocal: () => void;
}

// Coordinates are relative to the point where the drop hits the water.
const spray = [
  [-77, -30, 3], [-54, -52, 4], [-30, -34, 2.5], [-17, -65, 2],
  [20, -44, 3.5], [42, -59, 2.5], [61, -39, 4], [80, -20, 2],
];

function WaterDrop({ color, compact = false }: { color?: string; compact?: boolean }) {
  const id = useId();
  return (
    <svg className="water-drop" viewBox={compact ? '-75 -72 150 100' : '-160 -50 320 180'}
      style={{ color: color ?? '#3278b2' }} aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="62%" cy="68%" r="65%">
          <stop stopColor="white" />
          <stop offset=".45" stopColor="currentColor" stopOpacity=".66" />
          <stop offset="1" stopColor="#164877" />
        </radialGradient>
      </defs>
      <g className="waves" fill="none">
        {[0, 1, 2].map(index => (
          <g className="wave" key={index} style={{ animationDelay: 300 + index * 125 + 'ms' }}>
            <ellipse rx="79" ry="19" stroke="currentColor" strokeWidth="4" />
            <ellipse rx="76" ry="17" stroke="white" strokeWidth="2" />
          </g>
        ))}
      </g>
      <g className="splash-jet" stroke="white" strokeWidth="1.2" fill={`url(#${id})`}>
        <path d="M-30 1Q-21-1-25-17Q-9 1-5-14Q0-40 6-14Q10-1 26-19Q20-3 31 1Q0 10-30 1Z" />
        <ellipse cy="-31" rx="4" ry="6" />
      </g>
      {spray.map(([x, y, r]) => (
        <circle key={x} className="spray" r={r} fill={`url(#${id})`} stroke="currentColor"
          style={{ '--x': x + 'px', '--y': y + 'px', animationDuration: 390 - y * 4 + 'ms' } as CSSProperties} />
      ))}
      <g className="falling-drop">
        <path d="M0-21C-2-13-12-5-12 3a12 12 0 1 0 24 0C12-5 2-13 0-21Z"
          fill={`url(#${id})`} stroke="#29547b" strokeWidth="1.2" />
        <path d="M-3-8Q-9 0-8 4" stroke="white" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function SakeVessel({ words, note, searching, error, onRemove, onReset, onShuffle, onLocal }: Props) {
  const [expanded, setExpanded] = useState(false);
  const count = words.length + Number(!!note);
  const latest = words.at(-1);
  const accent = FLAVOR_AXES.find(axis => axis.key === latest?.axis)?.color;
  const dropKey = latest?.id ?? (note ? 'note' : 'initial');

  return (
    <aside className={`selection${expanded ? ' expanded' : ''}`} aria-label="選んだ条件">
      <div className="selection-heading">
        <h2>選んだ条件<span>{count}</span></h2>
        <button type="button" className="quiet" onClick={onReset} disabled={searching || !count}>
          <RotateCcw />リセット
        </button>
      </div>
      <div className="vessel" aria-hidden="true">
        <img src="/janome.webp" alt="" width="620" height="349" />
        <WaterDrop key={dropKey} color={accent} />
      </div>
      <div className="chosen" id="chosen" aria-live="polite">
        {count === 0 && <p>気になる項目を選ぶと、<br />ここに条件が表示されます。</p>}
        {words.map(word => (
          <button type="button" key={word.id} disabled={searching} onClick={() => onRemove(word)}
            aria-label={word.label + 'を外す'}>{word.label}<X /></button>
        ))}
        {note && (
          <button type="button" disabled={searching} onClick={() => onRemove()} aria-label="ひとことを消す">
            <span>{note}</span><X />
          </button>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="selection-actions">
        <button type="button" className="summary-toggle" aria-expanded={expanded}
          aria-controls="chosen" onClick={() => setExpanded(!expanded)}>
          <WaterDrop key={dropKey} color={accent} compact />
          条件 {count}件<ChevronUp />
        </button>
        <button type="submit" className="primary" disabled={searching} aria-live="polite">
          {searching ? <><LoaderCircle className="spinner" />検索中…</> : <><Search />日本酒を探す</>}
        </button>
      </div>
      {searching ? (
        <button type="button" className="quiet shuffle" onClick={onLocal}>待たずに銘柄データで探す</button>
      ) : (
        <button type="button" className="quiet shuffle" onClick={onShuffle}><Dices />おまかせで選ぶ</button>
      )}
    </aside>
  );
}
