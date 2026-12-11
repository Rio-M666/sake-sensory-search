export type CategoryKey = 'scene' | 'taste' | 'texture';

export interface WordOption {
  id: string;
  label: string;
  value: string;
  category: CategoryKey;
  /** 日本の伝統色ベースの水面アクセント色 */
  dropColor: string;
  /** 補助の滲み色 */
  tintColor: string;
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
}

export const FLAVOR_AXES: Array<{ key: keyof FlavorChart; label: string; color: string }> = [
  { key: 'f1', label: '華やか', color: '#D48C9C' }, // 灰桜
  { key: 'f2', label: '芳醇', color: '#CFA063' },   // 琥珀
  { key: 'f3', label: '重厚', color: '#6E6B99' },   // 鳩羽紫
  { key: 'f4', label: '穏やか', color: '#83A68A' }, // 白緑
  { key: 'f5', label: 'ドライ', color: '#5D8AA8' }, // 納戸浅葱
  { key: 'f6', label: '軽快', color: '#6BAFA0' },   // 青磁
];

export const CATEGORY_SECTIONS: Array<{
  key: CategoryKey;
  num: string;
  title: string;
  caption: string;
}> = [
  {
    key: 'scene',
    num: '01',
    title: '気分・シーン',
    caption: 'いまの空気や、どんな時間と過ごすか',
  },
  {
    key: 'taste',
    num: '02',
    title: '味の方向性',
    caption: '香りや旨みの輪郭',
  },
  {
    key: 'texture',
    num: '03',
    title: '余韻・質感',
    caption: '口あたりと、飲み終えたあとの静けさ',
  },
];

export const WORD_OPTIONS: WordOption[] = [
  // 01 気分・シーン
  {
    id: 'scene-quiet',
    label: 'ひとりで静かに',
    value: 'ひとりで静かに',
    category: 'scene',
    dropColor: '#4E6385', // 勝色・薄藍
    tintColor: '#A9B9D4',
  },
  {
    id: 'scene-fun',
    label: '誰かと楽しく',
    value: '誰かと楽しく',
    category: 'scene',
    dropColor: '#D67C65', // 甚三紅
    tintColor: '#F1C5B0',
  },
  {
    id: 'scene-meal',
    label: '食事に合わせたい',
    value: '食事に合わせたい',
    category: 'scene',
    dropColor: '#6D9978', // 若竹
    tintColor: '#C4DEC9',
  },
  {
    id: 'scene-reward',
    label: 'ちょっとご褒美',
    value: 'ちょっとご褒美',
    category: 'scene',
    dropColor: '#A66F9A', // 古代紫
    tintColor: '#DFC1D8',
  },
  {
    id: 'scene-refresh',
    label: 'リフレッシュ',
    value: 'リフレッシュ',
    category: 'scene',
    dropColor: '#569EA3', // 浅葱
    tintColor: '#B8DCE0',
  },

  // 02 味の方向性
  {
    id: 'taste-fruity',
    label: 'フルーティー・華やか',
    value: 'フルーティー・華やか',
    category: 'taste',
    dropColor: '#D47B96', // 紅梅
    tintColor: '#F3CBD7',
  },
  {
    id: 'taste-dry',
    label: 'スッキリ・辛口',
    value: 'スッキリ・辛口',
    category: 'taste',
    dropColor: '#5587A8', // 縹
    tintColor: '#BDD7E8',
  },
  {
    id: 'taste-rich',
    label: 'どっしり・旨味',
    value: 'どっしり・旨味',
    category: 'taste',
    dropColor: '#C48E4D', // 朽葉・琥珀
    tintColor: '#E9CFA9',
  },
  {
    id: 'taste-mellow',
    label: 'まろやか・甘め',
    value: 'まろやか・甘め',
    category: 'taste',
    dropColor: '#D9A76C', // 杏
    tintColor: '#F3DFC1',
  },
  {
    id: 'taste-light',
    label: '軽快・飲みやすい',
    value: '軽快・飲みやすい',
    category: 'taste',
    dropColor: '#69AD9A', // 青磁
    tintColor: '#C2E3D9',
  },

  // 03 余韻・質感
  {
    id: 'texture-crisp',
    label: 'キレがある',
    value: 'キレがある',
    category: 'texture',
    dropColor: '#487699', // 藍鼠
    tintColor: '#B5CDE0',
  },
  {
    id: 'texture-long',
    label: '余韻が長い',
    value: '余韻が長い',
    category: 'texture',
    dropColor: '#7A6B9C', // 藤紫
    tintColor: '#CEC5E2',
  },
  {
    id: 'texture-transparent',
    label: '透明感ある',
    value: '透明感ある',
    category: 'texture',
    dropColor: '#6BA8C4', // 水浅葱
    tintColor: '#C7E2EE',
  },
  {
    id: 'texture-fresh',
    label: 'フレッシュ・微発泡感',
    value: 'フレッシュ・微発泡感',
    category: 'texture',
    dropColor: '#5FA887', // 翡翠
    tintColor: '#BFE2D1',
  },
  {
    id: 'texture-gentle',
    label: 'おだやか',
    value: 'おだやか',
    category: 'texture',
    dropColor: '#B5A178', // 利休白茶
    tintColor: '#E3D9C3',
  },
];
