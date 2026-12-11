import React, { useMemo, useState } from 'react';
import { ArrowLeft, ExternalLink, Sparkles, X } from 'lucide-react';
import { FLAVOR_AXES, FlavorChart, SearchResponse } from '../types';
import { FlavorRadar } from './FlavorRadar';

interface TastingResultsProps {
  result: SearchResponse;
  selectedSummary: string[];
  onBackToCompose: () => void;
}

const RANK_KANJI = ['壱', '弐', '参'];

function dominantColor(chart: FlavorChart): string {
  const sorted = [...FLAVOR_AXES].sort((a, b) => (chart[b.key] ?? 0) - (chart[a.key] ?? 0));
  return sorted[0]?.color ?? '#4E6385';
}

export const TastingResults: React.FC<TastingResultsProps> = ({
  result,
  selectedSummary,
  onBackToCompose,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [showBehind, setShowBehind] = useState(false);

  const hits = result.hits;
  const activeHit = hits[activeIndex] ?? hits[0];

  const accent = useMemo(
    () => (activeHit ? dominantColor(activeHit.sake.flavor_chart) : '#4E6385'),
    [activeHit],
  );

  if (!activeHit) return null;
  const { sake, reason, image } = activeHit;
  const queryText = encodeURIComponent(`${sake.name} ${sake.brewery} 日本酒`);
  const yahooFallbackUrl = `https://shopping.yahoo.co.jp/search?p=${queryText}`;
  const rakutenFallbackUrl = `https://search.rakuten.co.jp/search/mall/${queryText}/`;

  return (
    <div className="page-shell">
      <header className="site-header">
        <button type="button" className="text-btn" onClick={onBackToCompose}>
          <ArrowLeft size={14} strokeWidth={1.6} />
          <span>水盤にもどる</span>
        </button>

        <span className="brand-mark">SHIZUKU</span>

        <button
          type="button"
          className="text-btn"
          onClick={() => setShowBehind(true)}
        >
          <Sparkles size={14} strokeWidth={1.6} />
          <span>検索の裏側</span>
        </button>
      </header>

      {/* 選んだ感覚の静かな記録 */}
      {selectedSummary.length > 0 && (
        <div className="recipe-bar">
          <span className="recipe-label">調合した感覚</span>
          <div className="recipe-tokens">
            {selectedSummary.map((text) => (
              <span key={text} className="recipe-token">
                {text}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 3銘柄セレクター（上部の静かなインデックス） */}
      <nav className="tasting-index" aria-label="提案された三銘柄">
        {hits.map((hit, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={hit.sake.brand_id}
              type="button"
              className={`index-item ${isActive ? 'is-active' : ''}`}
              onClick={() => setActiveIndex(idx)}
            >
              <span className="index-kanji">{RANK_KANJI[idx] ?? idx + 1}</span>
              <span className="index-text">
                <span className="index-name">{hit.sake.name}</span>
                <span className="index-area">
                  {hit.sake.brewery} · {hit.sake.area}
                </span>
              </span>
              <span
                className="index-bar"
                style={{ background: isActive ? accent : 'transparent' }}
              />
            </button>
          );
        })}
      </nav>

      {/* 選択中1銘柄のテイスティング・ノート */}
      <main className="tasting-grid" key={sake.brand_id}>
        {/* 左：本物の日本酒ボトル写真 ＋ 白磁盃のフレーバー6軸 */}
        <aside className="tasting-vessel-col">
          <div className="bottle-showcase">
            {image?.image_url ? (
              <>
                <div className="bottle-photo-frame">
                  <img
                    src={image.image_url}
                    alt={`${sake.name}（${sake.brewery}）`}
                    className="bottle-photo"
                    loading="lazy"
                  />
                </div>
                <div className="bottle-caption-row">
                  <a
                    href={image.item_url || rakutenFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bottle-shop-link"
                  >
                    <span>
                      {image.source === 'yahoo' ? 'Yahoo!ショッピングで見る' : '楽天市場で見る'}
                      {typeof image.price === 'number'
                        ? `（¥${image.price.toLocaleString()}〜）`
                        : ''}
                    </span>
                    <ExternalLink size={13} strokeWidth={1.6} />
                  </a>
                  {image.source === 'yahoo' ? (
                    <a
                      href="https://developer.yahoo.co.jp/sitemap/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rakuten-credit"
                    >
                      Web Services by Yahoo! JAPAN
                    </a>
                  ) : (
                    <span className="rakuten-credit">Supported by Rakuten Developers</span>
                  )}
                </div>
              </>
            ) : (
              <div className="bottle-placeholder">
                <div
                  className="bottle-placeholder-tint"
                  style={{
                    background: `radial-gradient(circle at 50% 45%, ${accent}24 0%, transparent 72%)`,
                  }}
                />
                <span className="bottle-vertical-name">{sake.name}</span>
                <div className="bottle-fallback-links">
                  <a
                    href={yahooFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bottle-shop-link is-subtle"
                  >
                    <span>Yahoo!ショッピングで見る</span>
                    <ExternalLink size={12} strokeWidth={1.6} />
                  </a>
                  <a
                    href={rakutenFallbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bottle-shop-link is-subtle"
                  >
                    <span>楽天市場で見る</span>
                    <ExternalLink size={12} strokeWidth={1.6} />
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="result-vessel-frame is-compact">
            <div
              className="result-vessel-glow"
              style={{
                background: `radial-gradient(circle at 50% 48%, ${accent}2E 0%, transparent 72%)`,
              }}
            />
            <FlavorRadar chart={sake.flavor_chart} accentColor={accent} />
          </div>

          <div className="result-mood-section">
            <div className="note-label">印象・気分</div>
            <div className="result-mood-list">
              {sake.mood_keywords.map((kw) => (
                <span key={kw} className="result-mood-chip">
                  {kw}
                </span>
              ))}
            </div>
          </div>

          {sake.tags.length > 0 && (
            <div className="result-tags-row">
              {sake.tags.slice(0, 8).map((tag) => (
                <span key={tag} className="result-tag">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </aside>

        {/* 右：エディトリアル・テイスティングノート */}
        <article className="tasting-note-col">
          <div className="note-kicker">
            <span className="note-rank-seal" style={{ borderColor: accent, color: accent }}>
              {RANK_KANJI[activeIndex] ?? activeIndex + 1}
            </span>
            <span className="note-origin">
              {sake.brewery}
              {sake.area ? `　／　${sake.area}` : ''}
            </span>
          </div>

          <h1 className="note-sake-name">{sake.name}</h1>

          <div className="note-reason-block" style={{ borderLeftColor: accent }}>
            <div className="note-label">いまの気分に寄り添う理由</div>
            <p className="note-reason-text">{reason}</p>
          </div>

          <p className="note-summary-text">{sake.summary}</p>

          <div className="note-two-col">
            <div>
              <div className="note-label">似合うひととき</div>
              <ul className="note-list">
                {sake.scenes.map((scene) => (
                  <li key={scene}>{scene}</li>
                ))}
              </ul>
            </div>

            <div>
              <div className="note-label">たとえるなら</div>
              <ul className="note-list is-serif">
                {sake.metaphors.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      </main>

      {/* 検索の裏側（HyDE・類似度）ドロワー */}
      {showBehind && (
        <div className="drawer-backdrop" onClick={() => setShowBehind(false)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <span>検索の裏側 — HyDE &amp; コサイン類似度</span>
              <button
                type="button"
                className="drawer-close"
                onClick={() => setShowBehind(false)}
                aria-label="閉じる"
              >
                <X size={18} strokeWidth={1.6} />
              </button>
            </div>

            <div className="drawer-block">
              <div className="note-label">HyDE で生成した理想の日本酒プロフィール</div>
              <p className="drawer-hyde">{result.ideal_profile}</p>
            </div>

            <div className="drawer-block">
              <div className="note-label">上位3銘柄の類似度スコア</div>
              <div className="drawer-score-list">
                {hits.map((hit, idx) => (
                  <div key={hit.sake.brand_id} className="drawer-score-row">
                    <span className="drawer-rank">{RANK_KANJI[idx] ?? idx + 1}</span>
                    <span className="drawer-sake">
                      {hit.sake.name}
                      <small>（{hit.sake.area}）</small>
                    </span>
                    <span className="drawer-num">{hit.score.toFixed(4)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
