"""日本酒 感覚検索アプリ（v0）— 和モダン・ライト Streamlit UI."""

from __future__ import annotations

import html
from pathlib import Path

import numpy as np
import streamlit as st

from src.config import Settings
from src.embedder import Embedder
from src.llm import LLMClient
from src.search import (
    FLAVOR_AXIS_LABELS,
    SearchHit,
    SearchQuery,
    SearchResult,
    build_hyde_profile,
    generate_recommendation_reasons,
    load_dataset,
    search_sake_by_profile,
)

# ---------------------------------------------------------------------------
# UI 選択肢定義
# ---------------------------------------------------------------------------
SCENE_OPTIONS = [
    "ひとりで静かに",
    "誰かと楽しく",
    "食事に合わせたい",
    "ちょっとご褒美",
    "リフレッシュ",
]

TASTE_OPTIONS = [
    "フルーティー・華やか",
    "スッキリ・辛口",
    "どっしり・旨味",
    "まろやか・甘め",
    "軽快・飲みやすい",
]

TEXTURE_OPTIONS = [
    "キレがある",
    "余韻が長い",
    "透明感ある",
    "フレッシュ・微発泡感",
    "おだやか",
]

RANK_BADGES = [
    ("壱", "#B84A39", "#FAF0EE"),  # 朱色（1位）
    ("弐", "#1E3A5F", "#EDF2F7"),  # 藍色（2位）
    ("参", "#4A525D", "#F1EFEA"),  # 墨色（3位）
]

