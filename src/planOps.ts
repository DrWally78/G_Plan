// Applying drops and palette picks to a plan.
import type { DragData, DropData, WhoSpec } from './dnd'
import { whoFromSpec } from './dnd'
import { findAction, findGoal, findWho, uid, useStore } from './store'
import type { Action, Goal, ID, LibraryItem, Plan, WhoRef } from './types'

const S = () => useStore.getState()

const lib = (id: ID) => S().library.find((x) => x.id === id)

export const goalFromLib = (it: LibraryItem): Goal => ({ id: uid('g'), libraryId: it.id, text: it.text, target: it.target, actions: [] })
export const actionFromLib = (it: LibraryItem): Action => ({
  id: uid('a'), libraryId: it.id, text: it.text, ownerType: it.ownerType ?? 'practice', frequency: it.frequency,
  who: it.ownerType === 'patient' ? [{ id: uid('w'), kind: 'patient' }] : [],
  ...(it.medication ? { medicationIds: [] } : {}),
})

/** Put a condition on the plan (activating it) and return its row id. */
export function placeCondition(planId: ID, conditionId: ID, beforeRowId?: ID): ID {
  const s = S()
  const c = s.conditions.find((x) => x.id === conditionId)
  if (c && c.clinicalStatus !== 'active') s.setConditionStatus(conditionId, 'active')
  const plan = s.plans.find((p) => p.id === planId)!
  const existing = plan.rows.find((r) => r.conditionId === conditionId)
  let rowId = existing?.id ?? uid('r')
  s.editPlan(planId, (p) => {
    let row = p.rows.find((r) => r.conditionId === conditionId)
    if (row) {
      if (beforeRowId) moveRowBefore(p, row.id, beforeRowId)
      return
    }
    row = { id: rowId, conditionId, goals: [] }
    const i = beforeRowId ? p.rows.findIndex((r) => r.id === beforeRowId) : -1
    if (i >= 0) p.rows.splice(i, 0, row); else p.rows.push(row)
  })
  return rowId
}

/** Move a condition's row up or down the board. */
export function moveRow(planId: ID, rowId: ID, dir: -1 | 1) {
  S().editPlan(planId, (p) => {
    const i = p.rows.findIndex((r) => r.id === rowId)
    const j = i + dir
    if (i < 0 || j < 0 || j >= p.rows.length) return
    ;[p.rows[i], p.rows[j]] = [p.rows[j], p.rows[i]]
  })
}

function moveRowBefore(p: Plan, rowId: ID, beforeRowId: ID) {
  const i = p.rows.findIndex((r) => r.id === rowId)
  const [row] = p.rows.splice(i, 1)
  const j = p.rows.findIndex((r) => r.id === beforeRowId)
  p.rows.splice(j < 0 ? p.rows.length : j, 0, row)
}

/** Palette condition: reuse the patient's matching condition from history, or create it. */
export function conditionFromLibrary(patientId: ID, it: LibraryItem): ID {
  const s = S()
  const existing = s.conditions.find((c) => c.patientId === patientId && c.libraryId === it.id)
  if (existing) return existing.id
  return s.addCondition({ patientId, libraryId: it.id, text: it.text, code: it.code, clinicalStatus: 'active', subtypes: [] })
}

export function addSubtype(conditionId: ID, text: string, libraryId?: ID, fromConditionId?: ID) {
  const s = S()
  const c = s.conditions.find((x) => x.id === conditionId)
  if (!c) return
  s.updateCondition(conditionId, { subtypes: [...c.subtypes, { id: uid('s'), text, libraryId, fromConditionId }] })
}

export function addWho(planId: ID, actionId: ID, spec: WhoSpec) {
  S().editPlan(planId, (p) => {
    const f = findAction(p, actionId)
    if (!f) return
    const dup = f.action.who.some((w) => JSON.stringify({ ...w, id: 0 }) === JSON.stringify({ ...spec, id: 0 }))
    if (!dup) f.action.who.push(whoFromSpec(spec, uid('w')))
  })
}

export type ApplyResult = { ok: true; message?: string } | { ok: false; message: string }

