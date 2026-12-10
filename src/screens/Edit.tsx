import { useCallback, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, touchProject, uid } from '../lib/db'
import { friendlyError, useApp } from '../lib/store'
import { renderCut, renderSticker, thumbOf, toPng } from '../lib/render'
import { saveBlob, safeName } from '../lib/exporter'
import { defaultText, FONTS, type BgParams, type Sticker, type TextLayer } from '../lib/types'
import { NeedProject, useProject } from '../components/useProject'
import Preview from '../components/Preview'
import { useObjectUrl } from '../components/useObjectUrl'

type Snap = Pick<Sticker, 'bg' | 'text'>
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v))

function StripItem({ s, i, active, onClick }: { s: Sticker; i: number; active: boolean; onClick: () => void }) {
  const url = useObjectUrl(s.thumb)
  return (
    <button onClick={onClick} className={`relative shrink-0 w-16 h-14 md:w-full md:h-20 rounded-lg border-2 checker overflow-hidden ${active ? 'border-accent' : 'border-line'}`}>
      {url ? <img src={url} alt="" className="w-full h-full object-contain" /> : <span className="text-xs text-sub">…</span>}
      <span className="absolute left-0 top-0 text-[10px] bg-black/50 text-white px-1 rounded-br">{i + 1}</span>
    </button>
  )
}

function Slider({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="flex justify-between label"><span>{label}</span><span>{value}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  )
}

