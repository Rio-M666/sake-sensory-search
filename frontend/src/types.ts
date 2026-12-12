export type CategoryKey = 'scene' | 'taste' | 'texture';

export interface WordOption {
  id: string;
  label: string;
  breakAt?: number;
  value: string;
  category: CategoryKey;
  axis: keyof FlavorChart;
  keywords: string[];
}

export interface FlavorChart {
  f1: number;
  f2: number;
  f3: number;
  f4: number;
  f5: number;
  f6: number;
}

export interface SakeItem {
  brand_id: number;
  name: string;
  brewery: string;
  area: string;
  flavor_chart: FlavorChart;
  tags: string[];
  summary: string;
  scenes: string[];
  metaphors: string[];
  mood_keywords: string[];
}

export interface SakeImage {
  image_url: string;
  item_url: string;
  item_name: string;
  price?: number | null;
  shop_name: string;
  source: string;
}

export interface SearchHit {
  sake: SakeItem;
  score: number;
  reason: string;
  image?: SakeImage | null;
}

export interface SearchResponse {
  ideal_profile: string;
  hits: SearchHit[];
  local?: boolean;
}

export const FLAVOR_AXES: Array<{ key: keyof FlavorChart; label: string; color: string }> = [
  { key: 'f1', label: '華やか', color: '#D48C9C' }, // 灰桜
  { key: 'f2', label: '芳醇', color: '#CFA063' },   // 琥珀
  { key: 'f3', label: '重厚', color: '#6E6B99' },   // 鳩羽紫
  { key: 'f4', label: '穏やか', color: '#83A68A' }, // 白緑
  { key: 'f5', label: 'ドライ', color: '#5D8AA8' }, // 納戸浅葱
  { key: 'f6', label: '軽快', color: '#6BAFA0' },   // 青磁
];

export const CATEGORY_SECTIONS = [
  { key: 'scene', title: 'シーン・気分' },
  { key: 'taste', title: '味わい' },
  { key: 'texture', title: '余韻・質感' },
] as const;

// Each choice has a full prompt for the API and flavor/keyword cues for local matching.
export const WORD_OPTIONS: WordOption[] = [
  {
    id: 'scene-quiet', category: 'scene', label: 'ひとりで静かに', breakAt: 4, value: 'ひとりで静かに',
    axis: 'f4', keywords: ['ひとり', '一人', '静か', '晩酌'],
  },
  {
    id: 'scene-fun', category: 'scene', label: '誰かと楽しく', breakAt: 3, value: '誰かと楽しく',
    axis: 'f1', keywords: ['乾杯', '友人', '仲間', '会話'],
  },
  {
    id: 'scene-meal', category: 'scene', label: '食事と一緒に', breakAt: 3, value: '食事に合わせたい',
    axis: 'f5', keywords: ['食中酒', '料理', '食卓', '食事'],
  },
  {
    id: 'scene-reward', category: 'scene', label: '自分にご褒美', breakAt: 3, value: 'ちょっとご褒美',
    axis: 'f2', keywords: ['ご褒美', '特別', '贅沢', '祝い', 'ゆっくり'],
  },
  {
    id: 'scene-refresh', category: 'scene', label: '気分転換', value: 'リフレッシュ',
    axis: 'f6', keywords: ['爽快', '爽やか', 'さわやか', '気分転換', '切り替え'],
  },
  {
    id: 'taste-fruity', category: 'taste', label: '果実感', value: 'フルーティー・華やか',
    axis: 'f1', keywords: ['フルーティ', '果実', '華やか', 'リンゴ', 'メロン', '果物'],
  },
  {
    id: 'taste-dry', category: 'taste', label: 'すっきり辛口', breakAt: 4, value: 'スッキリ・辛口',
    axis: 'f5', keywords: ['辛口', 'すっきり', 'スッキリ', 'ドライ', '辛め'],
  },
  {
    id: 'taste-rich', category: 'taste', label: '濃厚な旨み', breakAt: 3, value: 'どっしり・旨味',
    axis: 'f3', keywords: ['旨味', '旨み', '濃厚', 'どっしり'],
  },
  {
    id: 'taste-mellow', category: 'taste', label: 'まろやか甘口', breakAt: 4, value: 'まろやか・甘め',
    axis: 'f2', keywords: ['甘味', '甘み', '甘い', '甘さ', 'まろやか', '甘口'],
  },
  {
    id: 'taste-light', category: 'taste', label: '軽やか', value: '軽快・飲みやすい',
    axis: 'f6', keywords: ['軽快', '軽やか', 'さらり', '軽い'],
  },
  {
    id: 'texture-crisp', category: 'texture', label: 'キレがいい', breakAt: 3, value: 'キレがある',
    axis: 'f5', keywords: ['キレ', 'きれ', 'キリッ'],
  },
  {
    id: 'texture-long', category: 'texture', label: '余韻が長い', breakAt: 3, value: '余韻が長い',
    axis: 'f3', keywords: ['長い余韻', '余韻が長', '長く', '余韻が続'],
  },
  {
    id: 'texture-transparent', category: 'texture', label: '透明感', value: '透明感がある',
    axis: 'f6', keywords: ['透明感', '澄んだ', '清らか'],
  },
  {
    id: 'texture-fresh', category: 'texture', label: '微発泡', value: 'フレッシュ・微発泡感',
    axis: 'f1', keywords: ['ガス', '発泡', '泡', '炭酸', 'シュワ'],
  },
  {
    id: 'texture-gentle', category: 'texture', label: 'おだやか', value: 'おだやか',
    axis: 'f4', keywords: ['穏やか', '柔らか', 'やさしい', 'おだやか'],
  },
];
