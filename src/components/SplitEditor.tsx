import { useRef, useState } from 'react'
import { db, touchProject, uid } from '../lib/db'
import { useApp } from '../lib/store'
import { defaultBg, type Grid, type SourceImage } from '../lib/types'
import { useObjectUrl } from './useObjectUrl'

const PRESETS: [number, number][] = [[1, 1], [2, 2], [3, 2], [4, 2], [4, 3]]
const even = (n: number) => Array.from({ length: n - 1 }, (_, i) => (i + 1) / n)

export default function SplitEditor({ src }: { src: SourceImage }) {
  const { notify, setTab, setSticker } = useApp()
  const url = useObjectUrl(src.blob)
  const [grid, setGrid] = useState<Grid>(src.grid)
  const [bgGreen, setBgGreen] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ axis: 'x' | 'y'; i: number } | null>(null)

  const save = (g: Grid) => { setGrid(g); db.sources.update(src.id, { grid: g }) }
  const setCR = (c: number, r: number) => save({ xs: even(c), ys: even(r) })

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !box.current) return
    const r = box.current.getBoundingClientRect()
    const arr = [...(d.axis === 'x' ? grid.xs : grid.ys)]
    const v = d.axis === 'x' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height
    const lo = (arr[d.i - 1] ?? 0) + 0.02, hi = (arr[d.i + 1] ?? 1) - 0.02
    arr[d.i] = Math.min(hi, Math.max(lo, v))
    setGrid(d.axis === 'x' ? { ...grid, xs: arr } : { ...grid, ys: arr })
  }
  const onUp = () => { if (drag.current) { drag.current = null; db.sources.update(src.id, { grid }) } }

  const split = async () => {
    const xs = [0, ...grid.xs, 1], ys = [0, ...grid.ys, 1]
    const existing = await db.stickers.where('projectId').equals(src.projectId).count()
    const cells = (xs.length - 1) * (ys.length - 1)
    if (existing + cells > 40) {
      if (!confirm(`スタンプが${existing + cells}個になります（LINEの上限は40個）。続けますか？`)) return
    }
    let order = existing
    let first = ''
    const now = Date.now()
    const bg = defaultBg()
    if (bgGreen) bg.mode = 'green'
    for (let r = 0; r < ys.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) {
      const id = uid()
      if (!first) first = id
      await db.stickers.add({
        id, projectId: src.projectId, sourceId: src.id, order: order++,
        crop: { x: xs[c] * src.width, y: ys[r] * src.height, w: (xs[c + 1] - xs[c]) * src.width, h: (ys[r + 1] - ys[r]) * src.height },
        bg: { ...bg }, text: null, updatedAt: now,
      })
    }
    await touchProject(src.projectId)
    notify(`${cells}個のスタンプを追加しました`)
    setSticker(first)
    setTab('edit')
  }

  const cols = grid.xs.length + 1, rows = grid.ys.length + 1
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(([c, r]) => (
          <button key={`${c}${r}`} className={`btn min-h-10 px-3 text-sm ${cols === c && rows === r ? '' : 'btn-ghost'}`} onClick={() => setCR(c, r)}>
            {c === 1 ? '分割なし' : `${c}×${r}`}
          </button>
        ))}
        <label className="flex items-center gap-1 text-sm">横<input type="number" min={1} max={10} value={cols} className="field w-16 min-h-10" onChange={(e) => setCR(Math.max(1, Math.min(10, +e.target.value || 1)), rows)} /></label>
        <label className="flex items-center gap-1 text-sm">縦<input type="number" min={1} max={10} value={rows} className="field w-16 min-h-10" onChange={(e) => setCR(cols, Math.max(1, Math.min(10, +e.target.value || 1)))} /></label>
      </div>
      <p className="text-xs text-sub">線を指でドラッグして位置を調整できます。原本は変更されません。</p>
      <div className="flex justify-center">
        <div ref={box} className="relative touch-none select-none max-w-full" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {url && <img src={url} alt="" draggable={false} className="block max-h-[60vh] max-w-full checker" />}
          {grid.xs.map((x, i) => (
            <div key={'x' + i} className="absolute top-0 bottom-0 -ml-[14px] w-7 cursor-ew-resize flex justify-center"
              style={{ left: `${x * 100}%` }}
              onPointerDown={(e) => { box.current?.setPointerCapture(e.pointerId); drag.current = { axis: 'x', i } }}>
              <div className="w-[3px] h-full bg-accent shadow-[0_0_0_1px_white]" />
            </div>
          ))}
          {grid.ys.map((y, i) => (
            <div key={'y' + i} className="absolute left-0 right-0 -mt-[14px] h-7 cursor-ns-resize flex items-center"
              style={{ top: `${y * 100}%` }}
              onPointerDown={(e) => { box.current?.setPointerCapture(e.pointerId); drag.current = { axis: 'y', i } }}>
              <div className="h-[3px] w-full bg-accent shadow-[0_0_0_1px_white]" />
            </div>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-5 h-5 accent-[var(--accent)]" checked={bgGreen} onChange={(e) => setBgGreen(e.target.checked)} />緑背景を自動で透過する（あとで変更可）</label>
      <button className="btn w-full" onClick={split}>✂️ {cols * rows}個に分割してスタンプに追加</button>
    </div>
  )
}
