import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, ExternalLink, Heart, Search, X } from 'lucide-react';
import { FLAVOR_AXES } from '../types';
import type { SakeItem, SearchResponse, SakeImage } from '../types';
import { flavorOrder, normalize } from '../search';
import { FlavorRadar } from './FlavorRadar';

interface Props {
  sakes: SakeItem[];
  favorites: number[];
  favoritesOnly: boolean;
  result: SearchResponse | null;
  selectedSummary: string[];
  onFavorite: (id: number) => void;
}

interface Entry {
  sake: SakeItem;
  image?: SakeImage | null;
  reason?: string;
}

function Bottle({ sake, image }: Entry) {
  const [failed, setFailed] = useState(false);
  const [axis] = flavorOrder(sake);
  return (
    <span className="bottle" style={{ '--accent': axis.color } as CSSProperties} aria-hidden="true">
      {image?.image_url && !failed ? (
        <img src={image.image_url} onError={() => setFailed(true)} alt="" />
      ) : (
        <span className="bottle-art" style={{ backgroundPositionX: (1.6 + FLAVOR_AXES.indexOf(axis) * 19.36) + '%' }}>
          <span style={{ fontSize: Math.min(16, 52 / sake.name.length) }}>{sake.name}</span>
        </span>
      )}
    </span>
  );
}

function ShopLinks({ sake, image }: Entry) {
  const query = encodeURIComponent(`${sake.name} ${sake.brewery} 日本酒`);
  const links = {
    yahoo: `https://shopping.yahoo.co.jp/search?p=${query}`,
    rakuten: `https://search.rakuten.co.jp/search/mall/${query}/`,
  };
  const shop = image?.source === 'yahoo' ? 'yahoo' : 'rakuten';
  return (
    <div className="shops">
      {image ? (
        <>
          <a href={image.item_url || links[shop]} target="_blank" rel="noreferrer">
            {shop === 'yahoo' ? 'Yahoo!ショッピング' : '楽天市場'}で見る
            {typeof image.price === 'number' && `（参考 ¥${image.price.toLocaleString('ja-JP')}）`}
            <ExternalLink />
          </a>
          {shop === 'yahoo'
            ? <a className="credit" href="https://developer.yahoo.co.jp/sitemap/" target="_blank" rel="noreferrer">Web Services by Yahoo! JAPAN</a>
            : <small>Supported by Rakuten Developers</small>}
        </>
      ) : (
        <>
          <a href={links.yahoo} target="_blank" rel="noreferrer">Yahoo!ショッピングで探す<ExternalLink /></a>
          <a href={links.rakuten} target="_blank" rel="noreferrer">楽天市場で探す<ExternalLink /></a>
        </>
      )}
    </div>
  );
}

function Favorite({ sake, saved, toggle }: { sake: SakeItem; saved: boolean; toggle: () => void }) {
  return (
    <button className="heart" onClick={toggle} aria-pressed={saved}
      aria-label={sake.name + (saved ? 'をお気に入りから外す' : 'をお気に入りに追加')}>
      <Heart fill={saved ? 'currentColor' : 'none'} />
    </button>
  );
}

