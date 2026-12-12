import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, BookOpen, Check, Heart, Search } from 'lucide-react';
import { CATEGORY_SECTIONS, WORD_OPTIONS } from './types';
import type { SakeItem, SearchResponse, WordOption } from './types';
import { matchProfiles, searchApi } from './search';
import { SakeVessel } from './components/SakeVessel';
import { TastingResults } from './components/TastingResults';

declare const __SAKES__: SakeItem[];
const sakes = __SAKES__;
const FAVORITES = 'shizuku:favorites:v1';
const examples = ['白身魚の刺身に合う', '雨の夜にゆっくり', '白ワインのような酸味'];
const pages = [
  { key: 'search', icon: Search, label: '感覚で探す' },
  { key: 'catalog', icon: BookOpen, label: '銘柄一覧' },
  { key: 'favorites', icon: Heart, label: 'お気に入り' },
];

function readFavorites(): number[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(FAVORITES) || '[]');
    if (Array.isArray(ids)) return sakes.map(s => s.brand_id).filter(id => ids.includes(id));
  } catch { /* Private browsing can disable localStorage. */ }
  return [];
}

function pageFromHash() {
  const hash = location.hash.slice(1);
  return pages.some(page => page.key === hash) || hash === 'results' ? hash : 'search';
}

export function App() {
  const [page, setPage] = useState(pageFromHash);
  const [words, setWords] = useState<WordOption[]>([]);
  const [freeText, setFreeText] = useState('');
  const [favorites, setFavorites] = useState(readFavorites);
  const [storageError, setStorageError] = useState(false);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const request = useRef<AbortController | null>(null);
  const note = freeText.trim();
  const view = page === 'results' && !result ? 'search' : page;
  const activeTab = view === 'results' ? 'search' : view;

  useEffect(() => {
    const navigate = () => {
      request.current?.abort();
      setSearching(false);
      setPage(pageFromHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', navigate);
    return () => {
      request.current?.abort();
      window.removeEventListener('hashchange', navigate);
    };
  }, []);

  function toggleFavorite(id: number) {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function edit(nextWords: WordOption[], text: string) {
    setError('');
    setResult(null);
    setWords(nextWords);
    setFreeText(text);
  }

  function toggleWord(word: WordOption) {
    edit(words.includes(word) ? words.filter(item => item !== word) : [...words, word], freeText);
  }

  function shuffle() {
    edit(CATEGORY_SECTIONS.map(section => {
      const choices = WORD_OPTIONS.filter(word => word.category === section.key && !words.includes(word));
      const options = choices.length ? choices : WORD_OPTIONS.filter(word => word.category === section.key);
      return options[Math.floor(Math.random() * options.length)];
    }), freeText);
  }

  function showResults(data: SearchResponse) {
    setSearching(false);
    if (!data.hits.length) {
      setError('一致する銘柄がありません。味わいや料理の名前を変えてお試しください。');
      return;
    }
    setResult(data);
    location.hash = 'results';
  }

  function useProfiles() {
    request.current?.abort();
    showResults(matchProfiles(sakes, words, note));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (searching) return;
    if (!words.length && !note) {
      setError('条件を1つ選ぶか、ひとことを入力してください。');
      return;
    }
    setError('');
    setSearching(true);
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => {
      if (!controller.signal.aborted && request.current === controller) useProfiles();
    }, 25000);
    try {
      const data = await searchApi(words, note, controller.signal);
      if (!controller.signal.aborted) showResults(data);
    } catch {
      if (!controller.signal.aborted) useProfiles();
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  }

  return (
    <>
      <header className="masthead">
        <div className="wrap header-row">
          <a href="#search" className="brand" aria-label="SHIZUKU ホーム">
            <img src="/shizuku.svg" width="35" height="39" alt="" />SHIZUKU
          </a>
          <nav aria-label="メインメニュー">
            {pages.map(({ key, icon: Icon, label }) => (
              <a key={key} href={'#' + key} aria-current={activeTab === key ? 'page' : undefined}>
                <Icon />{label}
                {key === 'favorites' && favorites.length > 0 && <span>{favorites.length}</span>}
              </a>
            ))}
          </nav>
        </div>
      </header>
      {storageError && <p className="error" role="alert">お気に入りは、この画面を開いている間だけ有効です。</p>}
      <main>
        {view === 'search' ? (
          <>
            <div className="hero">
              <div className="wrap">
                <div className="eyebrow">日本酒の感覚検索</div>
                <h1>今夜、どんな一杯にする？</h1>
                <p>気分や味わいを選ぶと、<wbr />{sakes.length}銘柄からおすすめの<wbr />3本を提案します。</p>
              </div>
            </div>
            <form className="wrap compose" onSubmit={submit}>
              <div className="conditions">
                {CATEGORY_SECTIONS.map((section, index) => (
                  <section key={section.key} aria-labelledby={section.key}>
                    <h2 id={section.key}>
                      <span className="number">0{index + 1}</span>{section.title}
                      <small>複数選択可</small>
                    </h2>
                    <div className="choices">
                      {WORD_OPTIONS.filter(w => w.category === section.key).map((word, col) => {
                        const selected = words.includes(word);
                        return (
                          <button key={word.id} type="button" aria-label={word.label} aria-pressed={selected}
                            onClick={() => toggleWord(word)} disabled={searching}>
                            <span className="art" aria-hidden="true"
                              style={{ backgroundPosition: `${col * 25}% ${index * 50}%` }} />
                            <span className="word-label">
                              {word.label.slice(0, word.breakAt)}
                              {word.breakAt && <span>{word.label.slice(word.breakAt)}</span>}
                            </span>
                            {selected && <Check className="tick" strokeWidth={3} />}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
                <section>
                  <h2>
                    <span className="number">04</span><label htmlFor="note">ひとこと</label><small>任意</small>
                  </h2>
                  <textarea id="note" value={freeText} disabled={searching} rows={2} maxLength={300}
                    onChange={event => edit(words, event.target.value)}
                    placeholder="例：焼き魚に合う、すっきりしたお酒が飲みたい" />
                  <div className="examples">
                    {examples.map(example => (
                      <button type="button" key={example}
                        disabled={searching || note.includes(example) || note.length + example.length + 1 > 300}
                        onClick={() => edit(words, [note, example].filter(Boolean).join('、'))}>
                        ＋ {example}
                      </button>
                    ))}
                  </div>
                </section>
                {result && <a className="previous" href="#results">前の検索結果を見る<ArrowRight /></a>}
              </div>
              <SakeVessel words={words} note={note} searching={searching} error={error}
                onRemove={word => word ? toggleWord(word) : edit(words, '')}
                onReset={() => edit([], '')} onShuffle={shuffle} onLocal={useProfiles} />
            </form>
          </>
        ) : (
          <TastingResults key={view} result={view === 'results' ? result : null}
            favoritesOnly={view === 'favorites'} sakes={sakes}
            selectedSummary={[...words.map(w => w.label), note].filter(Boolean)}
            favorites={favorites} onFavorite={toggleFavorite} />
        )}
      </main>
      <footer className="wrap">
        <span>日本酒データ提供　<a href="https://sakenowa.com/" target="_blank" rel="noreferrer">さけのわ</a></span>
        <span>お酒は20歳になってから。</span>
      </footer>
    </>
  );
}
