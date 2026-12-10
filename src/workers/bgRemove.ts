// 背景透過の純粋関数（Worker とテストの両方から使う）
import type { BgParams } from '../lib/types'

const hex = (h: string) => {
  const n = parseInt(h.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * data: RGBA（直接書き換える）
 * - green: 「Gが R,B より強い量」で判定。白（R≈G≈B）は判定量がほぼ0なので消えない
 * - white / color: 画像の外周から「背景色に近い画素」だけを塗りつぶし式にたどる。
 *   キャラ内部の白（白い犬の毛など）は外周とつながった背景でない限り消えない
 */
export function removeBackground(data: Uint8ClampedArray, w: number, h: number, p: BgParams) {
  if (p.mode === 'none') return
  const alpha = new Float32Array(w * h).fill(1)
  const tol = p.tolerance / 100

  if (p.mode === 'green') {
    // key = G - max(R,B) を 0..255 で。tol が大きいほど弱い緑も消す
    const hi = 120 - tol * 90 // これ以上は完全透明
    const lo = hi * 0.45 // これ以下は不透明
    for (let i = 0, j = 0; j < w * h; i += 4, j++) {
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const key = g - Math.max(r, b)
      if (key <= lo) continue
      alpha[j] = key >= hi ? 0 : 1 - (key - lo) / (hi - lo)
    }
    // 色かぶり除去：緑が R,B を超える分を抑える
    const s = p.spill / 100
    for (let i = 0, j = 0; j < w * h; i += 4, j++) {
      if (alpha[j] === 0) continue
      const r = data[i], g = data[i + 1], b = data[i + 2]
      const m = Math.max(r, b)
      if (g > m) data[i + 1] = g - (g - m) * s
    }
  } else {
    let key: number[]
    if (p.mode === 'white') key = [255, 255, 255]
    else key = hex(p.color)
    const maxD = 8 + tol * 120 // 背景とみなす色距離
    const soft = maxD * 1.6 // ここまでは半透明の縁
    const dist = (j: number) => {
      const i = j * 4
      const dr = data[i] - key[0], dg = data[i + 1] - key[1], db = data[i + 2] - key[2]
      return Math.sqrt(dr * dr + dg * dg + db * db)
    }
    // 外周からの塗りつぶし
    const bg = new Uint8Array(w * h)
    const stack: number[] = []
    const push = (j: number) => {
      if (bg[j]) return
      if (data[j * 4 + 3] < 8 || dist(j) <= maxD) {
        bg[j] = 1
        stack.push(j)
      }
    }
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x) }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1) }
    while (stack.length) {
      const j = stack.pop()!
      const x = j % w, y = (j / w) | 0
      if (x > 0) push(j - 1)
      if (x < w - 1) push(j + 1)
      if (y > 0) push(j - w)
      if (y < h - 1) push(j + w)
    }
    for (let j = 0; j < w * h; j++) if (bg[j]) alpha[j] = 0
    // 背景に接する縁だけ半透明に（内部の白は触らない）
    const s = p.spill / 100
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = y * w + x
      if (bg[j]) continue
      const touches = (x > 0 && bg[j - 1]) || (x < w - 1 && bg[j + 1]) || (y > 0 && bg[j - w]) || (y < h - 1 && bg[j + w])
      if (!touches) continue
      const d = dist(j)
      if (d < soft) {
        const a = Math.max(0.25, (d - maxD) / (soft - maxD))
        alpha[j] = a
        // 背景色の混ざりを除去（アンプレマルチプライ）
        if (s > 0) {
          const i = j * 4
          for (let c = 0; c < 3; c++) {
            const v = (data[i + c] - (1 - a) * key[c]) / a
            data[i + c] = data[i + c] * (1 - s) + Math.max(0, Math.min(255, v)) * s
          }
        }
      }
    }
  }

  // フェザー（アルファのみぼかし、不透明領域を広げない）
  let a = alpha
  const r = Math.round(p.feather)
  if (r > 0) {
    const tmp = new Float32Array(w * h)
    const out = new Float32Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0
      for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++ } }
      tmp[y * w + x] = s / n
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0
      for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { s += tmp[yy * w + x]; n++ } }
      out[y * w + x] = Math.min(a[y * w + x], s / n)
    }
    a = out
  }
  for (let j = 0; j < w * h; j++) data[j * 4 + 3] = Math.round(data[j * 4 + 3] * a[j])
}