# ---------------------------------------------------------------------------
# スタイル（和紙・墨・藍・朱の和モダン・ライト）
# ---------------------------------------------------------------------------
CUSTOM_CSS = """
<style>
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600&family=Shippori+Mincho:wght@500;600;700&display=swap');

:root {
    --washi-bg: #F7F4ED;
    --washi-surface: #FCFBF8;
    --washi-subtle: #F1ECE1;
    --washi-border: #E4DDD0;
    --sumi-primary: #1F242B;
    --sumi-secondary: #5B616A;
    --sumi-muted: #7C828B;
    --ai-accent: #1E3A5F;
    --ai-soft: #EBF0F6;
    --shu-accent: #B84A39;
}

html, body, [class*="css"] {
    font-family: 'Noto Sans JP', -apple-system, BlinkMacSystemFont, sans-serif;
    color: var(--sumi-primary);
}

.stApp {
    background-color: var(--washi-bg);
    background-image: radial-gradient(rgba(30, 58, 95, 0.03) 1px, transparent 0);
    background-size: 24px 24px;
}

/* コンテナ幅を心地よい読書幅に整える */
.block-container {
    max-width: 920px;
    padding-top: 2.4rem;
    padding-bottom: 4.5rem;
}

/* ヘッダー */
.hero-wrap {
    padding-bottom: 1.5rem;
    margin-bottom: 1.6rem;
    border-bottom: 1px solid var(--washi-border);
}

.hero-eyebrow {
    display: inline-block;
    font-size: 0.72rem;
    letter-spacing: 0.16em;
    color: var(--shu-accent);
    border: 1px solid rgba(184, 74, 57, 0.35);
    background: rgba(184, 74, 57, 0.05);
    padding: 0.18rem 0.6rem;
    border-radius: 3px;
    margin-bottom: 0.75rem;
    font-weight: 500;
}

.hero-title {
    font-family: 'Shippori Mincho', serif;
    font-size: 2.15rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: var(--sumi-primary);
    line-height: 1.32;
    margin: 0 0 0.55rem 0;
}

.hero-subtitle {
    font-size: 0.94rem;
    color: var(--sumi-secondary);
    line-height: 1.75;
    margin: 0;
}

/* 選択サマリーバー */
.summary-bar {
    background: var(--washi-surface);
    border: 1px solid var(--washi-border);
    border-left: 3px solid var(--ai-accent);
    border-radius: 8px;
    padding: 0.85rem 1.1rem;
    margin-bottom: 0.5rem;
}

.summary-label {
    font-size: 0.74rem;
    letter-spacing: 0.08em;
    color: var(--sumi-muted);
    margin-bottom: 0.45rem;
    font-weight: 500;
}

.summary-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
}

.summary-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.8rem;
    background: var(--ai-soft);
    color: var(--ai-accent);
    padding: 0.22rem 0.65rem;
    border-radius: 999px;
    font-weight: 500;
}

.summary-chip-cat {
    font-size: 0.7rem;
    opacity: 0.75;
}

.summary-chip-free {
    background: #F6ECE9;
    color: var(--shu-accent);
}

.summary-empty {
    font-size: 0.85rem;
    color: var(--sumi-muted);
}

/* ステップ見出し */
.step-card {
    background: var(--washi-surface);
    border: 1px solid var(--washi-border);
    border-radius: 10px;
    padding: 1.15rem 1.3rem 1rem 1.3rem;
    margin-bottom: 0.95rem;
}

.step-header {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    margin-bottom: 0.2rem;
}

.step-num {
    font-family: 'Shippori Mincho', serif;
    font-size: 0.78rem;
    letter-spacing: 0.1em;
    color: var(--ai-accent);
    font-weight: 600;
}

.step-title {
    font-family: 'Shippori Mincho', serif;
    font-size: 1.08rem;
    font-weight: 600;
    color: var(--sumi-primary);
}

.step-hint {
    font-size: 0.8rem;
    color: var(--sumi-muted);
    margin-bottom: 0.45rem;
}

/* Streamlit Pills カスタマイズ */
div[data-testid="stPills"] button {
    border-radius: 999px !important;
    border: 1px solid var(--washi-border) !important;
    background-color: var(--washi-surface) !important;
    color: var(--sumi-primary) !important;
    font-size: 0.86rem !important;
    padding: 0.35rem 0.95rem !important;
    transition: all 0.16s ease !important;
}

div[data-testid="stPills"] button:hover {
    border-color: var(--ai-accent) !important;
    background-color: var(--ai-soft) !important;
}

div[data-testid="stPills"] button[aria-pressed="true"],
div[data-testid="stPills"] button[kind="pillsActive"] {
    background-color: var(--ai-accent) !important;
    border-color: var(--ai-accent) !important;
    color: #FCFBF8 !important;
    font-weight: 500 !important;
}

/* プライマリ検索ボタン */
div[data-testid="stButton"] button[kind="primary"] {
    background-color: var(--ai-accent) !important;
    border: 1px solid var(--ai-accent) !important;
    color: #FCFBF8 !important;
    font-weight: 500 !important;
    letter-spacing: 0.06em !important;
    padding: 0.68rem 1.4rem !important;
    border-radius: 8px !important;
    transition: background-color 0.18s ease, transform 0.12s ease !important;
}

div[data-testid="stButton"] button[kind="primary"]:hover {
    background-color: #162C49 !important;
    border-color: #162C49 !important;
}

/* セカンダリ（リセット）ボタン */
div[data-testid="stButton"] button[kind="secondary"] {
    background-color: transparent !important;
    border: 1px solid var(--washi-border) !important;
    color: var(--sumi-secondary) !important;
    border-radius: 8px !important;
    font-size: 0.82rem !important;
}

div[data-testid="stButton"] button[kind="secondary"]:hover {
    border-color: var(--shu-accent) !important;
    color: var(--shu-accent) !important;
}

/* テキストエリア */
div[data-testid="stTextArea"] textarea {
    background-color: var(--washi-surface) !important;
    border: 1px solid var(--washi-border) !important;
    border-radius: 8px !important;
    color: var(--sumi-primary) !important;
    font-size: 0.92rem !important;
    line-height: 1.65 !important;
}

div[data-testid="stTextArea"] textarea:focus {
    border-color: var(--ai-accent) !important;
    box-shadow: 0 0 0 1px rgba(30, 58, 95, 0.25) !important;
}

/* 結果セクション見出し */
.results-heading {
    font-family: 'Shippori Mincho', serif;
    font-size: 1.38rem;
    font-weight: 600;
    color: var(--sumi-primary);
    margin: 2rem 0 0.3rem 0;
    letter-spacing: 0.04em;
}

.results-caption {
    font-size: 0.84rem;
    color: var(--sumi-muted);
    margin-bottom: 1.25rem;
}

/* 銘柄カード */
.sake-card {
    background: var(--washi-surface);
    border: 1px solid var(--washi-border);
    border-radius: 12px;
    padding: 1.45rem 1.55rem;
    margin-bottom: 1.25rem;
    box-shadow: 0 2px 10px rgba(31, 36, 43, 0.035);
}

.sake-card-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    padding-bottom: 0.95rem;
    border-bottom: 1px solid #EFEAE0;
    margin-bottom: 1.05rem;
}

.sake-title-group {
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
}

.rank-seal {
    font-family: 'Shippori Mincho', serif;
    width: 2.15rem;
    height: 2.15rem;
    border-radius: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 1.05rem;
    font-weight: 700;
    flex-shrink: 0;
    margin-top: 0.1rem;
}

.sake-name {
    font-family: 'Shippori Mincho', serif;
    font-size: 1.48rem;
    font-weight: 700;
    color: var(--sumi-primary);
    line-height: 1.25;
    margin: 0;
}

.sake-meta {
    font-size: 0.84rem;
    color: var(--sumi-secondary);
    margin-top: 0.25rem;
}

.score-pill {
    font-size: 0.76rem;
    color: var(--sumi-secondary);
    background: var(--washi-subtle);
    border: 1px solid var(--washi-border);
    padding: 0.24rem 0.65rem;
    border-radius: 999px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}

/* 推薦理由ブロック */
.reason-box {
    background: linear-gradient(90deg, rgba(30, 58, 95, 0.045), rgba(30, 58, 95, 0.015));
    border-left: 3px solid var(--ai-accent);
    border-radius: 0 8px 8px 0;
    padding: 0.85rem 1.05rem;
    margin-bottom: 1.15rem;
}

.reason-kicker {
    font-size: 0.72rem;
    letter-spacing: 0.1em;
    color: var(--ai-accent);
    font-weight: 600;
    margin-bottom: 0.35rem;
}

.reason-text {
    font-size: 0.92rem;
    line-height: 1.78;
    color: var(--sumi-primary);
    margin: 0;
    white-space: pre-line;
}

/* カード本文2カラム */
.sake-body-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(220px, 0.9fr);
    gap: 1.35rem;
    align-items: start;
}

@media (max-width: 720px) {
    .sake-body-grid {
        grid-template-columns: 1fr;
    }
}

.profile-summary {
    font-size: 0.9rem;
    line-height: 1.75;
    color: var(--sumi-primary);
    margin: 0 0 0.95rem 0;
}

.profile-row {
    margin-bottom: 0.68rem;
}

.profile-label {
    font-size: 0.73rem;
    letter-spacing: 0.08em;
    color: var(--sumi-muted);
    margin-bottom: 0.25rem;
    font-weight: 500;
}

.tag-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
}

.tag-chip {
    font-size: 0.76rem;
    padding: 0.18rem 0.58rem;
    border-radius: 4px;
    background: var(--washi-subtle);
    color: var(--sumi-secondary);
    border: 1px solid #E7E0D3;
}

.tag-chip-mood {
    background: var(--ai-soft);
    color: var(--ai-accent);
    border-color: rgba(30, 58, 95, 0.14);
}

.metaphor-list {
    font-size: 0.84rem;
    color: var(--sumi-secondary);
    line-height: 1.65;
}

/* フレーバー6軸ミニ可視化 */
.flavor-panel {
    background: #F8F5EE;
    border: 1px solid #EAE3D5;
    border-radius: 8px;
    padding: 0.85rem 0.95rem;
}

.flavor-panel-title {
    font-size: 0.73rem;
    letter-spacing: 0.08em;
    color: var(--sumi-muted);
    margin-bottom: 0.6rem;
    font-weight: 500;
}

.flavor-row {
    display: grid;
    grid-template-columns: 3.4rem 1fr 2.1rem;
    align-items: center;
    gap: 0.45rem;
    margin-bottom: 0.42rem;
    font-size: 0.78rem;
}

.flavor-row:last-child {
    margin-bottom: 0;
}

.flavor-axis-name {
    color: var(--sumi-secondary);
    font-weight: 500;
}

.flavor-axis-name.is-top {
    color: var(--ai-accent);
    font-weight: 600;
}

.flavor-track {
    height: 6px;
    background: #E6DFD1;
    border-radius: 999px;
    overflow: hidden;
}

.flavor-fill {
    height: 100%;
    border-radius: 999px;
    background: #9AA3AE;
}

.flavor-fill.is-top {
    background: var(--ai-accent);
}

.flavor-val {
    text-align: right;
    color: var(--sumi-muted);
    font-variant-numeric: tabular-nums;
    font-size: 0.73rem;
}

/* HyDE 検証用ボックス */
.hyde-box {
    background: var(--washi-surface);
    border: 1px solid var(--washi-border);
    border-radius: 8px;
    padding: 0.95rem 1.1rem;
    font-size: 0.88rem;
    line-height: 1.8;
    color: var(--sumi-primary);
    margin-bottom: 0.9rem;
}

/* フッター */
.app-footer {
    margin-top: 2.8rem;
    padding-top: 1rem;
    border-top: 1px solid var(--washi-border);
    font-size: 0.76rem;
    color: var(--sumi-muted);
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
}
</style>
"""


