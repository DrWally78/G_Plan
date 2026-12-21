import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useState } from 'react'
import { useStore } from '../store'
import { STATUS_LABEL, type ClinicalStatus, type Condition } from '../types'
import { Field, Modal, fmtDate } from '../ui'
import { useBoard } from './ctx'
import { placeCondition } from '../planOps'

function Chip({ c, onBoard, parent, onMenu }: { c: Condition; onBoard: boolean; parent?: Condition; onMenu: () => void }) {
  const { readOnly, patientView } = useBoard()
  const draggable = !readOnly && !onBoard && !patientView
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `hist-${c.id}`, data: { src: 'history', type: 'condition', conditionId: c.id }, disabled: !draggable })
  const active = c.clinicalStatus === 'active'
  return (
    <div ref={setNodeRef} {...(draggable ? listeners : {})} {...attributes} role="button" tabIndex={0}
      className={`chip ${active ? 'solid' : 'dashed'} ${onBoard || parent ? 'on-board' : ''} ${isDragging ? 'dragging' : ''}`}
      onClick={onMenu} onKeyDown={(e) => { if (e.key === 'Enter') onMenu() }}
      title={active ? (onBoard ? 'On the plan. Click for options.' : 'Active, not on the plan yet. Drag onto the board.') : `${STATUS_LABEL[c.clinicalStatus]}. Drag onto the board to make it active.`}>
      <span>{c.text}</span>
      {!active && <span className="chip-status">{STATUS_LABEL[c.clinicalStatus].toLowerCase()}{c.abatementDate ? ` ${c.abatementDate.slice(0, 4)}` : ''}</span>}
      {active && !onBoard && parent && <span className="chip-status">under {parent.text}</span>}
      {active && !onBoard && !parent && !patientView && <span className="chip-status">not on plan</span>}
    </div>
  )
}

export function HistoryPanel() {
  const { plan, patient, readOnly, patientView } = useBoard()
  const all = useStore((s) => s.conditions)
  const conditions = all.filter((c) => c.patientId === patient.id)
  const [menu, setMenu] = useState<Condition | null>(null)
  const [adding, setAdding] = useState(false)
  const { setNodeRef, isOver, active } = useDroppable({ id: 'history', data: { zone: 'history', accepts: ['condition'] } })
  const dragCond = active?.data.current?.src === 'board' && active.data.current.type === 'condition'
  const onBoard = (c: Condition) => c.clinicalStatus === 'active' && plan.rows.some((r) => r.conditionId === c.id)
  // a condition dropped onto another one lives on the plan as that condition's subtype
  const parentOf = (c: Condition) => conditions.find((p) => p.id !== c.id && onBoard(p) &&
    p.subtypes.some((st) => st.fromConditionId === c.id || (!!c.libraryId && st.libraryId === c.libraryId)))
  const sorted = [...conditions].sort((a, b) => Number(b.clinicalStatus === 'active') - Number(a.clinicalStatus === 'active'))

  return (
    <section ref={setNodeRef} className={`history ${dragCond ? 'can-drop' : ''} ${dragCond && isOver ? 'is-over' : ''}`}>
      <div className="history-head">
        <h3>{patientView ? 'My health history' : 'Medical history'}</h3>
        {!patientView && <span className="muted small">Solid = active · dashed = inactive (prints on the plan) · drag a chip onto the board to make it active</span>}
        {!readOnly && !patientView && <button className="btn small ghost" onClick={() => setAdding(true)}>+ Add to history</button>}
      </div>
      <div className="chips">
        {sorted.map((c) => <Chip key={c.id} c={c} onBoard={onBoard(c)} parent={parentOf(c)} onMenu={() => !patientView && setMenu(c)} />)}
        {dragCond && <div className="chip dashed drop-hint">Drop here to make inactive</div>}
      </div>
      {menu && <ConditionMenu c={menu} onBoard={onBoard(menu)} onClose={() => setMenu(null)} />}
      {adding && <AddHistory onClose={() => setAdding(false)} />}
    </section>
  )
}

