import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useApp, type Tab } from './lib/store'
import Home from './screens/Home'
import Projects from './screens/Projects'
import Materials from './screens/Materials'
import Edit from './screens/Edit'
import Output from './screens/Output'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'ホーム', icon: '🏠' },
  { id: 'projects', label: 'プロジェクト', icon: '📁' },
  { id: 'materials', label: '素材', icon: '🖼️' },
  { id: 'edit', label: '編集', icon: '✏️' },
  { id: 'output', label: '出力', icon: '📦' },
]

export default function App() {
  const { tab, setTab, theme, toast } = useApp()
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg)
  }, [theme])

  return (
    <div className="h-full flex flex-col md:flex-row">
      {/* タブレット・PC：左レール */}
      <nav className="hidden md:flex flex-col gap-1 p-2 pt-safe w-24 lg:w-48 border-r border-line bg-card shrink-0">
        <div className="px-2 py-3 text-xs font-black text-accent leading-tight hidden lg:block">LINE STAMP<br />STUDIO</div>
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex flex-col lg:flex-row items-center gap-1 lg:gap-3 rounded-xl px-2 py-3 text-xs lg:text-sm font-extrabold ${tab === t.id ? 'bg-accent text-white' : 'text-sub'}`}>
            <span className="text-2xl lg:text-xl">{t.icon}</span>{t.label}
          </button>
        ))}
      </nav>

      <main className="flex-1 min-h-0 overflow-y-auto pt-safe">
        {needRefresh && (
          <div className="m-3 card p-3 flex items-center gap-3">
            <span className="flex-1 text-sm">新しいバージョンがあります。</span>
            <button className="btn" onClick={() => updateServiceWorker(true)}>更新</button>
          </div>
        )}
        {tab === 'home' && <Home />}
        {tab === 'projects' && <Projects />}
        {tab === 'materials' && <Materials />}
        {tab === 'edit' && <Edit />}
        {tab === 'output' && <Output />}
      </main>

      {/* スマホ：下部ナビ */}
      <nav className="md:hidden grid grid-cols-5 border-t border-line bg-card pb-safe shrink-0">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`flex flex-col items-center py-2 text-[11px] font-extrabold ${tab === t.id ? 'text-accent' : 'text-sub'}`}>
            <span className={`text-2xl leading-8 ${tab === t.id ? '' : 'grayscale opacity-70'}`}>{t.icon}</span>{t.label}
          </button>
        ))}
      </nav>

      {toast && (
        <div className={`fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-6 z-50 max-w-[92vw] px-4 py-3 rounded-2xl shadow-lg text-sm font-extrabold ${toast.kind === 'error' ? 'bg-red-600 text-white' : 'bg-ink text-bg'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}
