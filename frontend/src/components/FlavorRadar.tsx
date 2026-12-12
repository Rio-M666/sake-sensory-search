import React from 'react';
import { FLAVOR_AXES, FlavorChart } from '../types';

interface FlavorRadarProps {
  chart: FlavorChart;
  accentColor?: string;
}

export const FlavorRadar: React.FC<FlavorRadarProps> = ({
  chart,
  accentColor = '#245683',
}) => {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 76;
  const levels = [0.33, 0.66, 1.0];

  const getPoint = (index: number, ratio: number) => {
    const angle = (Math.PI * 2 * index) / 6 - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const dataPoints = FLAVOR_AXES.map((axis, idx) => {
    const raw = Number(chart[axis.key] ?? 0);
    const clamped = Math.max(0, Math.min(1, raw));
    return getPoint(idx, clamped);
  });

  const polygonPath = dataPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  // 上位2軸を強調
  const topKeys = new Set(
    [...FLAVOR_AXES]
      .sort((a, b) => (chart[b.key] ?? 0) - (chart[a.key] ?? 0))
      .slice(0, 2)
      .map((a) => a.key),
  );

  return (
    <div className="radar-wrap">
      <svg viewBox={`0 0 ${size} ${size}`} className="radar-svg" role="img"
        aria-label={FLAVOR_AXES.map(axis => axis.label + Math.round(chart[axis.key] * 100)).join('、')}>
        <defs>
          <radialGradient id="radarFillGrad" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.34" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.09" />
          </radialGradient>
        </defs>

        {/* 同心六角ガイド */}
        {levels.map((lv) => {
          const pts = FLAVOR_AXES.map((_, i) => getPoint(i, lv))
            .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
            .join(' ');
          return (
            <polygon
              key={lv}
              points={pts}
              fill="none"
              stroke="rgba(34, 37, 42, 0.08)"
              strokeWidth="1"
            />
          );
        })}

        {/* 放射線 */}
        {FLAVOR_AXES.map((axis, i) => {
          const end = getPoint(i, 1);
          return (
            <line
              key={axis.key}
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke="rgba(34, 37, 42, 0.07)"
              strokeWidth="1"
            />
          );
        })}

        {/* データポリゴン */}
        <polygon
          points={polygonPath}
          fill="url(#radarFillGrad)"
          stroke={accentColor}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* 頂点ドット */}
        {dataPoints.map((pt, i) => (
          <circle
            key={FLAVOR_AXES[i].key}
            cx={pt.x}
            cy={pt.y}
            r={topKeys.has(FLAVOR_AXES[i].key) ? 3.2 : 2.1}
            fill={topKeys.has(FLAVOR_AXES[i].key) ? accentColor : '#5A5E66'}
          />
        ))}

        {/* 軸ラベル */}
        {FLAVOR_AXES.map((axis, i) => {
          const pos = getPoint(i, 1.24);
          const isTop = topKeys.has(axis.key);
          return (
            <text
              key={axis.key}
              x={pos.x}
              y={pos.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className={`radar-label ${isTop ? 'is-top' : ''}`}
            >
              {axis.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
};
