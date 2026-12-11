import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import {
  CATEGORY_SECTIONS,
  SearchResponse,
  WORD_OPTIONS,
  WordOption,
} from './types';
import { RippleEvent, SakeVessel } from './components/SakeVessel';
import { TastingResults } from './components/TastingResults';

const LOADING_MESSAGES = [
  '好みを整理しています…',
  '72銘柄から探しています…',
  'おすすめ理由をまとめています…',
];

const FREE_TEXT_HINTS = [
  '雨の夜にちびちび飲みたい',
  '焼き鳥の塩に合うやつ',
  '白ワインみたいに軽やか',
];

export const App: React.FC = () => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [freeText, setFreeText] = useState('');
  const [ripples, setRipples] = useState<RippleEvent[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<SearchResponse | null>(null);

  const rippleSeqRef = useRef(0);

  const selectedWords = useMemo(
    () =>
      selectedIds
        .map((id) => WORD_OPTIONS.find((w) => w.id === id))
        .filter((w): w is WordOption => Boolean(w)),
    [selectedIds],
  );

  const hasFreeText = freeText.trim().length > 0;
  const totalSelected = selectedWords.length + (hasFreeText ? 1 : 0);
  const hasAnyInput = totalSelected > 0;

  useEffect(() => {
    if (!isSearching) {
      setLoadingStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [isSearching]);

  const spawnRipple = (color: string) => {
    const id = ++rippleSeqRef.current;
    setRipples((prev) => [...prev.slice(-4), { id, color }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 1500);
  };

  const toggleWord = (option: WordOption) => {
    if (isSearching) return;
    setErrorMsg(null);
    setSelectedIds((prev) => {
      const exists = prev.includes(option.id);
      if (!exists) {
        spawnRipple(option.dropColor);
        return [...prev, option.id];
      }
      return prev.filter((item) => item !== option.id);
    });
  };

  const handleReset = () => {
    if (isSearching) return;
    setSelectedIds([]);
    setFreeText('');
    setErrorMsg(null);
  };

  const handleSearch = async () => {
    if (!hasAnyInput || isSearching) return;
    setErrorMsg(null);
    setIsSearching(true);

    const scenes = selectedWords.filter((w) => w.category === 'scene').map((w) => w.value);
    const tasteDirections = selectedWords
      .filter((w) => w.category === 'taste')
      .map((w) => w.value);
    const textures = selectedWords.filter((w) => w.category === 'texture').map((w) => w.value);

    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenes,
          taste_directions: tasteDirections,
          textures,
          free_text: freeText.trim(),
          top_k: 3,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || '検索に失敗しました。もう一度お試しください。');
      }
      setResult(data as SearchResponse);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : '通信エラーが発生しました。少し待ってから再度お試しください。',
      );
    } finally {
      setIsSearching(false);
    }
  };

  if (result) {
    const summary = [
      ...selectedWords.map((w) => w.label),
      ...(hasFreeText ? [`「${freeText.trim()}」`] : []),
    ];
    return (
      <TastingResults
        result={result}
        selectedSummary={summary}
        onBackToCompose={() => setResult(null)}
      />
    );
  }

  return (
    <div className="page-shell has-mobile-bar">
      <header className="site-header">
        <div className="brand-lockup">
          <span className="brand-mark">SHIZUKU</span>
          <span className="brand-sub">日本酒を、気分で探す</span>
        </div>

        <div className="header-right">
          <span className="archive-count">72銘柄</span>
          {hasAnyInput && !isSearching && (
            <button type="button" className="text-btn" onClick={handleReset}>
              <RotateCcw size={13} strokeWidth={1.6} />
              <span>リセット</span>
            </button>
          )}
        </div>
      </header>

      <main className="compose-grid">
        {/* デスクトップでは左カラム、スマホでは最上部にコンパクト表示 */}
        <section
          className={`vessel-column ${isSearching ? 'is-mobile-active' : ''}`}
          aria-label="選択状況"
        >
          <SakeVessel
            selectedWords={selectedWords}
            hasFreeText={hasFreeText}
            ripples={ripples}
            isSearching={isSearching}
            loadingMessage={LOADING_MESSAGES[loadingStep]}
          />

          <div className="mobile-hero-copy">
            <h1 className="compose-heading">今日、どんな一杯にする？</h1>
            <p className="compose-lead">
              当てはまるものを選ぶと、合いそうな日本酒を3本提案します。
            </p>
          </div>

          <div className="vessel-action-wrap desktop-only-action">
            <button
              type="button"
              className="brew-button"
              onClick={handleSearch}
              disabled={!hasAnyInput || isSearching}
            >
              <span>{isSearching ? '探しています…' : '3銘柄を探す'}</span>
              {!isSearching && hasAnyInput && <ArrowRight size={15} strokeWidth={1.8} />}
            </button>

            {errorMsg && <p className="inline-error">{errorMsg}</p>}
          </div>
        </section>

        {/* 選択パネル */}
        <section className="words-column" aria-label="条件を選ぶ">
          <div className="compose-intro desktop-only-intro">
            <h1 className="compose-heading">今日、どんな一杯にする？</h1>
            <p className="compose-lead">
              当てはまるものをいくつか選ぶと、合いそうな日本酒を3本提案します。
            </p>
          </div>

          {CATEGORY_SECTIONS.map((section) => {
            const options = WORD_OPTIONS.filter((w) => w.category === section.key);
            return (
              <div key={section.key} className="word-section">
                <div className="word-section-head">
                  <span className="section-num">{section.num}</span>
                  <h2 className="section-title">{section.title}</h2>
                </div>

                <div className="word-ledger">
                  {options.map((option) => {
                    const isSelected = selectedIds.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`tanzaku-btn ${isSelected ? 'is-selected' : ''}`}
                        onClick={() => toggleWord(option)}
                        disabled={isSearching}
                        aria-pressed={isSelected}
                      >
                        <span
                          className="tanzaku-drop"
                          style={{ background: option.dropColor }}
                        />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="word-section is-last">
            <div className="word-section-head">
              <span className="section-num">04</span>
              <h2 className="section-title">ひとこと（任意）</h2>
            </div>

            <textarea
              className="note-textarea"
              value={freeText}
              onChange={(e) => {
                setErrorMsg(null);
                setFreeText(e.target.value);
              }}
              disabled={isSearching}
              placeholder="例：雨の夜にちびちび飲みたい、焼き鳥の塩に合うやつ"
              rows={2}
            />

            <div className="hint-row">
              {FREE_TEXT_HINTS.map((hint) => (
                <button
                  key={hint}
                  type="button"
                  className="hint-chip"
                  disabled={isSearching}
                  onClick={() => {
                    setFreeText(hint);
                    spawnRipple('#C48E4D');
                  }}
                >
                  ＋ {hint}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && <p className="inline-error mobile-only-error">{errorMsg}</p>}
        </section>
      </main>

      {/* スマホ用ボトム固定検索バー */}
      <div className="mobile-action-bar">
        <div className="mobile-bar-status">
          {isSearching ? (
            <span>{LOADING_MESSAGES[loadingStep]}</span>
          ) : totalSelected > 0 ? (
            <span>{totalSelected}件 選択中</span>
          ) : (
            <span>1つ以上選択</span>
          )}
        </div>
        <button
          type="button"
          className="brew-button mobile-brew-btn"
          onClick={handleSearch}
          disabled={!hasAnyInput || isSearching}
        >
          <span>{isSearching ? '検索中…' : '3銘柄を探す'}</span>
          {!isSearching && hasAnyInput && <ArrowRight size={15} strokeWidth={1.8} />}
        </button>
      </div>
    </div>
  );
};