/** Apply a drag-and-drop. Returns ok:false with a hint when nothing happened. */
export function applyDrop(planId: ID, patientId: ID, drag: DragData, drop: DropData): ApplyResult {
  const s = S()

  // ----- delete: board piece dropped on the palette -----
  if (drop.zone === 'trash' && drag.src === 'board') {
    deletePiece(planId, drag)
    return { ok: true }
  }

  // ----- conditions -----
  if (drag.type === 'condition') {
    // Dropped onto a condition already on the board: it becomes a subtype of that condition.
    if (drop.zone === 'row') {
      const target = s.conditions.find((c) => c.id === drop.conditionId)
      if (!target) return { ok: false, message: 'Unknown condition' }
      let text = '', libId: ID | undefined, fromId: ID | undefined
      if (drag.src === 'palette') {
        const it = lib(drag.libId); text = it?.text ?? ''; libId = it?.id
        fromId = s.conditions.find((c) => c.patientId === patientId && c.libraryId === libId)?.id
      } else {
        if (drag.conditionId === target.id) return { ok: true }
        const src = s.conditions.find((c) => c.id === drag.conditionId)
        text = src?.text ?? ''; libId = src?.libraryId; fromId = src?.id
      }
      if (!text) return { ok: false, message: 'Unknown condition' }
      if (!target.subtypes.some((st) => st.text.toLowerCase() === text.toLowerCase())) addSubtype(target.id, text, libId, fromId)
      if (drag.src === 'board') {
        // its goals, actions and Who move across with it
        s.editPlan(planId, (p) => {
          const from = p.rows.find((r) => r.id === drag.rowId)
          const to = p.rows.find((r) => r.id === drop.rowId)
          if (!from || !to) return
          to.goals.push(...from.goals)
          p.rows = p.rows.filter((r) => r.id !== from.id)
        })
      }
      s.toast(`${text} added as a subtype of ${target.text}`, drag.src === 'board' ? { undoPlanId: planId } : undefined)
      return { ok: true }
    }
    if (drag.src === 'palette') {
      const it = lib(drag.libId)
      if (!it) return { ok: false, message: 'Unknown library item' }
      placeCondition(planId, conditionFromLibrary(patientId, it))
    } else if (drag.src === 'history') {
      placeCondition(planId, drag.conditionId)
    }
    return { ok: true }
  }

  // ----- subtypes -----
  if (drag.type === 'subtype') {
    const target = drop.zone === 'subtypes' || drop.zone === 'row' ? drop.conditionId : undefined
    if (!target) return { ok: false, message: 'Subtypes and comments stack under a condition' }
    if (drag.src === 'palette') {
      const it = lib(drag.libId)!
      addSubtype(target, it.text, it.id)
    } else if (drag.src === 'board') {
      const from = s.conditions.find((c) => c.id === drag.conditionId)!
      const st = from.subtypes.find((x) => x.id === drag.subtypeId)!
      s.updateCondition(from.id, { subtypes: from.subtypes.filter((x) => x.id !== st.id) })
      const to = S().conditions.find((c) => c.id === target)!
      s.updateCondition(target, { subtypes: [...to.subtypes, st] })
    }
    return { ok: true }
  }

  // ----- goals -----
  if (drag.type === 'goal') {
    const rowId = drop.zone === 'goals' || drop.zone === 'row' ? drop.rowId : undefined
    const before = drop.zone === 'goals' ? drop.beforeGoalId : undefined
    if (!rowId) return { ok: false, message: 'Goals attach to the right of a condition' }
    s.editPlan(planId, (p) => {
      let goal: Goal
      if (drag.src === 'palette') goal = goalFromLib(lib(drag.libId)!)
      else {
        const f = findGoal(p, drag.goalId)!
        if (f.goal.id === before) return
        goal = f.row.goals.splice(f.index, 1)[0]
      }
      const row = p.rows.find((r) => r.id === rowId)!
      const i = before ? row.goals.findIndex((g) => g.id === before) : -1
      if (i >= 0) row.goals.splice(i, 0, goal); else row.goals.push(goal)
    })
    return { ok: true }
  }

  // ----- actions -----
  if (drag.type === 'action') {
    if (drop.zone !== 'actions') return { ok: false, message: 'Actions attach to a goal' }
    s.editPlan(planId, (p) => {
      let action: Action
      if (drag.src === 'palette') action = actionFromLib(lib(drag.libId)!)
      else {
        const f = findAction(p, drag.actionId)!
        if (f.action.id === drop.beforeActionId) return
        action = f.goal.actions.splice(f.index, 1)[0]
      }
      const g = findGoal(p, drop.goalId)!.goal
      const i = drop.beforeActionId ? g.actions.findIndex((a) => a.id === drop.beforeActionId) : -1
      if (i >= 0) g.actions.splice(i, 0, action); else g.actions.push(action)
    })
    return { ok: true }
  }

  // ----- who -----
  if (drag.type === 'who') {
    if (drop.zone !== 'who') return { ok: false, message: 'Who pieces attach to an action' }
    if (drag.src === 'palette') addWho(planId, drop.actionId, drag.who)
    else s.editPlan(planId, (p) => {
      const f = findWho(p, drag.whoId)!
      const w: WhoRef = f.action.who.splice(f.index, 1)[0]
      findAction(p, drop.actionId)!.action.who.push(w)
    })
    return { ok: true }
  }
  return { ok: false, message: 'That piece does not fit there' }
}

