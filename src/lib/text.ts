import type { TextLayer } from './types'

const ROTATE_IN_VERTICAL = new Set(['ー', '～', '〜', '…', '―', '-', '－', '→', '←', '(', ')', '（', '）', '「', '」', '『', '』', '=', '＝'])
const SMALL_KANA = new Set([...'ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ、。'])

export const fontString = (t: TextLayer, size = t.size) => `${t.weight} ${size}px "${t.font}", "Hiragino Maru Gothic ProN", "Yu Gothic", sans-serif`

/** フォント読み込みを待つ（書き出し前に必ず呼ぶ） */
export async function ensureFont(t: TextLayer) {
  try {
    await document.fonts.load(fontString(t, 40), t.text || 'あ')
  } catch { /* 読めなくても代替フォントで続行 */ }
}

interface Glyph { ch: string; x: number; y: number; rot: boolean; small: boolean }

function layout(ctx: CanvasRenderingContext2D, t: TextLayer, size: number) {
  ctx.font = fontString(t, size)
  const lines = t.text.split('\n')
  const glyphs: Glyph[] = []
  const lh = size * t.lineHeight
  let w = 0, h = 0
  if (!t.vertical) {
    const widths = lines.map((l) => [...l].reduce((s, c) => s + ctx.measureText(c).width + t.letterSpacing, 0) - (l.length ? t.letterSpacing : 0))
    w = Math.max(0, ...widths)
    h = lh * lines.length
    lines.forEach((l, li) => {
      let x = -widths[li] / 2
      const y = -h / 2 + lh * li + lh / 2
      for (const c of l) {
        const cw = ctx.measureText(c).width
        glyphs.push({ ch: c, x: x + cw / 2, y, rot: false, small: false })
        x += cw + t.letterSpacing
      }
    })
  } else {
    const step = size + t.letterSpacing
    const heights = lines.map((l) => [...l].length * step - (l.length ? t.letterSpacing : 0))
    h = Math.max(0, ...heights)
    w = lh * lines.length
    lines.forEach((l, li) => {
      const x = w / 2 - lh * li - lh / 2 // 右から左へ
      let y = -h / 2 + size / 2
      for (const c of l) {
        const small = SMALL_KANA.has(c)
        const punct = c === '、' || c === '。'
        const off = punct ? 0.55 : small ? 0.1 : 0
        glyphs.push({ ch: c, x: x + size * off, y: y - size * off, rot: ROTATE_IN_VERTICAL.has(c), small })
        y += step
      }
    })
  }
  return { glyphs, w, h }
}

/** キャンバスに文字を描画。maxW/maxH は自動サイズ調整の上限 */
export function drawText(ctx: CanvasRenderingContext2D, t: TextLayer, W: number, H: number) {
  if (!t.text.trim()) return
  let size = t.size
  const pad = (t.stroke1Width + t.stroke2Width) * 2
  let L = layout(ctx, t, size)
  if (t.autoFit) {
    const maxW = W - 20 - pad, maxH = H - 20 - pad
    while (size > 10 && (L.w > maxW || L.h > maxH)) {
      size -= 2
      L = layout(ctx, t, size)
    }
  }
  // はみ出さないよう中心位置を補正（余白10px）
  const half = (v: number) => v / 2 + pad / 2 + 10
  const clamp = (v: number, h: number, max: number) => (h * 2 >= max ? max / 2 : Math.min(max - h, Math.max(h, v)))
  const cx = clamp(t.x * W, half(L.w), W), cy = clamp(t.y * H, half(L.h), H)
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((t.rotation * Math.PI) / 180)
  ctx.font = fontString(t, size)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  const each = (fn: (g: Glyph) => void) => {
    for (const g of L.glyphs) {
      ctx.save()
      ctx.translate(g.x, g.y)
      if (g.rot) ctx.rotate(Math.PI / 2)
      fn(g)
      ctx.restore()
    }
  }
  const s1 = t.stroke1Width, s2 = t.stroke2Width
  if (t.shadow) {
    ctx.save()
    ctx.translate(size * 0.06, size * 0.08)
    ctx.fillStyle = ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = (s1 + s2) * 2
    each((g) => { if (ctx.lineWidth > 0) ctx.strokeText(g.ch, 0, 0); ctx.fillText(g.ch, 0, 0) })
    ctx.restore()
  }
  if (s2 > 0) { ctx.strokeStyle = t.stroke2Color; ctx.lineWidth = (s1 + s2) * 2; each((g) => ctx.strokeText(g.ch, 0, 0)) }
  if (s1 > 0) { ctx.strokeStyle = t.stroke1Color; ctx.lineWidth = s1 * 2; each((g) => ctx.strokeText(g.ch, 0, 0)) }
  ctx.fillStyle = t.color
  each((g) => ctx.fillText(g.ch, 0, 0))
  ctx.restore()
}
