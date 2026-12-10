// woff2 に対応しない対象ブラウザはないので、重複する .woff を削除して配布サイズを減らす
import { readdirSync, unlinkSync } from 'node:fs'
const dir = new URL('../dist/assets/', import.meta.url)
let n = 0
for (const f of readdirSync(dir)) if (f.endsWith('.woff')) { unlinkSync(new URL(f, dir)); n++ }
console.log(`removed ${n} .woff files`)
