import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, deleteProject, uid } from '../lib/db'
import { friendlyError, useApp } from '../lib/store'
import { backupProject, restoreProject, saveBlob } from '../lib/exporter'

export default function Projects() {
  const { projectId, setProject, setTab, notify } = useApp()
  const [name, setName] = useState('')
  const restoreRef = useRef<HTMLInputElement>(null)
  const projects = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray(), [])
  const counts = useLiveQuery(async () => {
    const all = await db.stickers.toArray()
    const m: Record<string, number> = {}
    for (const s of all) m[s.projectId] = (m[s.projectId] ?? 0) + 1
    return m
  }, [])

  const create = async () => {
    const id = uid()
    const now = Date.now()
    await db.projects.add({ id, name: name.trim() || `スタンプ ${new Date().toLocaleDateString('ja-JP')}`, title: '', description: '', createdAt: now, updatedAt: now })
    setName('')
    setProject(id)
    setTab('materials')
  }

  return (
    <div className="p-4 max-w-3xl mx-auto space-y-4">
      <h2 className="text-xl font-black pt-2">プロジェクト</h2>
      <div className="card p-4 space-y-2">
        <div className="label">新しく作る</div>
        <div className="flex gap-2">
          <input className="field" placeholder="例：コロン＆ムーン 日常" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn shrink-0" onClick={create}>作成</button>
        </div>
      </div>

      <div className="space-y-2">
        {projects?.length === 0 && <p className="text-sub text-sm">まだありません。</p>}
        {projects?.map((p) => (
          <div key={p.id} className={`card p-3 flex items-center gap-2 ${p.id === projectId ? 'ring-2 ring-accent' : ''}`}>
            <button className="flex-1 text-left min-h-12" onClick={() => { setProject(p.id); setTab('materials') }}>
              <div className="font-black">{p.name}</div>
              <div className="text-xs text-sub">スタンプ {counts?.[p.id] ?? 0}個・更新 {new Date(p.updatedAt).toLocaleString('ja-JP')}</div>
            </button>
            <button className="btn btn-ghost px-3" aria-label="名前変更" onClick={async () => {
              const n = prompt('プロジェクト名', p.name)
              if (n) await db.projects.update(p.id, { name: n, updatedAt: Date.now() })
            }}>✎</button>
            <button className="btn btn-ghost px-3" aria-label="バックアップ" onClick={async () => {
              try {
                notify('バックアップを作成中…')
                const { blob, fileName } = await backupProject(p.id)
                await saveBlob(blob, fileName)
              } catch (e) { notify(friendlyError(e), 'error') }
            }}>💾</button>
            <button className="btn btn-ghost px-3" aria-label="削除" onClick={async () => {
              if (!confirm(`「${p.name}」を削除します。元に戻せません。先にバックアップしましたか？`)) return
              await deleteProject(p.id)
              if (p.id === projectId) setProject(null)
            }}>🗑</button>
          </div>
        ))}
      </div>

      <div className="card p-4 space-y-2 text-sm">
        <div className="label">バックアップ・別端末への移行</div>
        <p className="text-sub">💾 でプロジェクト全体（原本画像・分割・文字設定）を1つのZIPに保存できます。別の端末でここから復元すると、そのまま続きを作れます。</p>
        <button className="btn btn-ghost w-full" onClick={() => restoreRef.current?.click()}>バックアップから復元</button>
        <input ref={restoreRef} type="file" accept=".zip,application/zip" hidden onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            const id = await restoreProject(f)
            setProject(id)
            notify('復元しました')
          } catch (err) { notify(friendlyError(err), 'error') }
        }} />
      </div>
    </div>
  )
}
