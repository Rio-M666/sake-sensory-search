import { FLAVOR_AXES, WORD_OPTIONS } from './types.ts';
import type { CategoryKey, SakeItem, SearchResponse, WordOption } from './types.ts';

export function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase().trim().replace(/[ァ-ヶ]/g, c =>
    String.fromCharCode(c.charCodeAt(0) - 0x60));
}

export function flavorOrder(sake: SakeItem) {
  const chart = sake.flavor_chart;
  return [...FLAVOR_AXES].sort((a, b) => chart[b.key] - chart[a.key]);
}

export async function searchApi(words: WordOption[], note: string, signal: AbortSignal): Promise<SearchResponse> {
  const values = (category: CategoryKey) => words.filter(w => w.category === category).map(w => w.value);
  const response = await fetch('/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      scenes: values('scene'), taste_directions: values('taste'), textures: values('texture'),
      free_text: note, top_k: 3,
    }),
    signal,
  });
  if (!response.ok) throw new Error('検索サービスに接続できません。');
  const data: SearchResponse = await response.json();
  if (!Array.isArray(data.hits) || !data.hits.length || data.hits.some(({ sake, score, reason }) =>
    !sake?.name || !Number.isFinite(score) || typeof reason !== 'string' ||
    !FLAVOR_AXES.every(axis => Number.isFinite(sake.flavor_chart?.[axis.key])) ||
    ![sake.tags, sake.scenes, sake.metaphors, sake.mood_keywords].every(Array.isArray))) {
    throw new Error('銘柄データを取得できません。');
  }
  return data;
}

// Match Japanese free text without requiring a tokenizer or an external model.
function termsFor(note: string) {
  const terms = new Set<string>();
  for (const part of note.split(/[\s、。・！？]+/).filter(Boolean)) {
    terms.add(part);
    for (let i = 0; i + 1 < part.length; i++) {
      const pair = part.slice(i, i + 2);
      if (!/^[ぁ-ん]+$/.test(pair)) terms.add(pair);
    }
  }
  return [...terms];
}

// Remove common negative phrases before matching the remaining positive terms.
function preferences(note: string) {
  const avoid = new Set<WordOption>();
  let text = normalize(note);
  for (const cue of WORD_OPTIONS) {
    if (cue.category === 'scene') continue;
    const labels = [cue.label, ...cue.keywords].map(normalize);
    if (cue.id === 'taste-mellow') labels.push('甘');
    if (cue.id === 'taste-dry') labels.push('辛');
    const negative = new RegExp(
      `(?:${labels.join('|')})(?:いの|なの|なもの)?[はがを]?(?:苦手|にがて|嫌い|避けたい|以外|なし|控えめ|じゃない|すぎない|くない)`, 'g',
    );
    text = text.replace(negative, () => {
      avoid.add(cue);
      return ' ';
    });
  }
  return { text: text.trim(), avoid };
}

export function matchProfiles(sakes: SakeItem[], words: WordOption[], note: string): SearchResponse {
  const { text, avoid } = preferences(note);
  const terms = termsFor(text);
  const cues = WORD_OPTIONS.filter(w => !avoid.has(w) && (words.includes(w) || (text &&
    [w.label, w.value, ...w.keywords].some(keyword => text.includes(normalize(keyword))))));
  const hits = sakes.map(sake => {
    const identity = normalize([sake.name, sake.brewery, sake.area].join(' '));
    const tags = sake.tags.map(normalize);
    const sentences = sake.summary.split('。').filter(Boolean);
    const descriptors = normalize([...tags, ...sake.mood_keywords, sake.summary].join(' '));
    const scenes = sake.scenes.map(scene => normalize(scene));
    const profile = [identity, descriptors, ...scenes].join(' ');
    const overlap = (field: string) => terms.filter(t => field.includes(t)).length;
    let score = text && identity.includes(text) ? 3 : 0;
    score += overlap(profile) / Math.max(1, terms.length);
    const sceneScores = scenes.map(overlap);
    const descriptions = sentences.map(sentence => normalize(sentence));
    const sentenceScores = descriptions.map(overlap);
    for (const cue of avoid) {
      const keys = cue.keywords.map(normalize);
      score += 1 - sake.flavor_chart[cue.axis];
      if (tags.some(tag => keys.includes(tag))) score -= 1;
      descriptions.forEach((line, i) => {
        if (keys.some(key => line.includes(key))) sentenceScores[i] -= 1;
      });
    }
    for (const cue of cues) {
      const keys = [...new Set(cue.keywords.map(normalize))];
      const matches = (field: string) => keys.filter(key => field.includes(key)).length;
      score += sake.flavor_chart[cue.axis];
      if (cue.category === 'scene') {
        scenes.forEach((scene, i) => { sceneScores[i] += matches(scene); });
        score += Math.min(3, matches(scenes.join(' '))) * 0.35;
      } else {
        descriptions.forEach((line, i) => { sentenceScores[i] += matches(line); });
        const tagIndex = tags.findIndex(tag => keys.includes(tag));
        // Favor explicit tags, especially the leading ones, over a shared flavor axis.
        if (tagIndex >= 0) score += 0.5 / (1 + tagIndex / 3);
        score += Math.min(3, matches(descriptors)) * 0.25;
      }
    }
    const bestScene = Math.max(...sceneScores);
    const bestSentence = sentenceScores.indexOf(Math.max(...sentenceScores));
    const reason = bestScene > 0
      ? sake.scenes[sceneScores.indexOf(bestScene)]
      : (sentences[bestSentence] || sake.summary) + '。';
    return { sake, score, reason };
  }).filter(hit => hit.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);

  return { local: true, ideal_profile: '', hits };
}
