# LINE STAMP STUDIO
コロン＆ムーン スタンプ制作工房（PWA）

## 開発（Windows / Claude Code）
```
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ を HTTPS で公開（GitHub Pages など）
npm run preview
```
進捗は PROGRESS.md、方針は DECISIONS.md、全体計画は PLAN.md。

## 公開（GitHub Pages・HTTPS）
1. GitHub に新しいリポジトリ（例：line-stamp-studio）を作り、このフォルダを push
2. リポジトリの Settings → Pages → Source を「GitHub Actions」に
3. main に push するたび自動でビルド・公開されます