export default function Edit() {
  const project = useProject()
  const { stickerId, setSticker, notify } = useApp()
  const stickers = useLiveQuery(() => (project ? db.stickers.where('projectId').equals(project.id).sortBy('order') : []), [project?.id])
  const templates = useLiveQuery(() => db.templates.toArray(), [])
  const current = stickers?.find((s) => s.id === stickerId) ?? stickers?.[0]

  const [draft, setDraft] = useState<Sticker | null>(null)
  const [panel, setPanel] = useState<'bg' | 'text' | 'order'>('bg')
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null)
  const [busy, setBusy] = useState(false)
  const hist = useRef<{ past: Snap[]; future: Snap[]; last: number }>({ past: [], future: [], last: 0 })
  const cutCache = useRef<{ key: string; cut: HTMLCanvasElement } | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // スタンプ切り替え時に下書きを読み込む
  useEffect(() => {
    if (current && current.id !== draft?.id) {
      setDraft(clone({ ...current, thumb: undefined }))
      hist.current = { past: [], future: [], last: 0 }
    }
    if (!current) setDraft(null)
  }, [current?.id]) // eslint-disable-line

  // 描画（背景透過は Worker、文字だけの変更時は切り抜き結果を再利用）
  useEffect(() => {
    if (!draft) return
    let alive = true
    const key = JSON.stringify([draft.id, draft.crop, draft.bg])
    const t = setTimeout(async () => {
      try {
        let cut = cutCache.current?.key === key ? cutCache.current.cut : null
        if (!cut) {
          cut = await renderCut(draft)
          cutCache.current = { key, cut }
        }
        const c = await renderSticker(draft, cut)
        if (alive) setPreview(c)
      } catch (e) { if (alive) notify(friendlyError(e), 'error') }
    }, 80)
    return () => { alive = false; clearTimeout(t) }
  }, [draft, notify])

  // 保存（少し待ってからまとめて）
  useEffect(() => {
    if (!draft || !preview) return
    clearTimeout(saveTimer.current)
    const d = draft, p = preview
    saveTimer.current = setTimeout(async () => {
      const thumb = await thumbOf(p)
      await db.stickers.update(d.id, { bg: d.bg, text: d.text, thumb, updatedAt: Date.now() })
      if (project) touchProject(project.id)
    }, 400)
  }, [preview]) // eslint-disable-line

  // 一覧にサムネがないものを裏で作る（分割直後）
  useEffect(() => {
    const missing = stickers?.filter((s) => !s.thumb) ?? []
    if (!missing.length) return
    let alive = true
    ;(async () => {
      for (const s of missing) {
        if (!alive) return
        try {
          const c = await renderSticker(s)
          await db.stickers.update(s.id, { thumb: await thumbOf(c) })
        } catch { /* 無視 */ }
      }
    })()
    return () => { alive = false }
  }, [stickers?.map((s) => (s.thumb ? 1 : 0)).join('')]) // eslint-disable-line

  const update = useCallback((patch: Partial<Snap>) => {
    setDraft((d) => {
      if (!d) return d
      const h = hist.current
      const now = Date.now()
      if (now - h.last > 500) { h.past.push(clone({ bg: d.bg, text: d.text })); if (h.past.length > 50) h.past.shift() }
      h.last = now
      h.future = []
      return { ...d, ...patch }
    })
  }, [])
  const undo = () => setDraft((d) => {
    const h = hist.current
    const prev = h.past.pop()
    if (!d || !prev) return d
    h.future.push(clone({ bg: d.bg, text: d.text }))
    h.last = 0
    return { ...d, ...prev }
  })
  const redo = () => setDraft((d) => {
    const h = hist.current
    const next = h.future.pop()
    if (!d || !next) return d
    h.past.push(clone({ bg: d.bg, text: d.text }))
    h.last = 0
    return { ...d, ...next }
  })
  const setBg = (p: Partial<BgParams>) => draft && update({ bg: { ...draft.bg, ...p } })
  const setText = (p: Partial<TextLayer>) => draft?.text && update({ text: { ...draft.text, ...p } })

  const applyAll = async (what: 'bg' | 'textStyle') => {
    if (!draft || !stickers) return
    setBusy(true)
    const now = Date.now()
    for (const s of stickers) {
      if (s.id === draft.id) continue
      if (what === 'bg') await db.stickers.update(s.id, { bg: clone(draft.bg), thumb: undefined, updatedAt: now })
      else if (draft.text) {
        const { text: _t, ...style } = draft.text
        const base = s.text ?? defaultText('')
        await db.stickers.update(s.id, { text: { ...base, ...clone(style), text: base.text }, thumb: undefined, updatedAt: now })
      }
    }
    setBusy(false)
    notify(`${stickers.length - 1}個に適用しました`)
  }

  const move = async (dir: -1 | 1) => {
    if (!stickers || !draft) return
    const i = stickers.findIndex((s) => s.id === draft.id)
    const j = i + dir
    if (j < 0 || j >= stickers.length) return
    await db.stickers.update(stickers[i].id, { order: stickers[j].order })
    await db.stickers.update(stickers[j].id, { order: stickers[i].order })
  }

  if (project === undefined) return null
  if (!project) return <NeedProject />
  if (stickers && !stickers.length) return <div className="p-6 text-center text-sub">「素材」で画像を取り込み、分割するとここで編集できます。</div>
  if (!draft) return null
  const idx = stickers?.findIndex((s) => s.id === draft.id) ?? 0
  const t = draft.text

  return (
    <div className="h-full flex flex-col md:grid md:grid-cols-[110px_1fr_340px] lg:grid-cols-[130px_1fr_380px]">
      {/* スタンプ一覧 */}
      <div className="order-2 md:order-1 flex md:flex-col gap-2 overflow-auto p-2 border-y md:border-y-0 md:border-r border-line bg-card shrink-0">
        {stickers?.map((s, i) => <StripItem key={s.id} s={s} i={i} active={s.id === draft.id} onClick={() => setSticker(s.id)} />)}
      </div>

      {/* プレビュー */}
      <div className="order-1 md:order-2 flex flex-col min-h-0 h-[42vh] md:h-auto">
        <div className="flex items-center gap-2 p-2">
          <span className="font-black text-sm flex-1">{idx + 1} / {stickers?.length}</span>
          <button className="btn btn-ghost min-h-10 px-3" onClick={undo} aria-label="元に戻す">↶</button>
          <button className="btn btn-ghost min-h-10 px-3" onClick={redo} aria-label="やり直す">↷</button>
          <button className="btn btn-ghost min-h-10 px-3 text-xs" onClick={async () => {
            if (!preview) return
            try { await saveBlob(await toPng(preview), `${safeName(project.name)}_${String(idx + 1).padStart(2, '0')}.png`) } catch (e) { notify(friendlyError(e), 'error') }
          }}>PNG</button>
        </div>
        <div className="flex-1 min-h-0 p-2">
          <Preview canvas={preview} onDragText={panel === 'text' && t ? (x, y) => setText({ x, y }) : undefined} />
        </div>
        <p className="text-[11px] text-sub text-center pb-1">2本指で拡大・移動{panel === 'text' && t ? '／1本指で文字を移動' : ''}</p>
      </div>

      {/* 編集パネル（スマホはボトムシート風） */}
      <div className="order-3 flex-1 md:flex-none min-h-0 flex flex-col bg-card border-t md:border-t-0 md:border-l border-line rounded-t-3xl md:rounded-none">
        <div className="grid grid-cols-3 gap-1 p-2">
          {([['bg', '背景透過'], ['text', '文字'], ['order', '並び・管理']] as const).map(([k, l]) => (
            <button key={k} className={`btn min-h-10 text-sm ${panel === k ? '' : 'btn-ghost'}`} onClick={() => setPanel(k)}>{l}</button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-3">
          {panel === 'bg' && (
            <>
              <div className="grid grid-cols-4 gap-1">
                {([['none', 'なし'], ['green', '緑'], ['white', '白'], ['color', '任意色']] as const).map(([m, l]) => (
                  <button key={m} className={`btn min-h-10 text-sm px-1 ${draft.bg.mode === m ? '' : 'btn-ghost'}`} onClick={() => setBg({ mode: m })}>{l}</button>
                ))}
              </div>
              {draft.bg.mode === 'color' && (
                <label className="flex items-center gap-2 text-sm">背景の色<input type="color" value={draft.bg.color} onChange={(e) => setBg({ color: e.target.value })} className="w-14 h-10" /></label>
              )}
              {draft.bg.mode !== 'none' && (
                <>
                  <Slider label="強さ（許容範囲）" value={draft.bg.tolerance} min={0} max={100} onChange={(v) => setBg({ tolerance: v })} />
                  <Slider label="フチのぼかし" value={draft.bg.feather} min={0} max={4} onChange={(v) => setBg({ feather: v })} />
                  <Slider label="色かぶり除去" value={draft.bg.spill} min={0} max={100} onChange={(v) => setBg({ spill: v })} />
                  <p className="text-xs text-sub">白・任意色は「画像の外側からつながっている背景」だけを消すので、キャラの中の白（白い毛など）は残ります。毛が欠ける場合は「強さ」を下げてください。</p>
                </>
              )}
              <button className="btn btn-ghost w-full" disabled={busy} onClick={() => applyAll('bg')}>この背景設定を全スタンプに適用</button>
              <p className="text-xs text-sub">AI背景透過・消しゴム・復元ブラシは Phase 2 で追加予定（未実装）。</p>
            </>
          )}

          {panel === 'text' && (
            <>
              {!t ? (
                <button className="btn w-full" onClick={() => update({ text: defaultText() })}>＋ 文字を入れる</button>
              ) : (
                <>
                  <textarea className="field min-h-20" value={t.text} onChange={(e) => setText({ text: e.target.value })} placeholder="セリフ（改行で複数行）" />
                  <div className="grid grid-cols-2 gap-2">
                    <select className="field" value={t.font} onChange={(e) => { const f = FONTS.find((x) => x.family === e.target.value)!; setText({ font: f.family, weight: f.weights[0] }) }}>
                      {FONTS.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
                    </select>
                    <div className="grid grid-cols-2 gap-1">
                      <button className={`btn min-h-11 text-sm px-1 ${!t.vertical ? '' : 'btn-ghost'}`} onClick={() => setText({ vertical: false })}>横書き</button>
                      <button className={`btn min-h-11 text-sm px-1 ${t.vertical ? '' : 'btn-ghost'}`} onClick={() => setText({ vertical: true, y: 0.5, x: t.x === 0.5 ? 0.8 : t.x })}>縦書き</button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 text-sm items-center">
                    <label className="flex items-center gap-1">文字<input type="color" value={t.color} onChange={(e) => setText({ color: e.target.value })} className="w-10 h-9" /></label>
                    <label className="flex items-center gap-1">縁1<input type="color" value={t.stroke1Color} onChange={(e) => setText({ stroke1Color: e.target.value })} className="w-10 h-9" /></label>
                    <label className="flex items-center gap-1">縁2<input type="color" value={t.stroke2Color} onChange={(e) => setText({ stroke2Color: e.target.value })} className="w-10 h-9" /></label>
                    <label className="flex items-center gap-1"><input type="checkbox" className="w-5 h-5" checked={t.shadow} onChange={(e) => setText({ shadow: e.target.checked })} />影</label>
                    <label className="flex items-center gap-1"><input type="checkbox" className="w-5 h-5" checked={t.autoFit} onChange={(e) => setText({ autoFit: e.target.checked })} />自動サイズ</label>
                  </div>
                  <Slider label="文字サイズ" value={t.size} min={12} max={140} onChange={(v) => setText({ size: v })} />
                  <Slider label="縁取り（内側）" value={t.stroke1Width} min={0} max={20} onChange={(v) => setText({ stroke1Width: v })} />
                  <Slider label="二重縁取り（外側）" value={t.stroke2Width} min={0} max={14} onChange={(v) => setText({ stroke2Width: v })} />
                  <Slider label="行間" value={t.lineHeight} min={0.8} max={2} step={0.05} onChange={(v) => setText({ lineHeight: v })} />
                  <Slider label="文字間隔" value={t.letterSpacing} min={-10} max={30} onChange={(v) => setText({ letterSpacing: v })} />
                  <Slider label="回転" value={t.rotation} min={-45} max={45} onChange={(v) => setText({ rotation: v })} />
                  <div className="grid grid-cols-3 gap-1">
                    {([['上', 0.16], ['中', 0.5], ['下', 0.84]] as const).map(([l, y]) => <button key={l} className="btn btn-ghost min-h-10 text-sm" onClick={() => setText({ x: 0.5, y })}>{l}</button>)}
                  </div>
                  <div className="label pt-2">テンプレート</div>
                  <div className="flex flex-wrap gap-2">
                    {templates?.map((tp) => (
                      <span key={tp.id} className="inline-flex">
                        <button className="btn btn-ghost min-h-9 text-xs rounded-r-none" onClick={() => setText({ ...clone(tp.style) })}>{tp.name}</button>
                        <button className="btn btn-ghost min-h-9 text-xs px-2 rounded-l-none border-l-0" aria-label="削除" onClick={() => db.templates.delete(tp.id)}>×</button>
                      </span>
                    ))}
                    <button className="btn btn-ghost min-h-9 text-xs" onClick={async () => {
                      const name = prompt('テンプレート名', `スタイル${(templates?.length ?? 0) + 1}`)
                      if (!name) return
                      const { text: _a, x: _x, y: _y, ...style } = t
                      await db.templates.add({ id: uid(), name, style: clone(style) })
                    }}>＋ 今のスタイルを保存</button>
                  </div>
                  <button className="btn btn-ghost w-full" disabled={busy} onClick={() => applyAll('textStyle')}>この文字スタイルを全スタンプに一括適用</button>
                  <button className="btn btn-ghost w-full text-red-500" onClick={() => update({ text: null })}>文字を消す</button>
                </>
              )}
            </>
          )}

          {panel === 'order' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-ghost" onClick={() => move(-1)}>← 前へ</button>
                <button className="btn btn-ghost" onClick={() => move(1)}>後ろへ →</button>
              </div>
              <button className="btn btn-ghost w-full" onClick={async () => {
                const id = uid()
                await db.stickers.add({ ...clone({ ...draft, thumb: undefined }), id, order: (stickers?.[stickers.length - 1]?.order ?? 0) + 1, updatedAt: Date.now() })
                setSticker(id)
              }}>このスタンプを複製</button>
              <button className="btn btn-ghost w-full text-red-500" onClick={async () => {
                if (!confirm('このスタンプを削除しますか？（原本画像は残ります）')) return
                await db.stickers.delete(draft.id)
                setSticker(null)
              }}>このスタンプを削除</button>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-ghost text-sm" onClick={() => db.projects.update(project.id, { mainStickerId: draft.id }).then(() => notify('メイン画像に設定しました'))}>メイン画像にする{project.mainStickerId === draft.id ? ' ✓' : ''}</button>
                <button className="btn btn-ghost text-sm" onClick={() => db.projects.update(project.id, { tabStickerId: draft.id }).then(() => notify('タブ画像に設定しました'))}>タブ画像にする{project.tabStickerId === draft.id ? ' ✓' : ''}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