export function InactivateDialog({ c, onClose }: { c: Condition; onClose: () => void }) {
  const setStatus = useStore((s) => s.setConditionStatus)
  const toast = useStore((s) => s.toast)
  const reasons: ClinicalStatus[] = ['resolved', 'remission', 'inactive']
  return (
    <Modal title={`Make ${c.text} inactive`} onClose={onClose}>
      <p>Its subtypes, goals, actions and Who pieces are kept but hidden from the board and the printed plan. Reactivating brings the row back as it was.</p>
      <div className="stack-btns">
        {reasons.map((r) => (
          <button key={r} className="btn" onClick={() => { setStatus(c.id, r); toast(`${c.text} marked ${STATUS_LABEL[r].toLowerCase()}`); onClose() }}>{STATUS_LABEL[r]}</button>
        ))}
      </div>
    </Modal>
  )
}

function ConditionMenu({ c, onBoard, onClose }: { c: Condition; onBoard: boolean; onClose: () => void }) {
  const { plan, readOnly } = useBoard()
  const [inact, setInact] = useState(false)
  const update = useStore((s) => s.updateCondition)
  if (inact) return <InactivateDialog c={c} onClose={onClose} />
  return (
    <Modal title={c.text} onClose={onClose}>
      <p className="muted">
        {STATUS_LABEL[c.clinicalStatus]}
        {c.onsetDate && ` · since ${fmtDate(c.onsetDate)}`}
        {c.abatementDate && c.clinicalStatus !== 'active' && ` · inactive from ${fmtDate(c.abatementDate)}`}
        {c.code && ` · SNOMED CT-AU ${c.code.code}`}
      </p>
      {c.subtypes.length > 0 && <p>{c.subtypes.map((s) => s.text).join(', ')}</p>}
      {!readOnly && (
        <div className="stack-btns">
          {c.clinicalStatus === 'active' && !onBoard && <button className="btn primary" onClick={() => { placeCondition(plan.id, c.id); onClose() }}>Add to the plan</button>}
          {c.clinicalStatus === 'active' && <button className="btn" onClick={() => setInact(true)}>Make inactive…</button>}
          {c.clinicalStatus !== 'active' && <button className="btn primary" onClick={() => { placeCondition(plan.id, c.id); onClose() }}>Reactivate and add to the plan</button>}
          {c.clinicalStatus !== 'active' && (
            <Field label="Onset">
              <input type="date" value={c.onsetDate ?? ''} onChange={(e) => update(c.id, { onsetDate: e.target.value || undefined })} />
            </Field>
          )}
        </div>
      )}
    </Modal>
  )
}

function AddHistory({ onClose }: { onClose: () => void }) {
  const { patient } = useBoard()
  const allLib = useStore((s) => s.library)
  const library = allLib.filter((x) => x.type === 'condition')
  const addCondition = useStore((s) => s.addCondition)
  const [libId, setLibId] = useState('')
  const [text, setText] = useState('')
  const [status, setStatus] = useState<ClinicalStatus>('resolved')
  const [onset, setOnset] = useState('')
  const [end, setEnd] = useState('')
  const save = () => {
    const it = library.find((x) => x.id === libId)
    const t = it?.text ?? text.trim()
    if (!t) return
    addCondition({ patientId: patient.id, libraryId: it?.id, text: t, code: it?.code, clinicalStatus: status, onsetDate: onset || undefined, abatementDate: status === 'active' ? undefined : end || undefined, subtypes: [] })
    onClose()
  }
  return (
    <Modal title="Add to medical history" onClose={onClose}>
      <Field label="From the library">
        <select value={libId} onChange={(e) => setLibId(e.target.value)}>
          <option value="">Type my own below…</option>
          {library.map((l) => <option key={l.id} value={l.id}>{l.text}</option>)}
        </select>
      </Field>
      {!libId && <Field label="Condition, operation or past episode"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Appendicectomy" /></Field>}
      <Field label="Status">
        <select value={status} onChange={(e) => setStatus(e.target.value as ClinicalStatus)}>
          {(Object.keys(STATUS_LABEL) as ClinicalStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </Field>
      <div className="row2">
        <Field label="Onset"><input type="date" value={onset} onChange={(e) => setOnset(e.target.value)} /></Field>
        {status !== 'active' && <Field label="Inactive from"><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>}
      </div>
      <div className="modal-foot"><button className="btn primary" onClick={save}>Add</button></div>
    </Modal>
  )
}
