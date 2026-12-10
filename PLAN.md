# PLAN — LINE STAMP STUDIO（PWA）

コロン＆ムーン スタンプ制作工房。Windows / Mac / iPhone / iPad / Android で動く PWA。
制作データは端末内（IndexedDB）にだけ保存し、外部へ送信しない。

## 技術構成
React + TypeScript + Vite / Tailwind CSS v4 / Zustand / Dexie.js（IndexedDB）/ JSZip /
Canvas API / Web Worker（背景透過）/ vite-plugin-pwa（Service Worker・Manifest）/
@fontsource（再配布可能な日本語フォント：M PLUS Rounded 1c・Zen Maru Gothic・Dela Gothic One、いずれも SIL OFL）

## フォルダ
- `src/lib/lineSpec.ts` … LINE規格（設定ファイル。公式変更時はここだけ修正）
- `src/lib/db.ts` … Dexie スキーマ（projects / sources / stickers / templates）
- `src/lib/render.ts` … 切り抜き→背景透過(Worker)→余白付き 370×320 配置→文字
- `src/lib/text.ts` … 文字描画（縁取り・二重縁取り・影・縦書き・行間・字間・回転・自動サイズ）
- `src/workers/bgRemove.ts` … 背景透過アルゴリズム（純粋関数）
- `src/lib/exporter.ts` … LINE申請ZIP・バックアップ／復元・保存（共有シート／ダウンロード）
- `src/lib/importer.ts` … 画像・ZIP取り込み、HEIC非対応時の案内
- `src/screens/*` … ホーム／プロジェクト／素材／編集／出力

## フェーズ
- Phase 1：PWA基盤、プロジェクト管理、画像取り込み、画像分割、クロマキー透過、文字編集、PNG出力、ZIP出力 ← **今回**
- Phase 2：AI背景透過（ONNX Runtime Web・WebGPU→WASMフォールバック）、手動マスク（消しゴム・復元ブラシ）、レイヤー、一括加工、チャットプレビュー、自動キャラクター検出（OpenCV.js）
- Phase 3：アニメーション（GIF／PNG連番／スプライト取り込み、タイムライン、オニオンスキン、APNG・GIF出力を Worker で）、規格チェック強化
- Phase 4：販売管理（タイトル・説明文・価格・審査状況・リジェクト理由・URL）、売上CSV・グラフ、制作カレンダー、シリーズ
- Phase 5：任意のクラウド同期（Supabase 等、認証・競合検出・オフライン後同期）。クラウドは必須にしない

## 将来のバックエンド
画像処理は `render.ts` の関数単位で差し替え可能。高負荷処理をサーバーに逃がす場合も、利用者の明示的な許可を得てから送信する。