function SakeDetails({ entry, saved, toggle, close }: {
  entry: Entry; saved: boolean; toggle: () => void; close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { sake, reason } = entry;
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby="brand-title" onCancel={close}
      onClick={event => { if (event.target === ref.current) close(); }}>
      <div className="dialog-inner">
        <div className="dialog-bar">
          <span>銘柄詳細</span>
          <Favorite sake={sake} saved={saved} toggle={toggle} />
          <button className="close" onClick={close} aria-label="閉じる" autoFocus><X /></button>
        </div>
        <div className="detail-body">
          <div className="detail-title">
            <Bottle {...entry} />
            <div>
              <p className="origin">{sake.area}　／　{sake.brewery}</p>
              <h2 id="brand-title">{sake.name}</h2>
              <div className="keywords">{sake.mood_keywords.map(word => <span key={word}>{word}</span>)}</div>
            </div>
          </div>
          {reason && <div className="reason"><h3>おすすめの理由</h3><p>{reason}</p></div>}
          <div className="profile">
            <div><h3>味わい</h3><p>{sake.summary}</p></div>
            <FlavorRadar chart={sake.flavor_chart} />
          </div>
          <div className="tags">{sake.tags.slice(0, 8).map(tag => <span key={tag}>#{tag}</span>)}</div>
          <h3>こんなひとときに</h3>
          <ul>{sake.scenes.map(scene => <li key={scene}>{scene}</li>)}</ul>
          <details>
            <summary>香りや質感をたとえると<ChevronDown /></summary>
            <ul>{sake.metaphors.map(line => <li key={line}>{line}</li>)}</ul>
          </details>
          <ShopLinks {...entry} />
        </div>
      </div>
    </dialog>
  );
}

function Comparison({ result }: { result: SearchResponse }) {
  return (
    <section className="compare">
      <h2>味わいを比べる</h2>
      <table>
        <thead><tr><th scope="col">特徴</th>{result.hits.map(({ sake }) =>
          <th scope="col" key={sake.brand_id}>{sake.name}</th>)}</tr></thead>
        <tbody>
          {FLAVOR_AXES.map(axis => (
            <tr key={axis.key}>
              <th scope="row">{axis.label}</th>
              {result.hits.map(({ sake }) => {
                const value = Math.round(sake.flavor_chart[axis.key] * 100);
                return (
                  <td key={sake.brand_id}>
                    <div><span><i style={{ width: value + '%', backgroundColor: axis.color }} /></span>{value}</div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p>さけのわのフレーバー値を100倍して表示しています。数字が大きいほど、その特徴が強い銘柄です。</p>
      <details>
        <summary>検索の裏側<ChevronDown /></summary>
        {result.local ? (
          <p>選んだ条件とひとことを、銘柄ごとの味わい6項目、タグ、紹介文、食事や過ごし方の例と照らし合わせました。</p>
        ) : (
          <>
            <h3>理想の日本酒プロフィール（HyDE）</h3>
            <p>{result.ideal_profile}</p>
            <h3>コサイン類似度</h3>
            {result.hits.map(hit => <p key={hit.sake.brand_id}>{hit.sake.name}　{hit.score.toFixed(4)}</p>)}
          </>
        )}
      </details>
    </section>
  );
}

export function TastingResults({ sakes, result, favoritesOnly, selectedSummary, favorites, onFavorite }: Props) {
  const [active, setActive] = useState<Entry | null>(null);
  const [filter, setFilter] = useState('');
  const [flavor, setFlavor] = useState('');
  const [area, setArea] = useState('');
  const pool = favoritesOnly ? sakes.filter(s => favorites.includes(s.brand_id)) : sakes;
  const terms = normalize(filter).split(/\s+/);
  const entries: Entry[] = result?.hits ?? pool.filter(sake => {
    if (area && sake.area !== area) return false;
    if (flavor && flavorOrder(sake)[0].key !== flavor) return false;
    const text = normalize([sake.name, sake.brewery, sake.area, ...sake.tags, ...sake.mood_keywords].join(' '));
    return terms.every(term => text.includes(term));
  }).map(sake => ({ sake }));
  const title = favoritesOnly ? 'お気に入り' : '銘柄一覧';

  return (
    <div className="wrap library">
      {result ? (
        <>
          <a href="#search" className="quiet"><ArrowLeft />条件を変える</a>
          <h1>今夜のおすすめ {entries.length}本</h1>
          <div className="keywords">{selectedSummary.map((text, i) => <span key={i}>{text}</span>)}</div>
          {result.local && <p className="local-notice">AIを使わず、収録した銘柄データから選びました。</p>}
        </>
      ) : (
        <>
          <h1>{title}<small aria-live="polite">{entries.length}銘柄</small></h1>
          {favoritesOnly && <p>このブラウザでハートを付けた銘柄です。</p>}
          {pool.length > 0 && (
            <div className="filters">
              <label>
                <Search />
                <input type="search" placeholder="銘柄、蔵元、タグで検索" aria-label="銘柄、蔵元、タグで検索"
                  value={filter} onChange={event => setFilter(event.target.value)} />
              </label>
              <select aria-label="産地" value={area} onChange={event => setArea(event.target.value)}>
                <option value="">すべての産地</option>
                {[...new Set(pool.map(s => s.area))].map(a => <option key={a}>{a}</option>)}
              </select>
              <select aria-label="一番強い味わい" value={flavor} onChange={event => setFlavor(event.target.value)}>
                <option value="">すべての味わい</option>
                {FLAVOR_AXES.map(axis => <option key={axis.key} value={axis.key}>{axis.label}</option>)}
              </select>
            </div>
          )}
        </>
      )}
      <div className={result ? 'cards results' : 'cards'}>
        {entries.map((entry, i) => {
          const { sake, reason } = entry;
          return (
            <article key={sake.brand_id} className="sake-card">
              <button className="open-sake" onClick={() => setActive(entry)}
                aria-label={sake.name + 'の詳細を見る'} aria-haspopup="dialog">
                <Bottle {...entry} />
                <span className="card-body">
                  <span className="origin">{result && <b>0{i + 1}</b>}{sake.area}</span>
                  <span className="sake-name">{sake.name}</span>
                  <span className="origin">{sake.brewery}</span>
                  <span className="flavors">{flavorOrder(sake).slice(0, 2).map(axis =>
                    <span key={axis.key}><i style={{ background: axis.color }} />{axis.label}</span>)}</span>
                </span>
                {result && <span className="card-note">{reason}<span>詳しく見る<ArrowRight /></span></span>}
              </button>
              <Favorite sake={sake} saved={favorites.includes(sake.brand_id)} toggle={() => onFavorite(sake.brand_id)} />
            </article>
          );
        })}
      </div>
      {!pool.length ? (
        <div className="empty"><Heart /><p>気になる銘柄のハートを押して、ここに残せます。</p>
          <a className="primary" href="#catalog">銘柄一覧を見る<ArrowRight /></a>
        </div>
      ) : !entries.length && (
        <div className="empty">
          <p>一致する銘柄がありません。</p>
          <button className="quiet" onClick={() => { setFilter(''); setArea(''); setFlavor(''); }}>絞り込みを解除</button>
        </div>
      )}
      {result && <Comparison result={result} />}
      {active && <SakeDetails entry={active} saved={favorites.includes(active.sake.brand_id)}
        toggle={() => onFavorite(active.sake.brand_id)} close={() => setActive(null)} />}
    </div>
  );
}
