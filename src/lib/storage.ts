import { defaultSettings, emptyDataset, type Dataset, type Settings } from './types'

export interface VersionInfo { id: string; at: string; note: string }
export interface Store {
  kind: 'shared' | 'browser' | 'memory'
  canWrite: boolean
  load(): Promise<{ data: Dataset; settings: Settings; version: string | null }>
  save(d: Dataset, note: string, base: string | null): Promise<string>
  saveSettings(s: Settings): Promise<void>
  versions(): Promise<VersionInfo[]>
  restore(id: string): Promise<void>
  /** Called when someone else saves a new version. */
  watch?(cb: (version: string | null) => void): void
}
const KEEP = 5
const newId = () => 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export class Conflict extends Error {}

/* Rows are stored as compact arrays, split into documents below the 256 KiB limit. */
const cols: Record<string, string[]> = {
  platform: ['y', 'w', 'p', 'c', 'v', 'd', 'file', 'row'], feedback: ['y', 'w', 'o', 's', 'f', 'r', 'x', 'num', 'file', 'row'],
  quality: ['y', 'w', 's', 'p', 'n', 'file', 'sheet', 'row'], pivots: ['y', 'w', 'total', 'items', 'file', 'sheet']
}
export interface Chunk { k: string; rows: string }
export function pack(d: Dataset, limit = 150_000): Chunk[] {
  const out: Chunk[] = [], enc = new TextEncoder(), size = (s: string) => enc.encode(JSON.stringify(s)).length
  for (const k of Object.keys(cols)) {
    let buf: string[] = [], n = 0
    const flush = () => { if (buf.length) out.push({ k, rows: '[' + buf.join(',') + ']' }); buf = []; n = 0 }
    for (const r of (d as any)[k]) { const s = JSON.stringify(cols[k].map(c => (r[c] === undefined ? null : r[c]))), b = size(s); if (n + b > limit) flush(); buf.push(s); n += b }
    flush()
  }
  out.push({ k: 'files', rows: JSON.stringify(d.files) })
  return out
}
export function unpack(chunks: Chunk[]): Dataset {
  const d = emptyDataset() as any
  for (const c of chunks) {
    const rows = JSON.parse(c.rows)
    if (c.k === 'files') { d.files = rows; continue }
    for (const r of rows) { const o: any = {}; cols[c.k].forEach((name, i) => { if (name !== 'num' || r[i]) o[name] = r[i] }); d[c.k].push(o) }
  }
  return d
}

/* Shared store: used when the dashboard is opened as a hosted Claude page. */
function sharedStore(db: any, canWrite: boolean): Store {
  const cur = db.doc('app/current'), retry = async (fn: () => Promise<any>) => { try { return await fn() } catch (e: any) { if (e?.code !== 'unavailable') throw e; await new Promise(r => setTimeout(r, 900)); return fn() } }
  const doc = (id: string, i: number) => db.doc(`versions/${id}/chunks/${String(i).padStart(4, '0')}`)
  return {
    kind: 'shared', canWrite,
    async load() {
      const [c, s] = await Promise.all([retry(() => cur.get()), retry(() => db.doc('app/settings').get())])
      const settings = { ...defaultSettings(), ...(s.exists ? s.data() : {}) }
      if (!c.exists) return { data: emptyDataset(), settings, version: null }
      const { id, chunks } = c.data(), parts: Chunk[] = []
      for (let i = 0; i < chunks; i += 6) parts.push(...await Promise.all(Array.from({ length: Math.min(6, chunks - i) }, async (_, j) => { const x = await retry(() => doc(id, i + j).get()); if (!x.exists) throw new Error('Part of the saved data is missing. Restore an earlier version or upload the reports again.'); return x.data() })))
      return { data: unpack(parts), settings, version: id }
    },
    async save(d, note, base) {
      const now = await retry(() => cur.get())
      if ((now.exists ? now.data().id : null) !== base) throw new Conflict('Someone else saved new data while you were working. The latest data has been loaded, so please upload again.')
      const id = newId(), parts = pack(d), at = new Date().toISOString()
      for (let i = 0; i < parts.length; i++) await retry(() => doc(id, i).set(parts[i] as any))
      await retry(() => db.doc('versions/' + id).set({ id, at, note, chunks: parts.length }))
      await retry(() => cur.set({ id, at, note, chunks: parts.length })) // the switch happens last, so a failed upload never shows half the data
      try { const all = (await db.collection('versions').get()).docs.map((x: any) => x.data()).sort((a: any, b: any) => (a.at < b.at ? 1 : -1))
        for (const v of all.slice(KEEP)) { if (v.id === id) continue; for (let i = 0; i < v.chunks; i++) await doc(v.id, i).delete(); await db.doc('versions/' + v.id).delete() } } catch { /* old versions are tidied next time */ }
      return id
    },
    saveSettings: s => retry(() => db.doc('app/settings').set({ ...s })),
    async versions() { return (await db.collection('versions').get()).docs.map((x: any) => x.data()).sort((a: any, b: any) => (a.at < b.at ? 1 : -1)) },
    async restore(id) { const v = await db.doc('versions/' + id).get(); if (!v.exists) throw new Error('That version is no longer available.'); await cur.set({ ...v.data() }) },
    watch(cb) { cur.onSnapshot((s: any) => { if (!s.metadata.fromCache && !s.metadata.hasPendingWrites) cb(s.exists ? s.data().id : null) }, () => {}) }
  }
}