# ---------------------------------------------------------------------------
# リソースキャッシュ
# ---------------------------------------------------------------------------
@st.cache_resource(show_spinner=False)
def get_cached_dataset(enriched_path: str, embeddings_path: str) -> tuple[list[dict], np.ndarray]:
    return load_dataset(enriched_path, embeddings_path)


@st.cache_resource(show_spinner=False)
def get_cached_embedder(provider: str, local_model: str, base_url: str, model: str) -> Embedder:
    # キャッシュキーに主要設定を含め、設定変更時は再初期化されるようにする
    _ = (provider, local_model, base_url, model)
    return Embedder(Settings())


# ---------------------------------------------------------------------------
# レンダリングヘルパー
# ---------------------------------------------------------------------------
def render_selection_summary(query: SearchQuery) -> None:
    chips: list[str] = []
    for cat, items in (
        ("シーン", query.scenes),
        ("味", query.taste_directions),
        ("質感", query.textures),
    ):
        for item in items:
            chips.append(
                f'<span class="summary-chip">'
                f'<span class="summary-chip-cat">{html.escape(cat)}</span>'
                f"{html.escape(item)}</span>"
            )
    if query.free_text.strip():
        preview = query.free_text.strip()
        if len(preview) > 28:
            preview = preview[:28] + "…"
        chips.append(
            f'<span class="summary-chip summary-chip-free">'
            f'<span class="summary-chip-cat">自由記述</span>'
            f"{html.escape(preview)}</span>"
        )

    if chips:
        body = f'<div class="summary-chips">{"".join(chips)}</div>'
    else:
        body = '<div class="summary-empty">まだ条件が選ばれていません。下のボタンを選ぶか、自由記述を入力してください。</div>'

    st.markdown(
        f'<div class="summary-bar">'
        f'<div class="summary-label">いまの検索条件</div>'
        f"{body}"
        f"</div>",
        unsafe_allow_html=True,
    )


