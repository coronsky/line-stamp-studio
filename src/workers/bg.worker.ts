import { removeBackground } from './bgRemove'
import type { BgParams } from '../lib/types'

self.onmessage = (e: MessageEvent<{ id: number; buf: ArrayBuffer; w: number; h: number; p: BgParams }>) => {
  const { id, buf, w, h, p } = e.data
  try {
    const data = new Uint8ClampedArray(buf)
    removeBackground(data, w, h, p)
    ;(self as unknown as Worker).postMessage({ id, buf: data.buffer }, [data.buffer])
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ id, error: String(err) })
  }
}
