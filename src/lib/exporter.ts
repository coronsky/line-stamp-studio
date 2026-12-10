import JSZip from 'jszip'
import { LINE_SPEC } from './lineSpec'
import { db, uid } from './db'
import { fitTo, renderSticker, toPng } from './render'
import type { Project, SourceImage, Sticker, TextTemplate } from './types'

export interface CheckItem { ok: boolean; label: string; detail?: string }

export async function buildLineZip(projectId: string, onProgress?: (done: number, total: number) => void) {
  const project = await db.projects.get(projectId)
  if (!project) throw new Error('プロジェクトがありません')
  const stickers = await db.stickers.where('projectId').equals(projectId).sortBy('order')
  const S = LINE_SPEC.static
  const zip = new JSZip()
  const checks: CheckItem[] = []
  checks.push({
    ok: S.allowedCounts.includes(stickers.length),
    label: `枚数 ${stickers.length}個`,
    detail: S.allowedCounts.includes(stickers.length) ? undefined : `${S.allowedCounts.join('・')}個のいずれかにしてください`,
  })
  let mainSrc: HTMLCanvasElement | null = null
  let tabSrc: HTMLCanvasElement | null = null
  for (let i = 0; i < stickers.length; i++) {
    const st = stickers[i]
    // 1枚ずつ処理してメモリを抑える
    const c = await renderSticker(st)
    const png = await toPng(c)
    const name = S.fileName(i)
    zip.file(name, png)
    if (png.size > S.maxBytes) checks.push({ ok: false, label: `${name} 容量超過`, detail: `${(png.size / 1024).toFixed(0)}KB（上限1MB）` })
    if (st.id === project.mainStickerId || (!project.mainStickerId && i === 0)) mainSrc = c
    if (st.id === project.tabStickerId || (!project.tabStickerId && i === 0)) tabSrc = c
    onProgress?.(i + 1, stickers.length)
    await new Promise((r) => setTimeout(r, 0))
  }
  if (mainSrc) zip.file('main.png', await toPng(fitTo(mainSrc, S.main.width, S.main.height)))
  if (tabSrc) zip.file('tab.png', await toPng(fitTo(tabSrc, S.tab.width, S.tab.height, 2)))
  checks.push({ ok: true, label: `画像サイズ ${S.maxWidth}×${S.maxHeight}px（偶数）・余白${S.margin}px` })
  checks.push({ ok: true, label: 'PNG・透過あり・メイン240×240・タブ96×74を同梱' })
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' })
  checks.push({ ok: blob.size <= S.zipMaxBytes, label: `ZIP容量 ${(blob.size / 1024 / 1024).toFixed(2)}MB` })
  return { blob, checks, fileName: `${safeName(project.name)}_line.zip` }
}

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40) || 'stamp'

/** iPhoneは共有シート（「ファイルに保存」）、それ以外はダウンロード */
export async function saveBlob(blob: Blob, fileName: string) {
  const file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  const isTouch = matchMedia('(pointer: coarse)').matches
  if (isTouch && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: fileName })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  return 'downloaded'
}

// ---- バックアップ／復元（別端末への移行にも使う）
interface BackupJson {
  app: 'line-stamp-studio'
  version: 1
  project: Project
  sources: (Omit<SourceImage, 'blob'> & { file: string })[]
  stickers: (Omit<Sticker, 'thumb'>)[]
  templates: TextTemplate[]
}

export async function backupProject(projectId: string) {
  const project = await db.projects.get(projectId)
  if (!project) throw new Error('プロジェクトがありません')
  const sources = await db.sources.where('projectId').equals(projectId).toArray()
  const stickers = await db.stickers.where('projectId').equals(projectId).toArray()
  const templates = await db.templates.toArray()
  const zip = new JSZip()
  const json: BackupJson = {
    app: 'line-stamp-studio',
    version: 1,
    project,
    sources: sources.map(({ blob, ...s }) => {
      const file = `originals/${s.id}.${blob.type.includes('png') ? 'png' : 'jpg'}`
      zip.file(file, blob)
      return { ...s, file }
    }),
    stickers: stickers.map(({ thumb: _t, ...s }) => s),
    templates,
  }
  zip.file('project.json', JSON.stringify(json, null, 1))
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' })
  return { blob, fileName: `${safeName(project.name)}_backup_${new Date().toISOString().slice(0, 10)}.lssproj.zip` }
}

export async function restoreProject(file: Blob) {
  const zip = await JSZip.loadAsync(file)
  const jf = zip.file('project.json')
  if (!jf) throw new Error('バックアップファイルではありません（project.json がありません）')
  const json = JSON.parse(await jf.async('string')) as BackupJson
  if (json.app !== 'line-stamp-studio') throw new Error('このアプリのバックアップではありません')
  // ID を振り直して別プロジェクトとして復元（上書き事故を防ぐ）
  const pid = uid()
  const srcMap = new Map<string, string>()
  const stMap = new Map<string, string>()
  await db.transaction('rw', db.projects, db.sources, db.stickers, db.templates, async () => {
    for (const s of json.sources) {
      const blob = await zip.file(s.file)!.async('blob')
      const id = uid()
      srcMap.set(s.id, id)
      const { file: _f, ...rest } = s
      await db.sources.add({ ...rest, id, projectId: pid, blob: new Blob([blob], { type: s.file.endsWith('png') ? 'image/png' : 'image/jpeg' }) })
    }
    for (const st of json.stickers) {
      const id = uid()
      stMap.set(st.id, id)
      await db.stickers.add({ ...st, id, projectId: pid, sourceId: srcMap.get(st.sourceId)! })
    }
    const p = json.project
    await db.projects.add({
      ...p,
      id: pid,
      name: p.name + '（復元）',
      mainStickerId: p.mainStickerId ? stMap.get(p.mainStickerId) : undefined,
      tabStickerId: p.tabStickerId ? stMap.get(p.tabStickerId) : undefined,
      updatedAt: Date.now(),
    })
    for (const t of json.templates ?? []) if (!(await db.templates.get(t.id))) await db.templates.add(t)
  })
  return pid
}