/* Browser store: used when the dashboard file is opened on its own. */
function browserStore(idb: IDBDatabase): Store {
  const run = <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void) => new Promise<T>((ok, no) => { const t = idb.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => ok(r ? r.result : (undefined as T)); t.onerror = t.onabort = () => no(t.error ?? new Error('The browser could not save the data.')) })
  const get = (k: string) => run<any>('readonly', s => s.get(k)), put = (k: string, v: any) => run<any>('readwrite', s => s.put(v, k)), del = (k: string) => run<any>('readwrite', s => s.delete(k) as any)
  return {
    kind: 'browser', canWrite: true,
    async load() { const id = await get('current'), v = id && await get(id); return { data: v ? v.data : emptyDataset(), settings: { ...defaultSettings(), ...(await get('settings') ?? {}) }, version: id ?? null } },
    async save(data, note) { const id = newId(), at = new Date().toISOString(), all: VersionInfo[] = (await get('versions')) ?? []; await put(id, { data }); await put('current', id); await put('versions', [{ id, at, note }, ...all].slice(0, KEEP)); for (const v of all.slice(KEEP - 1)) await del(v.id); return id },
    saveSettings: s => put('settings', s),
    versions: async () => (await get('versions')) ?? [],
    restore: id => put('current', id)
  }
}
function memoryStore(): Store {
  let cur: string | null = null, settings = defaultSettings(); const all: (VersionInfo & { data: Dataset })[] = []
  return { kind: 'memory', canWrite: true, load: async () => ({ data: all.find(v => v.id === cur)?.data ?? emptyDataset(), settings, version: cur }), save: async (data, note) => { cur = newId(); all.unshift({ id: cur, at: new Date().toISOString(), note, data }); all.splice(KEEP); return cur }, saveSettings: async s => { settings = s }, versions: async () => all, restore: async id => { cur = id } }
}
const wait = <T,>(p: Promise<T>, ms: number, otherwise: T) => Promise.race([p, new Promise<T>(r => setTimeout(() => r(otherwise), ms))])

export async function openStore(): Promise<Store> {
  const claude = (window as any).claude
  if (claude?.use) {
    // Hosted: only the shared store may be used. Falling back to this browser would show different people different data.
    const db: any = await wait(claude.use('db'), 25000, null)
    if (!db) throw new Error('Sign in to Claude with the account that was given access, then reload this page. If you are already signed in, ask the owner to check your access.')
    const user: any = await wait(claude.use('user').catch(() => null), 20000, null)
    // Uploading needs a confirmed edit right. The database enforces the same rule on every write.
    return sharedStore(db, user?.canEdit ? (await wait(Promise.resolve(user.canEdit()).catch(() => false), 20000, false)) === true : false)
  }
  try {
    const idb = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('tiktok-feedback-dashboard', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
    return browserStore(idb)
  } catch { return memoryStore() }
}
