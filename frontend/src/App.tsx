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
  '選んだ感覚を、理想の一杯へ言葉にしています',
  '香りや余韻の輪郭を、静かに重ねています',
  '72の蔵元から、響き合う三本を探しています',
];

const FREE_TEXT_HINTS = [
  '雨の夜にちびちび飲みたい',
  '焼き鳥の塩に合うすっきりした一杯',
  '白ワインみたいに軽やかで華やか',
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
  const hasAnyInput = selectedWords.length > 0 || hasFreeText;

  useEffect(() => {
    if (!isSearching) {
      setLoadingStep(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2500);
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
          : '通信エラーが発生しました。バックエンドの起動を確認してください。',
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
    <div className="page-shell">
      {/* ヘッダー */}
      <header className="site-header">
        <div className="brand-lockup">
          <span className="brand-mark">SHIZUKU</span>
          <span className="brand-sub">感覚からひらく日本酒</span>
        </div>

        <div className="header-right">
          <span className="archive-count">収録 72 銘柄</span>
          {hasAnyInput && !isSearching && (
            <button type="button" className="text-btn" onClick={handleReset}>
              <RotateCcw size={13} strokeWidth={1.6} />
              <span>選びなおす</span>
            </button>
          )}
        </div>
      </header>

      {/* メイン2ペイン：左＝蛇の目水盤 / 右＝感覚の詞 */}
      <main className="compose-grid">
        <section className="vessel-column" aria-label="感覚の調合水盤">
          <SakeVessel
            selectedWords={selectedWords}
            hasFreeText={hasFreeText}
            ripples={ripples}
            isSearching={isSearching}
            loadingMessage={LOADING_MESSAGES[loadingStep]}
          />

          <div className="vessel-action-wrap">
            <button
              type="button"
              className="brew-button"
              onClick={handleSearch}
              disabled={!hasAnyInput || isSearching}
            >
              <span>
                {isSearching
                  ? '三銘柄を選んでいます…'
                  : hasAnyInput
                    ? 'この感覚に合う三銘柄をひらく'
                    : '言葉を選ぶか、気分を書いてください'}
              </span>
              {!isSearching && hasAnyInput && <ArrowRight size={15} strokeWidth={1.8} />}
            </button>

            {errorMsg && <p className="inline-error">{errorMsg}</p>}
          </div>
        </section>

        <section className="words-column" aria-label="感覚の言葉を選ぶ">
          <div className="compose-intro">
            <h1 className="compose-heading">今の気分を、ひとしずくずつ。</h1>
            <p className="compose-lead">
              銘柄名や専門用語は不要です。しっくりくる言葉をいくつか選ぶだけで、
              水盤に感覚が重なり、いまのあなたに寄り添う三本をご案内します。
            </p>
          </div>

          {CATEGORY_SECTIONS.map((section) => {
            const options = WORD_OPTIONS.filter((w) => w.category === section.key);
            return (
              <div key={section.key} className="word-section">
                <div className="word-section-head">
                  <span className="section-num">{section.num}</span>
                  <h2 className="section-title">{section.title}</h2>
                  <span className="section-caption">{section.caption}</span>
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

          {/* 04 自由記述 */}
          <div className="word-section is-last">
            <div className="word-section-head">
              <span className="section-num">04</span>
              <h2 className="section-title">自由記述で添える</h2>
              <span className="section-caption">ボタン未選択のままでも検索できます</span>
            </div>

            <textarea
              className="note-textarea"
              value={freeText}
              onChange={(e) => {
                setErrorMsg(null);
                setFreeText(e.target.value);
              }}
              disabled={isSearching}
              placeholder="例：雨の夜にちびちび飲みたい／焼き鳥の塩に合うやつ／白ワインのように軽やかで爽やかに"
              rows={3}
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
        </section>
      </main>
    </div>
  );
};
