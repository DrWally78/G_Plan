import { create } from 'zustand'
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware'
import { immer } from 'zustand/middleware/immer'
import { current } from 'immer'
import type {
  Action, ClinicalStatus, Condition, Contact, Goal, ID, LibraryItem, Medication, Patient, Plan, PlanRow, PracticeUser, WhoRef,
} from './types'
import { CONDITIONS, CONTACTS, LIBRARY, MEDICATIONS, MED_LIB_ITEM, PATIENTS, PLANS, USERS } from './seed'

export const uid = (p = 'id') => `${p}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const addMonths = (iso: string, m: number) => {
  const [y, mo, d] = iso.split('-').map(Number)
  const dt = new Date(y, mo - 1 + m, d)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

// localStorage can be missing or throw (sandboxed frames). Fall back to memory.
const mem = new Map<string, string>()
const safeStorage: StateStorage = {
  getItem: (k) => { try { return localStorage.getItem(k) } catch { return mem.get(k) ?? null } },
  setItem: (k, v) => { try { localStorage.setItem(k, v) } catch { mem.set(k, v) } },
  removeItem: (k) => { try { localStorage.removeItem(k) } catch { mem.delete(k) } },
}

export type Route =
  | { name: 'home' }
  | { name: 'pick'; mode: 'new' | 'review' }
  | { name: 'board'; planId: ID }
  | { name: 'library' }
  | { name: 'contacts' }

export interface Toast { id: string; text: string; undoPlanId?: ID; kind?: 'info' | 'warn' }

interface Data {
  users: PracticeUser[]
  currentUserId: ID
  patients: Patient[]
  conditions: Condition[]
  contacts: Contact[]
  library: LibraryItem[]
  plans: Plan[]
  medications: Medication[]
}

interface UI {
  route: Route
  toasts: Toast[]
  past: Record<ID, Plan[]>
  future: Record<ID, Plan[]>
}

interface Actions {
  go: (r: Route) => void
  toast: (text: string, opts?: Partial<Toast>) => void
  dismissToast: (id: string) => void
  setUser: (id: ID) => void
  resetDemo: () => void

  addPatient: (p: Omit<Patient, 'id'>) => ID
  updatePatient: (id: ID, patch: Partial<Patient>) => void
  addCondition: (c: Omit<Condition, 'id'>) => ID
  updateCondition: (id: ID, patch: Partial<Condition>) => void
  setConditionStatus: (id: ID, status: ClinicalStatus) => void
  deleteCondition: (id: ID) => void

  createPlan: (patientId: ID) => ID
  startReview: (planId: ID) => ID
  /** Change a plan; records an undo step. */
  editPlan: (planId: ID, fn: (p: Plan) => void, coalesceKey?: string) => void
  undo: (planId: ID) => void
  redo: (planId: ID) => void
  deletePlan: (planId: ID) => void

  upsertContact: (c: Contact) => void
  deleteContact: (id: ID) => void
  upsertMedication: (m: Medication) => void
  deleteMedication: (id: ID) => void
  upsertLibrary: (i: LibraryItem) => void
  deleteLibrary: (id: ID) => void
}

export type Store = Data & UI & Actions

const lastEdit: { key?: string; at: number } = { at: 0 }

const seedData = (): Data => structuredClone({
  users: USERS, currentUserId: 'u-gp', patients: PATIENTS, conditions: CONDITIONS,
  contacts: CONTACTS, library: LIBRARY, plans: PLANS, medications: MEDICATIONS,
})

export const useStore = create<Store>()(
  persist(
    immer((set, get) => ({
      ...seedData(),
      route: { name: 'home' },
      toasts: [],
      past: {},
      future: {},

      go: (r) => set((s) => { s.route = r }),
      toast: (text, opts) => {
        const id = uid('t')
        set((s) => { s.toasts.push({ id, text, ...opts }); if (s.toasts.length > 3) s.toasts.shift() })
        setTimeout(() => get().dismissToast(id), opts?.undoPlanId ? 7000 : 4000)
      },
      dismissToast: (id) => set((s) => { s.toasts = s.toasts.filter((t) => t.id !== id) }),
      setUser: (id) => set((s) => { s.currentUserId = id }),
      resetDemo: () => set((s) => { Object.assign(s, seedData()); s.past = {}; s.future = {}; s.route = { name: 'home' } }),

      addPatient: (p) => { const id = uid('p'); set((s) => { s.patients.push({ ...p, id }) }); return id },
      updatePatient: (id, patch) => set((s) => { const p = s.patients.find((x) => x.id === id); if (p) Object.assign(p, patch) }),
      addCondition: (c) => { const id = uid('c'); set((s) => { s.conditions.push({ ...c, id }) }); return id },
      updateCondition: (id, patch) => set((s) => { const c = s.conditions.find((x) => x.id === id); if (c) Object.assign(c, patch) }),
      setConditionStatus: (id, status) => set((s) => {
        const c = s.conditions.find((x) => x.id === id)
        if (!c) return
        c.clinicalStatus = status
        c.abatementDate = status === 'active' ? undefined : todayISO()
      }),
      deleteCondition: (id) => set((s) => {
        s.conditions = s.conditions.filter((c) => c.id !== id)
        for (const p of s.plans) p.rows = p.rows.filter((r) => r.conditionId !== id)
      }),

      createPlan: (patientId) => {
        const id = uid('plan')
        const me = get().users.find((u) => u.id === get().currentUserId)!
        const gpId = me.role === 'gp' ? me.id : get().users.find((u) => u.role === 'gp')!.id
        set((s) => {
          s.plans.push({
            id, patientId, kind: 'new', status: 'draft', created: new Date().toISOString(), reviewDate: addMonths(todayISO(), 3),
            gpId, draftedBy: me.id, consentShare: false, consentEmail: false, copyOffered: false, version: 1, rows: [],
          })
        })
        return id
      },
      startReview: (planId) => {
        const old = get().plans.find((p) => p.id === planId)!
        const me = get().users.find((u) => u.id === get().currentUserId)!
        const id = uid('plan')
        const rows: PlanRow[] = structuredClone(old.rows).map((r: PlanRow) => ({
          ...r, id: uid('r'),
          goals: r.goals.map((g) => ({ ...g, id: uid('g'), reviewOutcome: 'ongoing' as const, actions: g.actions.map((a) => ({ ...a, id: uid('a'), who: a.who.map((w) => ({ ...w, id: uid('w') })) })) })),
        }))
        set((s) => {
          s.plans.push({
            ...structuredClone(old), id, kind: 'review', status: 'draft', created: new Date().toISOString(), reviewDate: addMonths(todayISO(), 3),
            draftedBy: me.id, finalisedBy: undefined, finalisedAt: undefined, emailedAt: undefined, copyOffered: false,
            version: old.version + 1, previousPlanId: old.id, rows,
          })
        })
        return id
      },
      editPlan: (planId, fn, coalesceKey) => set((s) => {
        const p = s.plans.find((x) => x.id === planId)
        if (!p) return
        // typing in a field makes one undo step, not one per keystroke
        const now = Date.now()
        if (coalesceKey && coalesceKey === lastEdit.key && now - lastEdit.at < 1500) { lastEdit.at = now; fn(p); return }
        lastEdit.key = coalesceKey; lastEdit.at = now
        const snap = structuredClone(current(p))
        ;(s.past[planId] ||= []).push(snap)
        if (s.past[planId].length > 100) s.past[planId].shift()
        s.future[planId] = []
        fn(p)
      }),
      undo: (planId) => set((s) => {
        const prev = s.past[planId]?.pop()
        if (!prev) return
        const i = s.plans.findIndex((x) => x.id === planId)
        ;(s.future[planId] ||= []).push(structuredClone(current(s.plans[i])))
        s.plans[i] = prev
      }),
      redo: (planId) => set((s) => {
        const next = s.future[planId]?.pop()
        if (!next) return
        const i = s.plans.findIndex((x) => x.id === planId)
        ;(s.past[planId] ||= []).push(structuredClone(current(s.plans[i])))
        s.plans[i] = next
      }),
      deletePlan: (planId) => set((s) => { s.plans = s.plans.filter((p) => p.id !== planId) }),

      upsertContact: (c) => set((s) => {
        const i = s.contacts.findIndex((x) => x.id === c.id)
        if (i >= 0) s.contacts[i] = c; else s.contacts.push(c)
      }),
      deleteContact: (id) => set((s) => { s.contacts = s.contacts.filter((c) => c.id !== id) }),
      upsertMedication: (m) => set((s) => {
        const i = s.medications.findIndex((x) => x.id === m.id)
        if (i >= 0) s.medications[i] = m; else s.medications.push(m)
      }),
      deleteMedication: (id) => set((s) => {
        s.medications = s.medications.filter((m) => m.id !== id)
        for (const p of s.plans) for (const r of p.rows) for (const g of r.goals) for (const a of g.actions) if (a.medicationIds) a.medicationIds = a.medicationIds.filter((x) => x !== id)
      }),
      upsertLibrary: (it) => set((s) => {
        const i = s.library.findIndex((x) => x.id === it.id)
        if (i >= 0) s.library[i] = it; else s.library.push(it)
      }),
      deleteLibrary: (id) => set((s) => { s.library = s.library.filter((x) => x.id !== id) }),
    })),
    {
      name: 'gplan-v1',
      version: 2,
      // v1 saves had no medication list: add the example medications and the "take medications" block
      migrate: (old, v) => {
        const s = old as Partial<Data>
        if (v < 2) {
          s.medications ??= structuredClone(MEDICATIONS)
          if (s.library && !s.library.some((x) => x.id === MED_LIB_ITEM.id)) s.library.push(structuredClone(MED_LIB_ITEM))
        }
        return s as Store
      },
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({
        users: s.users, currentUserId: s.currentUserId, patients: s.patients, conditions: s.conditions,
        contacts: s.contacts, library: s.library, plans: s.plans, medications: s.medications,
      }),
    },
  ),
)

// ---------- Helpers that operate on a (draft) plan ----------

export function findGoal(p: Plan, goalId: ID): { row: PlanRow; goal: Goal; index: number } | undefined {
  for (const row of p.rows) {
    const index = row.goals.findIndex((g) => g.id === goalId)
    if (index >= 0) return { row, goal: row.goals[index], index }
  }
}
export function findAction(p: Plan, actionId: ID): { goal: Goal; action: Action; index: number } | undefined {
  for (const row of p.rows) for (const goal of row.goals) {
    const index = goal.actions.findIndex((a) => a.id === actionId)
    if (index >= 0) return { goal, action: goal.actions[index], index }
  }
}
export function findWho(p: Plan, whoId: ID): { action: Action; who: WhoRef; index: number } | undefined {
  for (const row of p.rows) for (const goal of row.goals) for (const action of goal.actions) {
    const index = action.who.findIndex((w) => w.id === whoId)
    if (index >= 0) return { action, who: action.who[index], index }
  }
}

export const isMine = (it: LibraryItem, userId: ID) => it.scope === 'practice' || it.ownerUserId === userId
