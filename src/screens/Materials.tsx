import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, touchProject } from '../lib/db'
import { importFiles } from '../lib/importer'
import { friendlyError, useApp } from '../lib/store'
import { NeedProject, useProject } from '../components/useProject'
import SplitEditor from '../components/SplitEditor'
import { useObjectUrl } from '../components/useObjectUrl'
import type { SourceImage } from '../lib/types'

function Thumb({ s, active, onClick }: { s: SourceImage; active: boolean; onClick: () => void }) {
  const url = useObjectUrl(s.blob)
  return (
    <button onClick={onClick} className={`shrink-0 w-24 h-24 rounded-xl overflow-hidden border-2 checker ${active ? 'border-accent' : 'border-line'}`}>
      {url && <img src={url} alt={s.name} className="w-full h-full object-contain" />}
    </button>
  )
}

export default function Materials() {
  const project = useProject()
  const { sourceId, setSource, notify } = useApp()
  const fileRef = useRef<HTMLInputElement>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const sources = useLiveQuery(() => (project ? db.sources.where('projectId').equals(project.id).sortBy('createdAt') : []), [project?.id])
  const current = sources?.find((s) => s.id === sourceId) ?? sources?.[sources.length - 1]

  const run = async (files: File[] | FileList) => {
    if (!project || !files.length) return
    setBusy(true)
    try {
      const r = await importFiles(project.id, files)
      notify(r.failed.length ? `${r.added}枚追加／読めなかった：${r.failed.join('、')}` : `${r.added}枚追加しました`, r.failed.length ? 'error' : 'info')
      setSource(null)
    } catch (e) { notify(friendlyError(e), 'error') }
    setBusy(false)
  }

  // クリップボード貼り付け（PC・対応ブラウザ）
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.length) run(files)
    }
    addEventListener('paste', onPaste)
    return () => removeEventListener('paste', onPaste)
  })

  if (project === undefined) return null
  if (!project) return <NeedProject />

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4"
      onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); run(e.dataTransfer.files) }}>
      <h2 className="text-xl font-black pt-2">素材 <span className="text-sm text-sub">{project.name}</span></h2>

      <div className={`card p-4 space-y-3 ${over ? 'ring-4 ring-accent' : ''}`}>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn" disabled={busy} onClick={() => fileRef.current?.click()}>🖼️ 写真・ファイル</button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => camRef.current?.click()}>📷 カメラ</button>
        </div>
        <p className="text-xs text-sub">複数選択・ZIP（中の画像を順番に取り込み）に対応。PCはドラッグ＆ドロップや貼り付け（Ctrl+V）も可。PNGの透明はそのまま保持します。</p>
        <input ref={fileRef} type="file" multiple accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.heic,.heif,.zip,application/zip" hidden
          onChange={(e) => { const f = e.target.files; if (f) run(Array.from(f)); e.target.value = '' }} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden
          onChange={(e) => { const f = e.target.files; if (f) run(Array.from(f)); e.target.value = '' }} />
        {busy && <p className="text-sm">取り込み中…</p>}
      </div>

      {!!sources?.length && (
        <div className="md:grid md:grid-cols-[220px_1fr] md:gap-4 space-y-4 md:space-y-0">
          <div className="card p-3">
            <div className="label mb-2">原本画像（{sources.length}）</div>
            <div className="flex md:flex-wrap gap-2 overflow-x-auto pb-1">
              {sources.map((s) => <Thumb key={s.id} s={s} active={s.id === current?.id} onClick={() => setSource(s.id)} />)}
            </div>
          </div>
          {current && (
            <div className="card p-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 text-sm font-black truncate">{current.name} <span className="text-sub font-normal">{current.width}×{current.height}</span></div>
                <button className="btn btn-ghost min-h-9 px-3 text-xs" onClick={async () => {
                  const n = await db.stickers.where('sourceId').equals(current.id).count()
                  if (!confirm(n ? `この原本から作ったスタンプ${n}個も削除されます。よろしいですか？` : 'この原本を削除しますか？')) return
                  await db.stickers.where('sourceId').equals(current.id).delete()
                  await db.sources.delete(current.id)
                  await touchProject(project.id)
                  setSource(null)
                }}>削除</button>
              </div>
              <SplitEditor key={current.id} src={current} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
