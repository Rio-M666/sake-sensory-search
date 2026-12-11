# SHIZUKU — 日本酒 感覚検索アプリ（v0）

> 専門用語や銘柄名を知らなくても、今の気分や味わいのイメージから「しっくりくる一杯」に出会える日本酒感覚検索アプリ。

![感覚の調合画面（蛇の目水盤）](docs/screenshots/compose.png)

![検索結果（テイスティングノート・実物ボトル写真・フレーバー6軸）](docs/screenshots/results.png)

## 特徴

- **蛇の目水盤インターフェース**: 気分・味の方向性・余韻/質感の言葉を選ぶたびに、白磁の盃に和色の波紋が広がり感覚が調合されます。自由記述のみの検索にも対応。
- **HyDE × コサイン類似度検索**: 選択条件と自由記述から LLM が「理想の日本酒プロフィール」を言語化し、`intfloat/multilingual-e5-small` の L2 正規化ベクトル（72銘柄・48地域・全6軸カバー）とコサイン類似度で上位3銘柄を抽出します。
- **納得感のある推薦理由 & 実物ボトル写真**: 選ばれた3銘柄それぞれについて、今の気分に寄り添う理由・味わい要約・似合うひととき・比喩・フレーバー6軸レーダーチャートを表示。Yahoo!ショッピング / 楽天市場公式 API 経由で実物のボトル写真・参考価格・商品リンクも表示します。
- **検証用ドロワー（検索の裏側）**: HyDE で生成した理想プロフィールと上位3銘柄のコサイン類似度スコアをいつでも確認できます。

## 技術スタック

| レイヤー | 採用技術 |
| --- | --- |
| Frontend | TypeScript, React 19, Vite, Lucide React |
| Backend API | FastAPI (Python 3.11+), NumPy |
| LLM | OpenAI 互換 API（`openai` SDK / DeepSeek・Kimi 等を `.env` で切替） |
| Embedding | `intfloat/multilingual-e5-small`（ローカル `sentence-transformers` / Hugging Face Inference API / OpenAI Embedding API を切替可能） |
| Data | さけのわデータ API（72銘柄）、Yahoo!ショッピング API / 楽天市場 API（ボトル画像） |

## ディレクトリ構成

```text
sake-sensory-search/
├── api/
│   ├── index.py            # Vercel Serverless Function エントリポイント
│   └── main.py             # FastAPI バックエンド
├── frontend/               # TypeScript + React (Vite) UI
│   └── src/
│       ├── components/
│       │   ├── SakeVessel.tsx     # 蛇の目水盤（波紋・和色調合）
│       │   ├── TastingResults.tsx # 3銘柄テイスティングノート＋実物ボトル枠
│       │   └── FlavorRadar.tsx    # フレーバー6軸SVGレーダー
│       ├── App.tsx
│       ├── types.ts
│       └── styles.css
├── src/
│   ├── config.py           # 環境変数・パス設定
│   ├── llm.py              # OpenAI互換 LLM ラッパー
│   ├── embedder.py         # Embedding ラッパー (local / huggingface / openai)
│   ├── search.py           # HyDE・コサイン類似度・Top-K・推薦理由生成
│   └── sake_image.py       # Yahoo!ショッピング / 楽天市場 ボトル画像取得＋キャッシュ
├── scripts/
│   ├── 0_fetch.py          # さけのわAPI取得・バランス抽出
│   ├── 1_enrich.py         # LLM による感覚プロフィール生成（途中再開・並列対応）
│   └── 2_embed.py          # L2正規化 Embedding 生成
├── data/
│   ├── sake_enriched.json  # 72銘柄の感覚プロフィール
│   └── embeddings.npy      # (72, 384) L2正規化済みベクトル
├── tests/
│   └── test_search.py      # ユニットテスト（17件）
├── docs/
│   ├── requirements.md
│   └── screenshots/
├── app.py                  # Streamlit 版プロトタイプ
├── vercel.json             # Vercel デプロイ設定
├── requirements.txt        # 本番・API用軽量依存
└── requirements-local.txt  # ローカル開発・オフラインパイプライン用依存
```

## ローカル起動方法

```bash
# 1. Python 仮想環境作成 & 依存インストール
python3.11 -m venv .venv
.venv/bin/pip install -r requirements-local.txt

# 2. 環境変数を設定
cp .env.example .env
# .env に LLM_BASE_URL / LLM_API_KEY / LLM_MODEL（および任意で YAHOO_CLIENT_ID 等）を設定

# 3. バックエンド起動
.venv/bin/uvicorn api.main:app --host 127.0.0.1 --port 8000

# 4. フロントエンド起動（別ターミナル）
cd frontend
npm install
npm run dev
```

ブラウザで `http://127.0.0.1:5173/` を開きます。

## オフラインデータ再構築パイプライン

```bash
.venv/bin/python scripts/0_fetch.py --limit 72
.venv/bin/python scripts/1_enrich.py --workers 6
.venv/bin/python scripts/2_embed.py
```

## テスト

```bash
.venv/bin/pytest tests/test_search.py -v
```

## Vercel デプロイ時の環境変数

Vercel 単体でフロントエンド＋FastAPI を動かす場合は、PyTorch を省くため `EMBEDDING_PROVIDER=huggingface`（または `openai`）を指定します。

| 環境変数 | 説明 |
| --- | --- |
| `LLM_BASE_URL` | OpenAI 互換 LLM エンドポイント |
| `LLM_API_KEY` | LLM API キー |
| `LLM_MODEL` | 使用するモデル名（例: `deepseek-ai/deepseek-v4.1-flash-1017`） |
| `EMBEDDING_PROVIDER` | `huggingface`（推奨・無料）または `openai` |
| `HF_TOKEN` | Hugging Face Inference API トークン（`EMBEDDING_PROVIDER=huggingface` 時） |
| `YAHOO_CLIENT_ID` | Yahoo!ショッピング API Client ID（ボトル画像表示用・任意） |

## クレジット・データ出典

- 日本酒データ：[さけのわデータ](https://sakenowa.com/)
- 商品画像・リンク：Web Services by Yahoo! JAPAN / Supported by Rakuten Developers
