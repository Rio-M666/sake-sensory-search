import json
from pathlib import Path
import sys
from unittest.mock import Mock

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.embedder import Embedder
from src.llm import LLMClient
from src.search import (
    SearchQuery, compute_cosine_scores, l2_normalize, load_dataset, run_sensory_search, top_k_indices,
)


@pytest.mark.parametrize(("vectors", "expected"), [
    ([3, 4], [0.6, 0.8]),
    ([[0, -2], [3, 4], [0, 0]], [[0, -1], [0.6, 0.8], [0, 0]]),
    ([0, 0], [0, 0]),
])
def test_l2_normalize(vectors, expected):
    source = np.array(vectors)
    normalized = l2_normalize(source)
    assert normalized.dtype == np.float32
    assert normalized.shape == source.shape
    np.testing.assert_allclose(normalized, expected)
    np.testing.assert_array_equal(source, vectors)


def test_cosine_scores_are_independent_of_vector_length():
    matrix = np.array([[24, 32], [4, -3], [-3, -4], [0, 0], [0, 2]])
    scores = compute_cosine_scores(np.array([6, 8]), matrix)
    np.testing.assert_allclose(scores, [1, 0, -1, 0, 0.8], atol=1e-6)


def test_cosine_scores_reject_incompatible_models():
    with pytest.raises(ValueError, match="次元"):
        compute_cosine_scores(np.ones(2), np.ones((2, 3)))


@pytest.mark.parametrize(("k", "expected"), [
    (2, [1, 3]), (9, [1, 3, 2, 0]), (0, []), (-2, []),
])
def test_top_k_orders_scores_and_breaks_ties_by_dataset_order(k, expected):
    assert top_k_indices(np.array([-1, 0.9, 0.2, 0.9]), k) == expected


def test_empty_query_rejected_before_any_api_call():
    query = SearchQuery([" "], [], [], "  \n ")
    llm, embedder = Mock(spec=LLMClient), Mock(spec=Embedder)
    assert query.is_empty()
    with pytest.raises(ValueError, match="検索条件"):
        run_sensory_search(query, [], np.empty((0, 2)), llm, embedder)
    assert not llm.mock_calls
    assert not embedder.mock_calls


@pytest.mark.parametrize("query", [
    SearchQuery(["晩酌"], ["ドライ"], ["さらさら"]),
    SearchQuery([], [], [], "青りんごのような香り"),
    SearchQuery(["お祝い"], ["芳醇"], ["なめらか"], "夏の夕暮れ"),
], ids=["buttons", "free-text", "combined"])
def test_run_sensory_search(query):
    sakes = [{"name": name} for name in ("銘柄甲", "銘柄乙", "銘柄丙", "銘柄丁")]
    matrix = np.array([[0, 4], [2, 0], [-1, 0], [1, 1]], dtype=np.float32)
    llm, embedder = Mock(spec=LLMClient), Mock(spec=Embedder)
    llm.chat_text.return_value = "風が抜けるような余韻。"
    embedder.embed_query.return_value = np.array([3, 0])
    reasons = ["軽快な香り。", "穏やかな余韻。", "爽やかな口当たり。"]
    llm.chat_json.return_value = {"reasons": reasons}

    result = run_sensory_search(query, sakes, matrix, llm, embedder)

    assert result.ideal_profile == llm.chat_text.return_value
    embedder.embed_query.assert_called_once_with(result.ideal_profile)
    assert [hit.sake for hit in result.hits] == [sakes[1], sakes[3], sakes[0]]
    np.testing.assert_allclose([hit.score for hit in result.hits], [1, 2 ** -0.5, 0])
    assert [hit.reason for hit in result.hits] == reasons
    assert not query.is_empty()
    for method in (llm.chat_text, llm.chat_json):
        method.assert_called_once()
        prompt = method.call_args.args[1]
        for value in [*query.scenes, *query.taste_directions, *query.textures, query.free_text]:
            if value:
                assert value in prompt
    reason_prompt = llm.chat_json.call_args.args[1]
    positions = [reason_prompt.index(hit.sake["name"]) for hit in result.hits]
    assert positions == sorted(positions)
    assert sakes[2]["name"] not in reason_prompt


@pytest.mark.parametrize("reasons", [[], [""], "ひとこと"])
def test_invalid_reasons_do_not_silently_truncate_results(reasons):
    llm, embedder = Mock(spec=LLMClient), Mock(spec=Embedder)
    llm.chat_json.return_value = {"reasons": reasons}
    embedder.embed_query.return_value = np.ones(2)
    with pytest.raises(ValueError, match="推薦理由"):
        run_sensory_search(SearchQuery([], [], [], "爽やか"), [{}], np.ones((1, 2)), llm, embedder)


def test_load_dataset_and_errors(tmp_path):
    enriched = tmp_path / "sake_enriched.json"
    vectors = tmp_path / "embeddings.npy"
    sakes = [{"brand_id": 7}, {"brand_id": 2}]
    with pytest.raises(FileNotFoundError, match="1_enrich"):
        load_dataset(enriched, vectors)
    enriched.write_text(json.dumps(sakes), encoding="utf-8")
    with pytest.raises(FileNotFoundError, match="2_embed"):
        load_dataset(enriched, vectors)
    np.save(vectors, np.ones((1, 2), dtype=np.float32))
    with pytest.raises(ValueError, match="件数"):
        load_dataset(enriched, vectors)
    matrix = np.eye(2, dtype=np.float32)
    np.save(vectors, matrix)
    loaded_sakes, loaded_matrix = load_dataset(enriched, vectors)
    assert loaded_sakes == sakes
    np.testing.assert_array_equal(loaded_matrix, matrix)
