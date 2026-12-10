import JSZip from 'jszip'
import { db, touchProject, uid } from './db'
import type { SourceImage } from './types'

const IMG_RE = /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i

export interface ImportResult { added: number; failed: string[] }

async function toBitmapSize(blob: Blob): Promise<{ w: number; h: number }> {
  const bmp = await createImageBitmap(blob)
  const r = { w: bmp.width, h: bmp.height }
  bmp.close()
  return r
}

async function addImage(projectId: string, name: string, blob: Blob, res: ImportResult) {
  try {
    const { w, h } = await toBitmapSize(blob)
    const src: SourceImage = { id: uid(), projectId, name, blob, width: w, height: h, grid: { xs: [0.5], ys: [0.5] }, createdAt: Date.now() }
    await db.sources.add(src)
    res.added++
  } catch {
    const heic = /\.(heic|heif)$/i.test(name) || /heic|heif/.test(blob.type)
    res.failed.push(heic ? `${name}（HEICはこのブラウザで読めません。写真アプリから「写真を選択」で取り込むとJPEGに自動変換されます）` : `${name}（読み込めない形式です）`)
  }
}

export async function importFiles(projectId: string, files: File[] | FileList): Promise<ImportResult> {
  const res: ImportResult = { added: 0, failed: [] }
  for (const f of Array.from(files)) {
    if (/\.zip$/i.test(f.name) || f.type === 'application/zip') {
      try {
        const zip = await JSZip.loadAsync(f)
        const entries = Object.values(zip.files).filter((e) => !e.dir && IMG_RE.test(e.name) && !e.name.startsWith('__MACOSX'))
        entries.sort((a, b) => a.name.localeCompare(b.name, 'ja', { numeric: true }))
        for (const e of entries) {
          const blob = await e.async('blob')
          const typed = new Blob([blob], { type: e.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg' })
          await addImage(projectId, e.name.split('/').pop()!, typed, res)
        }
      } catch {
        res.failed.push(`${f.name}（ZIPを開けませんでした）`)
      }
    } else {
      await addImage(projectId, f.name || 'image.png', f, res)
    }
  }
  await touchProject(projectId)
  return res
}
