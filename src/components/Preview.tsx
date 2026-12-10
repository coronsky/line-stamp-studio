import { useEffect, useRef } from 'react'

/** ピンチで拡大縮小・2本指で移動・1本指ドラッグで文字移動（onDragText） */
export default function Preview({ canvas, onDragText }: { canvas: HTMLCanvasElement | null; onDragText?: (x: number, y: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const view = useRef({ s: 1, tx: 0, ty: 0 })
  const pts = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d: number; cx: number; cy: number; s: number; tx: number; ty: number } | null>(null)

  useEffect(() => {
    const c = ref.current
    if (!c || !canvas) return
    c.width = canvas.width
    c.height = canvas.height
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.drawImage(canvas, 0, 0)
  }, [canvas])

  const apply = () => {
    const { s, tx, ty } = view.current
    if (ref.current) ref.current.style.transform = `translate(${tx}px,${ty}px) scale(${s})`
  }

  const textPos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    onDragText?.(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)))
  }

  const down = (e: React.PointerEvent) => {
    wrap.current?.setPointerCapture(e.pointerId)
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ...view.current }
    } else if (pts.current.size === 1 && onDragText) textPos(e)
  }
  const move = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pts.current.size >= 2 && pinch.current) {
      const [a, b] = [...pts.current.values()]
      const p = pinch.current
      const s = Math.min(6, Math.max(0.5, p.s * (Math.hypot(a.x - b.x, a.y - b.y) / p.d)))
      view.current = { s, tx: p.tx + (a.x + b.x) / 2 - p.cx, ty: p.ty + (a.y + b.y) / 2 - p.cy }
      apply()
    } else if (pts.current.size === 1 && onDragText) textPos(e)
  }
  const up = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId)
    if (pts.current.size < 2) pinch.current = null
  }
  const wheel = (e: React.WheelEvent) => {
    view.current.s = Math.min(6, Math.max(0.5, view.current.s * (e.deltaY < 0 ? 1.1 : 0.9)))
    apply()
  }

  return (
    <div ref={wrap} className="relative w-full h-full overflow-hidden touch-none flex items-center justify-center"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}
      onDoubleClick={() => { view.current = { s: 1, tx: 0, ty: 0 }; apply() }}>
      <canvas ref={ref} className="checker max-w-full max-h-full rounded-lg shadow origin-center" style={{ aspectRatio: '370/320' }} />
    </div>
  )
}