def render_flavor_bars_html(flavor_chart: dict[str, float]) -> str:
    if not flavor_chart:
        return ""
    sorted_axes = sorted(FLAVOR_AXIS_LABELS.keys(), key=lambda k: flavor_chart.get(k, 0.0), reverse=True)
    top_two = set(sorted_axes[:2])

    rows_html: list[str] = []
    for axis_key, label in FLAVOR_AXIS_LABELS.items():
        val = float(flavor_chart.get(axis_key, 0.0))
        pct = max(0.0, min(100.0, val * 100.0))
        top_cls = " is-top" if axis_key in top_two else ""
        rows_html.append(
            f'<div class="flavor-row">'
            f'<span class="flavor-axis-name{top_cls}">{html.escape(label)}</span>'
            f'<div class="flavor-track"><div class="flavor-fill{top_cls}" style="width:{pct:.1f}%"></div></div>'
            f'<span class="flavor-val">{val:.2f}</span>'
            f"</div>"
        )

    return (
        '<div class="flavor-panel">'
        '<div class="flavor-panel-title">フレーバー6軸</div>'
        f'{"".join(rows_html)}'
        "</div>"
    )


def render_sake_card(rank_index: int, hit: SearchHit) -> None:
    sake = hit.sake
    kanji, fg, bg = RANK_BADGES[rank_index] if rank_index < len(RANK_BADGES) else (str(rank_index + 1), "#1E3A5F", "#EDF2F7")

    name = html.escape(str(sake.get("name", "名称不明")))
    brewery = html.escape(str(sake.get("brewery", "")))
    area = html.escape(str(sake.get("area", "")))
    meta_parts = [p for p in (brewery, area) if p]
    meta_text = " ／ ".join(meta_parts)

    reason_text = html.escape(hit.reason.strip())
    summary_text = html.escape(str(sake.get("summary", "")))

    scenes = [str(s) for s in sake.get("scenes", []) if str(s).strip()]
    metaphors = [str(m) for m in sake.get("metaphors", []) if str(m).strip()]
    moods = [str(m) for m in sake.get("mood_keywords", []) if str(m).strip()]
    tags = [str(t) for t in sake.get("tags", [])[:8] if str(t).strip()]

    scenes_html = "".join(f'<span class="tag-chip">{html.escape(s)}</span>' for s in scenes)
    metaphors_html = "　・　".join(html.escape(m) for m in metaphors)
    moods_html = "".join(f'<span class="tag-chip tag-chip-mood">{html.escape(m)}</span>' for m in moods)
    tags_html = "".join(f'<span class="tag-chip">#{html.escape(t)}</span>' for t in tags)

    flavor_html = render_flavor_bars_html(sake.get("flavor_chart") or {})

    card_html = f"""
    <div class="sake-card">
        <div class="sake-card-top">
            <div class="sake-title-group">
                <div class="rank-seal" style="color:{fg}; background:{bg}; border:1px solid {fg}33;">{kanji}</div>
                <div>
                    <h3 class="sake-name">{name}</h3>
                    <div class="sake-meta">{meta_text}</div>
                </div>
            </div>
            <div class="score-pill">共鳴度 {hit.score:.3f}</div>
        </div>

        <div class="reason-box">
            <div class="reason-kicker">いまの気分に合う理由</div>
            <p class="reason-text">{reason_text}</p>
        </div>

        <div class="sake-body-grid">
            <div>
                <p class="profile-summary">{summary_text}</p>
                <div class="profile-row">
                    <div class="profile-label">合うシーン</div>
                    <div class="tag-row">{scenes_html}</div>
                </div>
                <div class="profile-row">
                    <div class="profile-label">たとえるなら</div>
                    <div class="metaphor-list">{metaphors_html}</div>
                </div>
                <div class="profile-row">
                    <div class="profile-label">気分・印象</div>
                    <div class="tag-row">{moods_html}</div>
                </div>
                <div class="profile-row" style="margin-bottom:0;">
                    <div class="profile-label">さけのわタグ</div>
                    <div class="tag-row">{tags_html}</div>
                </div>
            </div>
            <div>
                {flavor_html}
            </div>
        </div>
    </div>
    """
    st.markdown(card_html, unsafe_allow_html=True)


