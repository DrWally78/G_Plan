import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { DragData, DropData, PieceType } from '../dnd'
import { canDrop } from '../dnd'
import { createAt, socketDrop, type Socket } from '../planOps'
import { findAction, findGoal, useStore } from '../store'
import type { Action, Condition, Goal, PlanRow, WhoRef } from '../types'
import { useBoard } from './ctx'
import { ActionMeds } from './Medications'

const OWNER_LABEL = { patient: 'Patient', practice: 'Practice', referral: 'Referral' } as const

export function whoLabel(w: WhoRef, patientView = false): { name: string; sub?: string; extra?: string } {
  if (w.kind === 'patient') return { name: patientView ? 'You' : 'Patient' }
  if (w.kind === 'role') return { name: w.role }
  const c = useStore.getState().contacts.find((x) => x.id === w.contactId)
  if (!c) return { name: 'Unknown contact' }
  return { name: c.name, sub: c.specialty, extra: patientView ? c.phone : c.providerNumber ? `Prov. ${c.providerNumber}` : undefined }
}

// ---------- generic building blocks ----------

function useDropZone(id: string, data: DropData | null) {
  const { activeType } = useBoard()
  const { setNodeRef, isOver, active: drag } = useDroppable({ id, data: data ?? undefined, disabled: !data })
  const valid = !!(data && drag && canDrop(drag.data.current as DragData, data))
  return { setNodeRef, cls: `${activeType && valid ? 'can-drop' : ''} ${isOver && valid ? 'is-over' : ''}` }
}

function Piece({ id, data, children, className, onEdit, sel }: {
  id: string; data: DragData; children: ReactNode; className?: string; onEdit?: () => void; sel: { type: PieceType; id: string; conditionId?: string }
}) {
  const { readOnly, select, selected, patientView } = useBoard()
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id, data, disabled: readOnly })
  const isSel = selected?.type === sel.type && selected.id === sel.id
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="button"
      tabIndex={0}
      className={`piece ${className ?? ''} ${isDragging ? 'dragging' : ''} ${isSel ? 'selected' : ''}`}
      onClick={(e) => { e.stopPropagation(); if (!patientView) select(sel) }}
      onDoubleClick={(e) => { e.stopPropagation(); if (!readOnly && onEdit) onEdit() }}
      onKeyDown={(e) => { if (e.key === 'Enter' && !readOnly && onEdit) { e.preventDefault(); onEdit() } }}
    >
      {children}
    </div>
  )
}

export function InlineEdit({ value, onDone, multiline = true }: { value: string; onDone: (v: string | null) => void; multiline?: boolean }) {
  const [v, setV] = useState(value)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  return (
    <textarea
      ref={ref}
      className="inline-edit"
      value={v}
      rows={multiline ? Math.max(2, Math.ceil(v.length / 28)) : 1}
      onChange={(e) => setV(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onDone(v.trim() || null) }
        if (e.key === 'Escape') onDone(null)
      }}
      onBlur={() => onDone(v.trim() || null)}
    />
  )
}

const NEW_PLACEHOLDER: Record<Socket['kind'], string> = {
  condition: 'New condition, e.g. Coeliac disease',
  subtype: 'New subtype or comment',
  goal: 'New goal, in plain language',
  action: 'New action',
  who: 'Name',
}

