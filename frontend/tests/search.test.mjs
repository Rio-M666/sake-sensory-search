import assert from 'node:assert/strict';
import { test } from 'node:test';
import sakes from '../../data/sake_enriched.json' with { type: 'json' };
import { matchProfiles, normalize, searchApi } from '../src/search.ts';
import { WORD_OPTIONS } from '../src/types.ts';

const choice = id => WORD_OPTIONS.find(word => word.id === id);

test('all choices produce distinct recommendations grounded in existing descriptions', () => {
  for (const word of WORD_OPTIONS) {
    const result = matchProfiles(sakes, [word], '');
    assert.equal(result.local, true);
    assert.equal(new Set(result.hits.map(hit => hit.sake.brand_id)).size, 3, word.id);
    for (const { sake, reason } of result.hits) {
      assert.ok(reason && (sake.summary.includes(reason) || sake.scenes.includes(reason)));
    }
  }
});

test('specific descriptors distinguish choices on the same flavor axis', () => {
  const fruity = matchProfiles(sakes, [choice('taste-fruity')], '').hits;
  const sparkling = matchProfiles(sakes, [choice('texture-fresh')], '').hits;
  assert.notDeepEqual(fruity.map(h => h.sake.brand_id), sparkling.map(h => h.sake.brand_id));
  assert.match(sparkling[0].sake.tags.join(' ') + sparkling[0].sake.summary, /ガス|泡|炭酸|シュワ/);
});

test('free text supports kana and full-width forms, and unmatched text returns no hits', () => {
  assert.equal(normalize(' ﾘﾝｺﾞ　'), 'りんご');
  assert.equal(matchProfiles(sakes, [], 'ｗａｋａｚｅ').hits[0].sake.name, 'WAKAZE');
  assert.match(matchProfiles(sakes, [], '刺身').hits[0].reason, /刺身/);
  for (const text of [' ', 'zzzzzz']) assert.deepEqual(matchProfiles(sakes, [], text).hits, []);
});

test('dislikes lower the rank of that taste even if the same choice is selected', () => {
  const dry = choice('taste-dry');
  for (const text of ['辛口が苦手', '辛口は避けたい', '辛すぎない']) {
    const { hits } = matchProfiles(sakes, [dry], text);
    assert.equal(hits.length, 3);
    assert.ok(hits.every(h => !h.sake.tags.includes('辛口')));
  }
  assert.equal(matchProfiles(sakes, [], '甘すぎない').hits.length, 3);
});

test('API uses the full prompts and rejects unusable results', async t => {
  const words = ['scene-meal', 'taste-dry', 'texture-crisp'].map(choice);
  const signal = new AbortController().signal;
  const stub = t.mock.method(globalThis, 'fetch', async () => Response.json({ hits: [] }));
  await assert.rejects(searchApi(words, '刺身', signal), /銘柄データ/);
  const [url, init] = stub.mock.calls[0].arguments;
  assert.equal(url, '/api/search');
  assert.equal(init.signal, signal);
  assert.deepEqual(JSON.parse(init.body), {
    scenes: ['食事に合わせたい'], taste_directions: ['スッキリ・辛口'],
    textures: ['キレがある'], free_text: '刺身', top_k: 3,
  });
});
