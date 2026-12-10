import Dexie, { type EntityTable } from 'dexie'
import type { Project, SourceImage, Sticker, TextTemplate } from './types'

export const db = new Dexie('line-stamp-studio') as Dexie & {
  projects: EntityTable<Project, 'id'>
  sources: EntityTable<SourceImage, 'id'>
  stickers: EntityTable<Sticker, 'id'>
  templates: EntityTable<TextTemplate, 'id'>
}

db.version(1).stores({
  projects: 'id, updatedAt',
  sources: 'id, projectId, createdAt',
  stickers: 'id, projectId, sourceId, order',
  templates: 'id, name',
})

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

export async function touchProject(id: string) {
  await db.projects.update(id, { updatedAt: Date.now() })
}

export async function deleteProject(id: string) {
  await db.transaction('rw', db.projects, db.sources, db.stickers, async () => {
    await db.stickers.where('projectId').equals(id).delete()
    await db.sources.where('projectId').equals(id).delete()
    await db.projects.delete(id)
  })
}
