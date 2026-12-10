import { create } from 'zustand'

export type Tab = 'home' | 'projects' | 'materials' | 'edit' | 'output'
export type Theme = 'natural' | 'retro' | 'neon' | 'dark'

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* noop */ } },
}

interface State {
  tab: Tab
  projectId: string | null
  sourceId: string | null
  stickerId: string | null
  theme: Theme
  toast: { msg: string; kind: 'info' | 'error' } | null
  setTab: (t: Tab) => void
  setProject: (id: string | null) => void
  setSource: (id: string | null) => void
  setSticker: (id: string | null) => void
  setTheme: (t: Theme) => void
  notify: (msg: string, kind?: 'info' | 'error') => void
}

let toastTimer: ReturnType<typeof setTimeout> | undefined

export const useApp = create<State>((set) => ({
  tab: 'home',
  projectId: ls.get('lss.project'),
  sourceId: null,
  stickerId: null,
  theme: (ls.get('lss.theme') as Theme) || 'natural',
  toast: null,
  setTab: (tab) => set({ tab }),
  setProject: (projectId) => {
    ls.set('lss.project', projectId ?? '')
    set({ projectId, sourceId: null, stickerId: null })
  },
  setSource: (sourceId) => set({ sourceId }),
  setSticker: (stickerId) => set({ stickerId }),
  setTheme: (theme) => {
    ls.set('lss.theme', theme)
    set({ theme })
  },
  notify: (msg, kind = 'info') => {
    clearTimeout(toastTimer)
    set({ toast: { msg, kind } })
    toastTimer = setTimeout(() => set({ toast: null }), kind === 'error' ? 6000 : 2600)
  },
}))

/** メモリ不足などの例外を利用者向けの文に */
export function friendlyError(e: unknown) {
  const m = String((e as Error)?.message ?? e)
  if (/memory|allocation|RangeError|out of/i.test(m)) return 'メモリが足りません。他のアプリを閉じるか、画像を小さく／枚数を分けてお試しください。'
  if (/QuotaExceeded|quota/i.test(m)) return '端末の保存容量が足りません。不要なプロジェクトを削除するか、バックアップ後に整理してください。'
  return m
}