/** Type a brand-new piece straight into a socket. */
function NewPieceForm({ sock, onClose }: { sock: Socket; onClose: () => void }) {
  const { plan, patient, offerLibSave } = useBoard()
  const [text, setText] = useState('')
  const [spec, setSpec] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const save = () => {
    const t = text.trim()
    if (!t) { onClose(); return }
    const offer = createAt(plan.id, patient.id, sock, t, { specialty: spec })
    if (offer) offerLibSave({ type: offer.type, text: t, forConditions: offer.forConditions, apply: offer.apply })
    onClose()
  }
  const keys = (e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Enter') { e.preventDefault(); save() }
    if (e.key === 'Escape') onClose()
  }
  return (
    <div className={`new-form nf-${sock.kind}`} onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <input ref={ref} value={text} placeholder={NEW_PLACEHOLDER[sock.kind]} onChange={(e) => setText(e.target.value)} onKeyDown={keys} />
      {sock.kind === 'who' && <input value={spec} placeholder="Specialty, e.g. Podiatrist" onChange={(e) => setSpec(e.target.value)} onKeyDown={keys} />}
      <div className="nf-btns">
        <button className="btn small primary" onClick={save} disabled={!text.trim()}>Add</button>
        <button className="btn small ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}

function SocketBox({ sock, label, dropId, className, secondary }: { sock: Socket; label: string; dropId: string; className?: string; secondary?: boolean }) {
  const { readOnly, focusSocket, socket, patientView } = useBoard()
  const { setNodeRef, cls } = useDropZone(dropId, readOnly ? null : socketDrop(sock))
  const [creating, setCreating] = useState(false)
  if (readOnly || patientView) return null
  const focused = socket && JSON.stringify(socket) === JSON.stringify(sock)
  if (creating) return <NewPieceForm sock={sock} onClose={() => setCreating(false)} />
  return (
    <div className={`socket-wrap sw-${sock.kind} ${secondary ? 'secondary' : ''} ${cls.includes('can-drop') ? 'wrap-drop' : ''} ${focused ? 'wrap-focused' : ''}`}>
      <button ref={setNodeRef} className={`socket ${className ?? ''} ${cls} ${focused ? 'focused' : ''}`}
        onClick={(e) => { e.stopPropagation(); focusSocket(focused ? null : sock) }} title="Pick from the palette">
        + {label}
      </button>
      <button className={`new-btn nb-${sock.kind}`} onClick={(e) => { e.stopPropagation(); focusSocket(null); setCreating(true) }} title={`Type a new ${label.toLowerCase()}`}>
        New
      </button>
    </div>
  )
}

// ---------- the board ----------

export function PlanGrid() {
  const { plan, patientView } = useBoard()
  const conditions = useStore((s) => s.conditions)
  const rows = plan.rows.filter((r) => conditions.find((c) => c.id === r.conditionId)?.clinicalStatus === 'active')
  const { activeType } = useBoard()
  return (
    <div className={`grid ${patientView ? 'pv' : ''} ${activeType ? 'dragging' : ''}`}>
      <div className="grid-head">
        <div className="h-cond">{patientView ? 'My health condition' : 'Condition'}</div>
        <div className="h-goal">{patientView ? 'My goals' : 'Goals'}</div>
        <div className="h-action">{patientView ? 'What we will do' : 'Actions'}</div>
        <div className="h-who">{patientView ? 'Who helps' : 'Who'}</div>
      </div>
      {rows.map((r) => <RowGroup key={r.id} row={r} condition={conditions.find((c) => c.id === r.conditionId)!} />)}
      {rows.length === 0 && <div className="empty-board">{patientView ? 'No conditions on the plan yet.' : 'Drag a condition here from the palette or the medical history, or click the socket below.'}</div>}
      <NewRowSocket />
    </div>
  )
}

function NewRowSocket() {
  const { readOnly, patientView, focusSocket, socket } = useBoard()
  const { setNodeRef, cls } = useDropZone('drop-newrow', readOnly ? null : { zone: 'newrow', accepts: ['condition'] })
  const [creating, setCreating] = useState(false)
  if (readOnly || patientView) return null
  const focused = socket?.kind === 'condition'
  return (
    <div ref={setNodeRef} className={`newrow ${cls}`}>
      {creating ? <NewPieceForm sock={{ kind: 'condition' }} onClose={() => setCreating(false)} /> : (
        <div className="socket-wrap sw-condition">
          <button className={`socket s-cond ${focused ? 'focused' : ''}`} onClick={() => focusSocket(focused ? null : { kind: 'condition' })}>+ Add condition</button>
          <button className="new-btn nb-condition" onClick={() => { focusSocket(null); setCreating(true) }} title="Type a new condition">New</button>
        </div>
      )}
    </div>
  )
}

function RowGroup({ row, condition }: { row: PlanRow; condition: Condition }) {
  const { activeType, plan, patientView, offerLibSave, readOnly } = useBoard()
  const showSockets = !readOnly && !patientView
  const [editing, setEditing] = useState(false)
  const [editSub, setEditSub] = useState<string | null>(null)
  const updateCondition = useStore((s) => s.updateCondition)
  const dropData: DropData = { zone: 'row', rowId: row.id, conditionId: condition.id, accepts: ['goal', 'subtype', 'condition'] }
  const { setNodeRef, cls } = useDropZone(`row-${row.id}`, plan.status === 'final' ? null : dropData)
  void activeType

  return (
    <div className="rowgroup">
      <div ref={setNodeRef} className={`cell c-cond ${cls} ${activeType === 'condition' ? 'as-sub' : ''}`}>
        <Piece id={`cond-${row.id}`} data={{ src: 'board', type: 'condition', rowId: row.id, conditionId: condition.id }} className="p-cond"
          sel={{ type: 'condition', id: condition.id }} onEdit={() => setEditing(true)}>
          {editing ? (
            <InlineEdit value={condition.text} onDone={(v) => {
              setEditing(false)
              if (v && v !== condition.text) {
                updateCondition(condition.id, { text: v })
                offerLibSave({ type: 'condition', text: v, fromLibId: condition.libraryId, forConditions: [] })
              }
            }} />
          ) : (
            <>
              <div className="ptext strong">{condition.text}</div>
            </>
          )}
        </Piece>
        <div className="subtypes">
          {condition.subtypes.map((st) => (
            <Piece key={st.id} id={`sub-${st.id}`} data={{ src: 'board', type: 'subtype', conditionId: condition.id, subtypeId: st.id }}
              className="p-sub" sel={{ type: 'subtype', id: st.id, conditionId: condition.id }} onEdit={() => setEditSub(st.id)}>
              {editSub === st.id ? (
                <InlineEdit value={st.text} multiline={false} onDone={(v) => {
                  setEditSub(null)
                  if (v && v !== st.text) {
                    updateCondition(condition.id, { subtypes: condition.subtypes.map((x) => x.id === st.id ? { ...x, text: v } : x) })
                    offerLibSave({ type: 'subtype', text: v, fromLibId: st.libraryId, forConditions: condition.libraryId ? [condition.libraryId] : [] })
                  }
                }} />
              ) : <div className="ptext">{st.text}</div>}
            </Piece>
          ))}
          <SocketBox sock={{ kind: 'subtype', conditionId: condition.id, libConditionId: condition.libraryId }} label="Subtype or comment" dropId={`subs-${condition.id}`} className="s-sub" secondary={condition.subtypes.length > 0} />
        </div>
      </div>
      <div className="goals-col">
        {row.goals.map((g) => <GoalLine key={g.id} goal={g} row={row} condition={condition} />)}
        {showSockets && <div className="goal-line socket-line">
          <SocketBox sock={{ kind: 'goal', rowId: row.id, libConditionId: condition.libraryId }} label="Goal" dropId={`goals-${row.id}`} className="s-goal" />
        </div>}
      </div>
    </div>
  )
}

function GoalLine({ goal, row, condition }: { goal: Goal; row: PlanRow; condition: Condition }) {
  const { activeType, plan, patientView, offerLibSave, readOnly } = useBoard()
  const showSockets = !readOnly && !patientView
  const editPlan = useStore((s) => s.editPlan)
  const [editing, setEditing] = useState(false)
  const data: DropData | null = readOnly ? null
    : activeType === 'goal' ? { zone: 'goals', rowId: row.id, beforeGoalId: goal.id, accepts: ['goal'] }
    : { zone: 'actions', goalId: goal.id, accepts: ['action'] }
  const { setNodeRef, cls } = useDropZone(`goal-${goal.id}`, data)
  const shown = patientView && goal.patientWords ? goal.patientWords : goal.text

  const cycleOutcome = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (readOnly) return
    const order = ['ongoing', 'achieved', 'changed'] as const
    editPlan(plan.id, (p) => {
      const g = findGoal(p, goal.id)!.goal
      g.reviewOutcome = order[(order.indexOf(g.reviewOutcome ?? 'ongoing') + 1) % 3]
    })
  }

  return (
    <div className="goal-line">
      <div ref={setNodeRef} className={`cell c-goal ${cls}`}>
        <Piece id={`goal-${goal.id}`} data={{ src: 'board', type: 'goal', goalId: goal.id }} className="p-goal"
          sel={{ type: 'goal', id: goal.id }} onEdit={() => setEditing(true)}>
          {editing ? (
            <InlineEdit value={patientView ? goal.patientWords ?? '' : goal.text} onDone={(v) => {
              setEditing(false)
              if (patientView) {
                if ((v ?? '') !== (goal.patientWords ?? '')) editPlan(plan.id, (p) => { findGoal(p, goal.id)!.goal.patientWords = v ?? undefined })
                return
              }
              if (v && v !== goal.text) {
                editPlan(plan.id, (p) => { findGoal(p, goal.id)!.goal.text = v })
                offerLibSave({
                  type: 'goal', text: v, fromLibId: goal.libraryId, forConditions: condition.libraryId ? [condition.libraryId] : [],
                  apply: (id) => editPlan(plan.id, (p) => { findGoal(p, goal.id)!.goal.libraryId = id }),
                })
              }
            }} />
          ) : (
            <>
              <div className="ptext">{shown}</div>
              {goal.target && <div className="pmeta">{patientView ? 'Target: ' : ''}{goal.target}</div>}
              {!patientView && goal.patientWords && <div className="pwords">“{goal.patientWords}”</div>}
              {plan.kind === 'review' && goal.reviewOutcome && !patientView && (
                <button className={`outcome o-${goal.reviewOutcome}`} onPointerDown={(e) => e.stopPropagation()} onClick={cycleOutcome} title="Click to change">{goal.reviewOutcome}</button>
              )}
            </>
          )}
        </Piece>
        {patientView && !readOnly && !editing && <button className="pv-words" onClick={() => setEditing(true)}>{goal.patientWords ? 'Edit in my words' : 'Put this in my words'}</button>}
      </div>
      <div className="actions-col">
        {goal.actions.map((a) => <ActionLine key={a.id} action={a} goal={goal} condition={condition} />)}
        {showSockets && <div className="action-line socket-line">
          <SocketBox sock={{ kind: 'action', goalId: goal.id, libConditionId: condition.libraryId }} label="Action" dropId={`actions-${goal.id}`} className="s-action" />
        </div>}
      </div>
    </div>
  )
}

function ActionLine({ action, goal, condition }: { action: Action; goal: Goal; condition: Condition }) {
  const { activeType, plan, patientView, offerLibSave, readOnly } = useBoard()
  const editPlan = useStore((s) => s.editPlan)
  const [editing, setEditing] = useState(false)
  const data: DropData | null = readOnly ? null
    : activeType === 'action' ? { zone: 'actions', goalId: goal.id, beforeActionId: action.id, accepts: ['action'] }
    : { zone: 'who', actionId: action.id, accepts: ['who'] }
  const { setNodeRef, cls } = useDropZone(`action-${action.id}`, data)
  const whoDrop = useDropZone(`who-${action.id}`, readOnly ? null : { zone: 'who', actionId: action.id, accepts: ['who'] })

  return (
    <div className="action-line">
      <div ref={setNodeRef} className={`cell c-action ${cls}`}>
        <Piece id={`action-${action.id}`} data={{ src: 'board', type: 'action', actionId: action.id }} className="p-action"
          sel={{ type: 'action', id: action.id }} onEdit={() => setEditing(true)}>
          {editing ? (
            <InlineEdit value={action.text} onDone={(v) => {
              setEditing(false)
              if (v && v !== action.text) {
                editPlan(plan.id, (p) => { findAction(p, action.id)!.action.text = v })
                offerLibSave({
                  type: 'action', text: v, fromLibId: action.libraryId, forConditions: condition.libraryId ? [condition.libraryId] : [],
                  apply: (id) => editPlan(plan.id, (p) => { findAction(p, action.id)!.action.libraryId = id }),
                })
              }
            }} />
          ) : (
            <>
              <div className="ptext">{action.text}</div>
              <div className="pmeta">
                {!patientView && <span className={`owner ow-${action.ownerType}`}>{action.medicationIds ? 'Medications' : OWNER_LABEL[action.ownerType]}</span>}
                {action.frequency && <span>{action.frequency}</span>}
              </div>
            </>
          )}
        </Piece>
        {action.medicationIds && <ActionMeds action={action} conditionId={condition.id} />}
      </div>
      <div ref={whoDrop.setNodeRef} className={`cell c-who ${whoDrop.cls}`}>
        {action.who.map((w) => {
          const l = whoLabel(w, patientView)
          return (
            <Piece key={w.id} id={`who-${w.id}`} data={{ src: 'board', type: 'who', whoId: w.id }} className="p-who" sel={{ type: 'who', id: w.id }}>
              <div className="ptext">{l.name}{l.sub && <span className="spec"> · {l.sub}</span>}</div>
              {l.extra && <div className="pmeta">{l.extra}</div>}
            </Piece>
          )
        })}
        {action.who.length === 0 && (readOnly || patientView) && <div className="pmeta muted unassigned">Not yet assigned</div>}
        <SocketBox sock={{ kind: 'who', actionId: action.id }} label="Who" dropId={`whos-${action.id}`} className="s-who" secondary={action.who.length > 0} />
      </div>
    </div>
  )
}
