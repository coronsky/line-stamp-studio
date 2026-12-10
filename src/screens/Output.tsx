import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { buildLineZip, saveBlob, type CheckItem } from '../lib/exporter'
import { LINE_SPEC } from '../lib/lineSpec'
import { friendlyError, useApp } from '../lib/store'
import { NeedProject, useProject } from '../components/useProject'

export default function Output() {
  const project = useProject()
  const notify = useApp((s) => s.notify)
  const count = useLiveQuery(() => (project ? db.stickers.where('projectId').equals(project.id).count() : 0), [project?.id])
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const [result, setResult] = useState<{ blob: Blob; fileName: string; checks: CheckItem[] } | null>(null)

  if (project === undefined) return null
  if (!project) return <NeedProject />
  const S = LINE_SPEC.static
  const okCount = S.allowedCounts.includes(count ?? 0)

  return (
    <div className="p-4 max-w-3xl mx-auto space-y-4">
      <h2 className="text-xl font-black pt-2">出力 <span className="text-sm text-sub">{project.name}</span></h2>

      <div className="card p-4 space-y-2 text-sm">
        <div className="label">LINE申請用ZIP（静止画スタンプ）</div>
        <div className={okCount ? '' : 'text-red-500 font-extrabold'}>スタンプ数：{count}個（{S.allowedCounts.join('・')}個のいずれか）</div>
        <ul className="text-sub list-disc pl-5">
          <li>各画像 {S.maxWidth}×{S.maxHeight}px・PNG・透過・余白{S.margin}px・1MB以下</li>
          <li>main.png（{S.main.width}×{S.main.height}）と tab.png（{S.tab.width}×{S.tab.height}）を自動作成（編集の「並び・管理」で元画像を選べます）</li>
          <li>ファイル名 01.png〜</li>
        </ul>
        <p className="text-xs text-sub">規格値：{LINE_SPEC.checkedAt}</p>
        <button className="btn w-full" disabled={!!progress || !count} onClick={async () => {
          setResult(null)
          try {
            setProgress([0, count ?? 0])
            const r = await buildLineZip(project.id, (d, t) => setProgress([d, t]))
            setResult(r)
          } catch (e) { notify(friendlyError(e), 'error') }
          setProgress(null)
        }}>{progress ? `作成中… ${progress[0]} / ${progress[1]}` : '📦 ZIPを作成する'}</button>
        {progress && <div className="h-3 rounded-full bg-line overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${(progress[0] / Math.max(1, progress[1])) * 100}%` }} /></div>}
      </div>

      {result && (
        <div className="card p-4 space-y-2 text-sm">
          <div className="label">チェック結果</div>
          {result.checks.map((c, i) => (
            <div key={i} className={c.ok ? '' : 'text-red-500 font-extrabold'}>{c.ok ? '✅' : '⚠️'} {c.label}{c.detail ? `：${c.detail}` : ''}</div>
          ))}
          <button className="btn w-full" onClick={async () => {
            try { await saveBlob(result.blob, result.fileName) } catch (e) { notify(friendlyError(e), 'error') }
          }}>💾 {result.fileName} を保存</button>
          <p className="text-xs text-sub">iPhone／iPad：共有シートで「"ファイル"に保存」を選択。Android／PC：ダウンロードフォルダに保存されます。</p>
        </div>
      )}
    </div>
  )
}