def reset_inputs() -> None:
    st.session_state["selected_scenes"] = []
    st.session_state["selected_tastes"] = []
    st.session_state["selected_textures"] = []
    st.session_state["free_text_input"] = ""
    st.session_state.pop("last_result", None)


# ---------------------------------------------------------------------------
# メインアプリ
# ---------------------------------------------------------------------------
def main() -> None:
    st.set_page_config(
        page_title="日本酒 感覚検索 — 今の気分から一杯をひらく",
        page_icon="🍶",
        layout="centered",
        initial_sidebar_state="collapsed",
    )
    st.markdown(CUSTOM_CSS, unsafe_allow_html=True)

    # セッションステート初期化
    st.session_state.setdefault("selected_scenes", [])
    st.session_state.setdefault("selected_tastes", [])
    st.session_state.setdefault("selected_textures", [])
    st.session_state.setdefault("free_text_input", "")

    # ヘッダー
    st.markdown(
        """
        <div class="hero-wrap">
            <div class="hero-eyebrow">SAKE SENSORY SEARCH</div>
            <h1 class="hero-title">今の気分から、一杯をひらく。</h1>
            <p class="hero-subtitle">
                専門用語や銘柄を知らなくても大丈夫。飲みたいシーンや味のイメージを選ぶだけで、
                いまの気分に寄り添う日本酒を3銘柄ご提案します。
            </p>
        </div>
        """,
        unsafe_allow_html=True,
    )

    settings = Settings()

    # データセット読み込み確認
    dataset_error: str | None = None
    sakes: list[dict] = []
    embeddings: np.ndarray | None = None
    try:
        sakes, embeddings = get_cached_dataset(str(settings.ENRICHED_PATH), str(settings.EMBEDDINGS_PATH))
    except (FileNotFoundError, ValueError) as exc:
        dataset_error = str(exc)

    if dataset_error:
        st.warning(
            f"検索用データがまだ準備できていません。\n\n"
            f"**詳細:** {dataset_error}\n\n"
            "ターミナルで以下のオフラインパイプラインを順に実行してから、ページを再読み込みしてください：\n"
            "```bash\n"
            "python scripts/0_fetch.py\n"
            "python scripts/1_enrich.py\n"
            "python scripts/2_embed.py\n"
            "```"
        )

    # リアルタイム選択サマリー ＋ リセットボタン
    current_query = SearchQuery(
        scenes=list(st.session_state["selected_scenes"]),
        taste_directions=list(st.session_state["selected_tastes"]),
        textures=list(st.session_state["selected_textures"]),
        free_text=str(st.session_state["free_text_input"]),
    )

    sum_col, reset_col = st.columns([5, 1], vertical_alignment="center")
    with sum_col:
        render_selection_summary(current_query)
    with reset_col:
        st.button(
            "リセット",
            on_click=reset_inputs,
            use_container_width=True,
            disabled=current_query.is_empty() and "last_result" not in st.session_state,
        )

    st.markdown("<div style='height:0.5rem'></div>", unsafe_allow_html=True)

    # Step 1: シーン・気分
    st.markdown(
        '<div class="step-header"><span class="step-num">STEP 01</span>'
        '<span class="step-title">シーン・気分</span></div>'
        '<div class="step-hint">どんな時間や気持ちで飲みたいですか？（複数選択可）</div>',
        unsafe_allow_html=True,
    )
    st.pills(
        "シーン・気分",
        options=SCENE_OPTIONS,
        selection_mode="multi",
        key="selected_scenes",
        label_visibility="collapsed",
    )

    st.markdown("<div style='height:0.55rem'></div>", unsafe_allow_html=True)

    # Step 2: 味の方向性
    st.markdown(
        '<div class="step-header"><span class="step-num">STEP 02</span>'
        '<span class="step-title">味の方向性</span></div>'
        '<div class="step-hint">香りや味わいのイメージに近いものを選んでください（複数選択可）</div>',
        unsafe_allow_html=True,
    )
    st.pills(
        "味の方向性",
        options=TASTE_OPTIONS,
        selection_mode="multi",
        key="selected_tastes",
        label_visibility="collapsed",
    )

    st.markdown("<div style='height:0.55rem'></div>", unsafe_allow_html=True)

    # Step 3: 余韻・質感
    st.markdown(
        '<div class="step-header"><span class="step-num">STEP 03</span>'
        '<span class="step-title">余韻・質感</span></div>'
        '<div class="step-hint">口あたりや飲み終えたあとの印象は？（複数選択可）</div>',
        unsafe_allow_html=True,
    )
    st.pills(
        "余韻・質感",
        options=TEXTURE_OPTIONS,
        selection_mode="multi",
        key="selected_textures",
        label_visibility="collapsed",
    )

    st.markdown("<div style='height:0.65rem'></div>", unsafe_allow_html=True)

    # 自由記述エリア
    st.markdown(
        '<div class="step-header"><span class="step-num">OPTIONAL</span>'
        '<span class="step-title">自由記述でニュアンスを添える</span></div>'
        '<div class="step-hint">ボタンで選びきれない気分や合わせたい料理があれば自由にどうぞ（ボタン未選択でも検索できます）</div>',
        unsafe_allow_html=True,
    )
    st.text_area(
        "自由記述",
        key="free_text_input",
        placeholder="例：雨の夜にちびちび飲みたい／焼き鳥の塩に合うやつ／白ワインのように軽やかで爽やかな一杯",
        height=88,
        label_visibility="collapsed",
    )

    st.markdown("<div style='height:0.4rem'></div>", unsafe_allow_html=True)

    # 検索ボタン
    search_clicked = st.button(
        "この気分に合う3銘柄を探す",
        type="primary",
        use_container_width=True,
        disabled=bool(dataset_error),
    )

    if search_clicked:
        query = SearchQuery(
            scenes=list(st.session_state["selected_scenes"]),
            taste_directions=list(st.session_state["selected_tastes"]),
            textures=list(st.session_state["selected_textures"]),
            free_text=str(st.session_state["free_text_input"]),
        )
        if query.is_empty():
            st.warning("ボタンから1つ以上選ぶか、自由記述に飲みたい気分を入力してから検索してください。")
        elif embeddings is None:
            st.error("データセットが読み込まれていません。ページを再読み込みしてください。")
        else:
            try:
                settings.validate_llm()
                settings.validate_embedding()
                llm_client = LLMClient(settings)
                embedder = get_cached_embedder(
                    settings.EMBEDDING_PROVIDER,
                    settings.LOCAL_EMBEDDING_MODEL,
                    settings.EMBEDDING_BASE_URL,
                    settings.EMBEDDING_MODEL,
                )

                with st.status("今の気分に合う日本酒を探しています…", expanded=True) as status:
                    st.write("① 理想の味わいを言語化中…")
                    ideal_profile = build_hyde_profile(query, llm_client)

                    st.write("② 銘柄を検索中…")
                    hits = search_sake_by_profile(ideal_profile, sakes, embeddings, embedder, top_k=3)

                    st.write("③ おすすめの理由をまとめています…")
                    reasons = generate_recommendation_reasons(query, hits, llm_client)
                    for hit, reason in zip(hits, reasons, strict=True):
                        hit.reason = reason

                    status.update(label="ぴったりの3銘柄が見つかりました", state="complete", expanded=False)

                st.session_state["last_result"] = SearchResult(ideal_profile=ideal_profile, hits=hits)

            except ValueError as exc:
                st.error(f"設定または入力エラー：{exc}")
            except Exception as exc:
                st.error(
                    "検索処理中にエラーが発生しました。APIキーやネットワーク接続、"
                    f"モデル設定（`.env`）をご確認ください。\n\n詳細：`{exc}`"
                )

    # 検索結果の表示
    result: SearchResult | None = st.session_state.get("last_result")
    if result and result.hits:
        st.markdown(
            '<h2 class="results-heading">今の気分に寄り添う3銘柄</h2>'
            '<div class="results-caption">感覚プロフィールの共鳴度が高い順に選びました。</div>',
            unsafe_allow_html=True,
        )

        for idx, hit in enumerate(result.hits):
            render_sake_card(idx, hit)

        with st.expander("検索の裏側を見る（HyDE 理想プロフィール・類似度スコア）"):
            st.markdown("**HyDE で生成した理想の日本酒プロフィール**")
            st.markdown(
                f'<div class="hyde-box">{html.escape(result.ideal_profile)}</div>',
                unsafe_allow_html=True,
            )
            st.markdown("**上位3銘柄のコサイン類似度スコア**")
            score_rows = [
                {
                    "順位": f"{i + 1}位",
                    "銘柄": hit.sake.get("name", ""),
                    "蔵元": hit.sake.get("brewery", ""),
                    "都道府県": hit.sake.get("area", ""),
                    "コサイン類似度": f"{hit.score:.4f}",
                }
                for i, hit in enumerate(result.hits)
            ]
            st.table(score_rows)

    # フッター
    dataset_count = f"収録銘柄：{len(sakes)} 銘柄" if sakes else "収録銘柄：未生成"
    st.markdown(
        f"""
        <div class="app-footer">
            <span>データ出典：さけのわデータ（Sakenowa）</span>
            <span>{dataset_count}</span>
        </div>
        """,
        unsafe_allow_html=True,
    )


if __name__ == "__main__":
    main()
