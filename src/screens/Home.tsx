import { useEffect, useState } from 'react'
import { useApp, type Theme } from '../lib/store'
import { useProject } from '../components/useProject'

const THEMES: { id: Theme; label: string }[] = [
  { id: 'natural', label: 'ナチュラル' },
  { id: 'retro', label: 'レトロ' },
  { id: 'neon', label: 'ネオン' },
  { id: 'dark', label: 'ダーク' },
]

export default function Home() {
  const { theme, setTheme, setTab, notify } = useApp()
  const project = useProject()
  const [online, setOnline] = useState(navigator.onLine)
  const [usage, setUsage] = useState<string>('—')
  const [persisted, setPersisted] = useState<boolean | null>(null)

  useEffect(() => {
    const on = () => setOnline(navigator.onLine)
    addEventListener('online', on)
    addEventListener('offline', on)
    navigator.storage?.estimate?.().then((e) => setUsage(`${((e.usage ?? 0) / 1048576).toFixed(1)}MB 使用 / 目安 ${((e.quota ?? 0) / 1048576 / 1024).toFixed(1)}GB`))
    navigator.storage?.persisted?.().then(setPersisted)
    return () => { removeEventListener('online', on); removeEventListener('offline', on) }
  }, [])

  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone

  return (
    <div className="p-4 max-w-3xl mx-auto space-y-4">
      <header className="pt-4 pb-2">
        <div className="text-3xl">🐾</div>
        <h1 className="text-2xl font-black tracking-wide">LINE STAMP STUDIO</h1>
        <p className="text-sub text-sm">コロン＆ムーン スタンプ制作工房</p>
      </header>

      <section className="card p-4 space-y-3">
        <div className="label">いまのプロジェクト</div>
        {project ? (
          <>
            <div className="text-lg font-black">{project.name}</div>
            <div className="grid grid-cols-3 gap-2">
              <button className="btn" onClick={() => setTab('materials')}>素材</button>
              <button className="btn" onClick={() => setTab('edit')}>編集</button>
              <button className="btn" onClick={() => setTab('output')}>出力</button>
            </div>
          </>
        ) : (
          <button className="btn w-full" onClick={() => setTab('projects')}>＋ プロジェクトを作る</button>
        )}
      </section>

      <section className="card p-4 space-y-2">
        <div className="label">テーマ</div>
        <div className="grid grid-cols-4 gap-2">
          {THEMES.map((t) => (
            <button key={t.id} onClick={() => setTheme(t.id)} className={`btn ${theme === t.id ? '' : 'btn-ghost'} text-sm px-1`}>{t.label}</button>
          ))}
        </div>
      </section>

      <section className="card p-4 space-y-2 text-sm">
        <div className="label">端末の状態</div>
        <div>通信：{online ? '🟢 オンライン' : '⚪ オフライン（保存済みの機能で作業できます）'}</div>
        <div>保存容量：{usage}</div>
        <div className="flex items-center gap-2 flex-wrap">
          <span>データ保護：{persisted ? '🟢 自動削除されにくい設定' : '🟡 ブラウザが容量不足時に削除する可能性あり'}</span>
          {!persisted && (
            <button className="btn btn-ghost min-h-9 text-xs" onClick={async () => {
              const ok = await navigator.storage?.persist?.()
              setPersisted(!!ok)
              notify(ok ? '保護を有効にしました' : 'この環境では保護を有効にできませんでした。バックアップを定期的に取ってください')
            }}>保護をお願いする</button>
          )}
        </div>
        <p className="text-sub">制作データはこの端末の中だけに保存され、外部には送信しません。ブラウザのデータ削除で消えるため、プロジェクト画面から定期的にバックアップしてください。</p>
      </section>

      <section className="card p-4 space-y-2 text-sm">
        <div className="label">通信が必要なこと</div>
        <ul className="list-disc pl-5 space-y-1 text-sub">
          <li>初回の読み込み（以降はオフラインで起動できます）</li>
          <li>日本語フォント：初めて使う文字のときだけ取得し、以降は端末に保存</li>
          <li>アプリ更新の確認</li>
          <li>AI背景透過モデルの取得（Phase 2 で追加予定・未実装）</li>
        </ul>
      </section>

      {!standalone && (
        <section className="card p-4 text-sm space-y-1">
          <div className="label">ホーム画面に追加</div>
          {isIOS
            ? <p>Safari の共有ボタン（□↑）→「ホーム画面に追加」で、アプリのように全画面で使えます。</p>
            : <p>Chrome／Edge のメニュー →「アプリをインストール」または「ホーム画面に追加」。</p>}
        </section>
      )}
      <p className="text-center text-xs text-sub pb-6">Phase 1 版</p>
    </div>
  )
}
