import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { useApp } from '../lib/store'

export function useProject() {
  const projectId = useApp((s) => s.projectId)
  return useLiveQuery(async () => (projectId ? (await db.projects.get(projectId)) ?? null : null), [projectId])
}

export function NeedProject() {
  const setTab = useApp((s) => s.setTab)
  return (
    <div className="p-6 text-center">
      <p className="mb-4 text-sub">先にプロジェクトを選んでください。</p>
      <button className="btn" onClick={() => setTab('projects')}>プロジェクトへ</button>
    </div>
  )
}
