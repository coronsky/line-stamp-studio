import { LINE_SPEC } from './lineSpec'
import { db } from './db'
import { drawText, ensureFont } from './text'
import type { BgParams, Sticker, TextLayer } from './types'

// ---- 原本ビットマップのキャッシュ（メモリ節約のため最大4枚）
const cache = new Map<string, ImageBitmap>()
export async function getSourceBitmap(sourceId: string): Promise<ImageBitmap> {
  const hit = cache.get(sourceId)
  if (hit) return hit
  const src = await db.sources.get(sourceId)
  if (!src) throw new Error('原本画像が見つかりません')
  const bmp = await createImageBitmap(src.blob)
  cache.set(sourceId, bmp)
  if (cache.size > 4) {
    const [k, v] = cache.entries().next().value!
    v.close()
    cache.delete(k)
  }
  return bmp
}

// ---- 背景透過 Worker（UIを止めない）
let worker: Worker | null = null
let seq = 0
const pending = new Map<number, { res: (b: ArrayBuffer) => void; rej: (e: Error) => void }>()
function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('../workers/bg.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id)
      if (!p) return
      pending.delete(e.data.id)
      if (e.data.error) p.rej(new Error(e.data.error))
      else p.res(e.data.buf)
    }
  }
  return worker
}
function removeBgAsync(img: ImageData, p: BgParams): Promise<ImageData> {
  if (p.mode === 'none') return Promise.resolve(img)
  const id = ++seq
  const buf = img.data.buffer as ArrayBuffer
  return new Promise((res, rej) => {
    pending.set(id, { res: (b) => res(new ImageData(new Uint8ClampedArray(b), img.width, img.height)), rej })
    getWorker().postMessage({ id, buf, w: img.width, h: img.height, p }, [buf])
  })
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function trimBox(img: ImageData) {
  const { width: w, height: h, data } = img
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] > 8) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w, h }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

/** 切り抜き＋背景透過済みのキャラ画像（文字なし） */
export async function renderCut(st: Sticker): Promise<HTMLCanvasElement> {
  const bmp = await getSourceBitmap(st.sourceId)
  const { x, y, w, h } = st.crop
  const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h))
  const c = makeCanvas(cw, ch)
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bmp, x, y, w, h, 0, 0, cw, ch)
  const img = await removeBgAsync(ctx.getImageData(0, 0, cw, ch), st.bg)
  const b = trimBox(img)
  const out = makeCanvas(b.w, b.h)
  out.getContext('2d')!.putImageData(img, -b.x, -b.y)
  return out
}

/** LINE 提出サイズ（370x320・余白10px）に配置し、文字を重ねる */
export async function renderSticker(st: Sticker, cut?: HTMLCanvasElement, W = LINE_SPEC.static.maxWidth, H = LINE_SPEC.static.maxHeight) {
  const art = cut ?? (await renderCut(st))
  const c = makeCanvas(W, H)
  const ctx = c.getContext('2d')!
  const m = LINE_SPEC.static.margin
  const s = Math.min((W - m * 2) / art.width, (H - m * 2) / art.height)
  const dw = art.width * s, dh = art.height * s
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(art, (W - dw) / 2, (H - dh) / 2, dw, dh)
  if (st.text) {
    await ensureFont(st.text)
    drawText(ctx, st.text, W, H)
  }
  return c
}

/** 任意サイズへ縮小（メイン 240x240 / タブ 96x74）。余白込みで中央配置 */
export function fitTo(src: HTMLCanvasElement, W: number, H: number, margin = 0) {
  const c = makeCanvas(W, H)
  const ctx = c.getContext('2d')!
  const s = Math.min((W - margin * 2) / src.width, (H - margin * 2) / src.height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, (W - src.width * s) / 2, (H - src.height * s) / 2, src.width * s, src.height * s)
  return c
}

export const toPng = (c: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNGの書き出しに失敗しました（メモリ不足の可能性）'))), 'image/png'))

export async function thumbOf(c: HTMLCanvasElement) {
  return toPng(fitTo(c, 185, 160))
}

export type { TextLayer }
