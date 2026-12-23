import type { SupabaseClient } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { mergeProgress, parseProgress } from '../engine/progress.ts'
import { getState, removeReport, setProgress } from './store.ts'

const SERVER = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_KEY
/** Without a database the app works as before, on this phone only. */
export const isSyncAvailable = Boolean(SERVER && KEY)

export type SyncProblem = 'offline' | 'no-access' | 'old-app' | 'failed'
export type SyncState = {
  /** undefined until the stored login has been read. */
  email?: string | null
  busy: boolean
  problem?: SyncProblem
  lastSync?: Date
}

let state: SyncState = { busy: false }
const listeners = new Set<() => void>()
function set(change: Partial<SyncState>) {
  state = { ...state, ...change }
  listeners.forEach((l) => l())
}
export const useSync = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )

// Loaded on its own, so that it never delays the first screen.
let loading: Promise<SupabaseClient<any, 'racha'>> | undefined
function client() {
  loading ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient<any, 'racha'>(SERVER, KEY, { db: { schema: 'racha' }, auth: { storageKey: 'racha.auth', detectSessionInUrl: false } }),
  )
  // A failed download must not stick: the next attempt starts over.
  loading.catch(() => (loading = undefined))
  return loading
}

class Problem extends Error {
  kind: SyncProblem
  constructor(kind: SyncProblem) {
    super(kind)
    this.kind = kind
  }
}

type DbError = { code?: string } | null
const DUPLICATE = '23505'
function check(error: DbError) {
  if (error) throw new Problem(error.code === '42501' ? 'no-access' : 'failed')
}

async function exchange() {
  const db = await client()
  const { data: auth, error: authError } = await db.auth.getSession()
  // Offline with an expired login: it could not be renewed, which is not the same as being logged out.
  if (authError) throw new Problem('failed')
  const user = auth.session?.user
  set({ email: user?.email ?? null })
  if (!user) return

  const { data: row, error } = await db.from('progress').select('data').maybeSingle()
  check(error)
  const theirs = row && parseProgress(row.data)
  // Written by a newer version of the app: saving over it would lose what this version cannot read.
  if (row && !theirs) throw new Problem('old-app')

  // Read only now: a session may have been finished while the request was under way.
  const ours = getState().progress
  const merged = theirs ? mergeProgress(ours, theirs) : ours
  if (JSON.stringify(merged) !== JSON.stringify(ours)) setProgress(merged)
  const saved = await db.from('progress').upsert({ user_id: user.id, data: merged, updated_at: new Date().toISOString() })
  check(saved.error)

  for (const report of getState().reports) {
    const sent = await db.from('reports').insert({ ...report, user_id: user.id })
    if (sent.error?.code !== DUPLICATE) check(sent.error)
    removeReport(report.id)
  }
  set({ lastSync: new Date() })
}

let again = false
/** Brings the phone and the server level. Safe to call at any time: the phone's own copy is always saved first. */
export async function sync() {
  if (!isSyncAvailable) return
  if (state.busy) {
    again = true
    return
  }
  set({ busy: true })
  let problem: SyncProblem | undefined
  try {
    await exchange()
  } catch (e) {
    problem = !navigator.onLine ? 'offline' : e instanceof Problem ? e.kind : 'failed'
  }
  set({ busy: false, problem })
  if (again) {
    again = false
    void sync()
  }
}

/** Syncs at start, when the connection returns and when the app is opened again. */
export function startSync() {
  void sync()
  addEventListener('online', () => void sync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync()
  })
}

/** Sends a login code. Unknown addresses are refused, so nobody else can create an account through the app. */
export async function sendCode(email: string): Promise<boolean> {
  try {
    const { error } = await (await client()).auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
    return !error
  } catch {
    return false
  }
}

export async function logIn(email: string, code: string): Promise<boolean> {
  try {
    const { error } = await (await client()).auth.verifyOtp({ email, token: code, type: 'email' })
    if (error) return false
  } catch {
    return false
  }
  void sync()
  return true
}

/** Leaves the progress on the phone. Only this device is logged out. */
export async function logOut() {
  await (await client()).auth.signOut({ scope: 'local' })
  set({ email: null, problem: undefined, lastSync: undefined })
}