export function deletePiece(planId: ID, drag: Extract<DragData, { src: 'board' }>) {
  const s = S()
  if (drag.type === 'subtype') {
    const c = s.conditions.find((x) => x.id === drag.conditionId)!
    s.updateCondition(c.id, { subtypes: c.subtypes.filter((x) => x.id !== drag.subtypeId) })
    s.toast('Subtype removed')
    return
  }
  s.editPlan(planId, (p) => {
    if (drag.type === 'condition') p.rows = p.rows.filter((r) => r.id !== drag.rowId)
    if (drag.type === 'goal') { const f = findGoal(p, drag.goalId); f?.row.goals.splice(f.index, 1) }
    if (drag.type === 'action') { const f = findAction(p, drag.actionId); f?.goal.actions.splice(f.index, 1) }
    if (drag.type === 'who') { const f = findWho(p, drag.whoId); f?.action.who.splice(f.index, 1) }
  })
  s.toast(drag.type === 'condition' ? 'Condition row removed from the plan (it stays in the medical history)' : 'Piece deleted', { undoPlanId: planId })
}

/** What a socket on the board is waiting for, used for click-to-place and the palette filter. */
export type Socket =
  | { kind: 'condition' }
  | { kind: 'subtype'; conditionId: ID; libConditionId?: ID }
  | { kind: 'goal'; rowId: ID; libConditionId?: ID }
  | { kind: 'action'; goalId: ID; libConditionId?: ID }
  | { kind: 'who'; actionId: ID }

export function socketDrop(sock: Socket): DropData {
  switch (sock.kind) {
    case 'condition': return { zone: 'newrow', accepts: ['condition'] }
    case 'subtype': return { zone: 'subtypes', conditionId: sock.conditionId, accepts: ['subtype'] }
    case 'goal': return { zone: 'goals', rowId: sock.rowId, accepts: ['goal'] }
    case 'action': return { zone: 'actions', goalId: sock.goalId, accepts: ['action'] }
    case 'who': return { zone: 'who', actionId: sock.actionId, accepts: ['who'] }
  }
}

/** Create a brand-new piece (not from the library) in a socket. Returns what to offer the library. */
export function createAt(planId: ID, patientId: ID, sock: Socket, text: string, extra?: { specialty?: string }):
  { type: 'condition' | 'subtype' | 'goal' | 'action'; forConditions: ID[]; apply?: (libId: ID) => void } | null {
  const s = S()
  const forC = 'libConditionId' in sock && sock.libConditionId ? [sock.libConditionId] : []
  switch (sock.kind) {
    case 'condition': {
      const cid = s.addCondition({ patientId, text, clinicalStatus: 'active', subtypes: [] })
      placeCondition(planId, cid)
      return { type: 'condition', forConditions: [], apply: (libId) => S().updateCondition(cid, { libraryId: libId }) }
    }
    case 'subtype':
      addSubtype(sock.conditionId, text)
      return { type: 'subtype', forConditions: forC }
    case 'goal': {
      const id = uid('g')
      s.editPlan(planId, (p) => { p.rows.find((r) => r.id === sock.rowId)?.goals.push({ id, text, actions: [] }) })
      return { type: 'goal', forConditions: forC, apply: (libId) => S().editPlan(planId, (p) => { const f = findGoal(p, id); if (f) f.goal.libraryId = libId }) }
    }
    case 'action': {
      const id = uid('a')
      s.editPlan(planId, (p) => { findGoal(p, sock.goalId)?.goal.actions.push({ id, text, ownerType: 'practice', who: [] }) })
      return { type: 'action', forConditions: forC, apply: (libId) => S().editPlan(planId, (p) => { const f = findAction(p, id); if (f) f.action.libraryId = libId }) }
    }
    case 'who': {
      const contactId = uid('ct')
      s.upsertContact({ id: contactId, name: text, specialty: extra?.specialty?.trim() || 'Other', alliedHealth: false })
      addWho(planId, sock.actionId, { kind: 'contact', contactId })
      s.toast(`${text} added to the address book. Add their details there.`)
      return null
    }
  }
}
