// LINE Creators Market 規格（設定ファイルとして分離。公式ガイドライン変更時はここだけ直す）
// 出典：LINE Creators Market 制作ガイドライン（静止画スタンプ／アニメーションスタンプ）
// ※ 2026-12 時点で公式ページの再確認は未実施。申請前に必ず最新ガイドラインを確認すること。
export const LINE_SPEC = {
  checkedAt: '未確認（申請前に公式ガイドラインで要確認）',
  static: {
    maxWidth: 370,
    maxHeight: 320,
    evenSize: true,
    margin: 10,
    maxBytes: 1024 * 1024,
    format: 'png' as const,
    allowedCounts: [8, 16, 24, 32, 40],
    main: { width: 240, height: 240 },
    tab: { width: 96, height: 74 },
    zipMaxBytes: 60 * 1024 * 1024,
    fileName: (i: number) => `${String(i + 1).padStart(2, '0')}.png`,
  },
  // Phase 3 で利用予定（アニメーションスタンプ）
  animation: {
    maxWidth: 320,
    maxHeight: 270,
    minFrames: 5,
    maxFrames: 20,
    maxSeconds: 4,
    loops: [1, 2, 3, 4],
    maxBytes: 1024 * 1024,
    allowedCounts: [8, 16, 24],
  },
}
