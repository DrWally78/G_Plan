import { useState } from 'react'
import { MED_NAMES } from '../seed'
import { findAction, uid, useStore } from '../store'
import type { Action, Medication } from '../types'
import { useBoard } from './ctx'

export const medLabel = (m: Medication) => `${m.name}${m.strength ? ` ${m.strength}` : ''}`

const stop = (e: React.SyntheticEvent) => e.stopPropagation()

function MedForm({ initial, onSave, onCancel, compact }: { initial?: Medication; onSave: (m: Omit<Medication, 'id' | 'patientId' | 'status'>) => void; onCancel: () => void; compact?: boolean }) {
  const { patient } = useBoard()
  const conditions = useStore((s) => s.conditions)
  const mine = conditions.filter((c) => c.patientId === patient.id && c.clinicalStatus === 'active')
  const [name, setName] = useState(initial?.name ?? '')
  const [strength, setStrength] = useState(initial?.strength ?? '')
  const [directions, setDirections] = useState(initial?.directions ?? '')
  const [conditionId, setConditionId] = useState(initial?.conditionId ?? '')
  const save = () => name.trim() && onSave({ name: name.trim(), strength: strength.trim() || undefined, directions: directions.trim() || undefined, conditionId: conditionId || undefined })
  const keys = (e: React.KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); save() } if (e.key === 'Escape') onCancel() }
  return (
    <div className={`med-form ${compact ? 'compact' : ''}`} onPointerDown={stop} onClick={stop}>
      <input list="med-names" autoFocus placeholder="Medication" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={keys} />
      <input placeholder="Strength, e.g. 5 mg" value={strength} onChange={(e) => setStrength(e.target.value)} onKeyDown={keys} />
      <input placeholder="Directions, e.g. 1 tablet in the morning" value={directions} onChange={(e) => setDirections(e.target.value)} onKeyDown={keys} />
      {!compact && (
        <select value={conditionId} onChange={(e) => setConditionId(e.target.value)}>
          <option value="">For: not linked</option>
          {mine.map((c) => <option key={c.id} value={c.id}>For: {c.text}</option>)}
        </select>
      )}
      <div className="nf-btns">
        <button className="btn small primary" disabled={!name.trim()} onClick={save}>{initial ? 'Save' : 'Add'}</button>
        <button className="btn small ghost" onClick={onCancel}>Cancel</button>
      </div>
      <datalist id="med-names">{MED_NAMES.map((n) => <option key={n} value={n} />)}</datalist>
    </div>
  )
}

/** Medication picker shown inside a "take medications" action on the board. */
export function ActionMeds({ action, conditionId }: { action: Action; conditionId: string }) {
  const { plan, patient, readOnly, patientView } = useBoard()
  const all = useStore((s) => s.medications)
  const { editPlan, upsertMedication } = useStore.getState()
  const [adding, setAdding] = useState(false)
  const meds = all.filter((m) => m.patientId === patient.id)
  const picked = (action.medicationIds ?? []).map((id) => meds.find((m) => m.id === id)).filter(Boolean) as Medication[]
  const available = meds.filter((m) => m.status === 'active' && !action.medicationIds?.includes(m.id))
    .sort((a, b) => Number(b.conditionId === conditionId) - Number(a.conditionId === conditionId))
  const setIds = (ids: string[]) => editPlan(plan.id, (p) => { findAction(p, action.id)!.action.medicationIds = ids })

  return (
    <div className="action-meds" onPointerDown={stop} onClick={stop} onDoubleClick={stop}>
      {picked.map((m) => (
        <div key={m.id} className={`med-chip ${m.status === 'stopped' ? 'stopped' : ''}`}>
          <span><b>{medLabel(m)}</b>{m.directions && <span className="med-dir"> · {m.directions}</span>}{m.status === 'stopped' && ' (stopped)'}</span>
          {!readOnly && !patientView && <button className="icon-btn x" aria-label={`Remove ${m.name}`} onClick={() => setIds(action.medicationIds!.filter((x) => x !== m.id))}>×</button>}
        </div>
      ))}
      {!picked.length && (readOnly || patientView) && <div className="pmeta">No medications selected</div>}
      {!readOnly && !patientView && (adding ? (
        <MedForm compact onCancel={() => setAdding(false)} onSave={(v) => {
          const id = uid('m')
          upsertMedication({ ...v, id, patientId: patient.id, status: 'active', conditionId, startDate: new Date().toISOString().slice(0, 10) })
          setIds([...(action.medicationIds ?? []), id])
          setAdding(false)
        }} />
      ) : (
        <select className="med-select" value="" onChange={(e) => {
          if (e.target.value === '__new') setAdding(true)
          else if (e.target.value) setIds([...(action.medicationIds ?? []), e.target.value])
        }}>
          <option value="">+ Select medication…</option>
          {available.map((m) => <option key={m.id} value={m.id}>{medLabel(m)}</option>)}
          <option value="__new">New medication…</option>
        </select>
      ))}
    </div>
  )
}

/** The patient's regular medication list, shown under the board. */
export function MedicationPanel() {
  const { plan, patient, readOnly, patientView } = useBoard()
  const all = useStore((s) => s.medications)
  const conditions = useStore((s) => s.conditions)
  const { upsertMedication, deleteMedication } = useStore.getState()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [showStopped, setShowStopped] = useState(false)
  const meds = all.filter((m) => m.patientId === patient.id)
  const shown = meds.filter((m) => showStopped || m.status === 'active')
  const onPlan = new Set(plan.rows.flatMap((r) => r.goals.flatMap((g) => g.actions.flatMap((a) => a.medicationIds ?? []))))
  const cname = (id?: string) => conditions.find((c) => c.id === id)?.text ?? ''
  const canEdit = !readOnly && !patientView

  return (
    <section className="meds-panel" onClick={stop}>
      <div className="meds-head">
        <h3>{patientView ? 'My regular medicines' : 'Regular medications'}</h3>
        {!patientView && meds.some((m) => m.status === 'stopped') && (
          <label className="check small"><input type="checkbox" checked={showStopped} onChange={(e) => setShowStopped(e.target.checked)} /> Show stopped</label>
        )}
        {canEdit && !adding && <button className="btn small" onClick={() => setAdding(true)}>+ Add medication</button>}
      </div>
      {adding && <MedForm onCancel={() => setAdding(false)} onSave={(v) => { upsertMedication({ ...v, id: uid('m'), patientId: patient.id, status: 'active', startDate: new Date().toISOString().slice(0, 10) }); setAdding(false) }} />}
      {shown.length ? (
        <table className="table meds-table">
          <thead><tr><th>Medication</th><th>Directions</th><th>For</th>{!patientView && <th>On plan</th>}{canEdit && <th></th>}</tr></thead>
          <tbody>
            {shown.map((m) => editing === m.id ? (
              <tr key={m.id}><td colSpan={5}>
                <MedForm initial={m} onCancel={() => setEditing(null)} onSave={(v) => { upsertMedication({ ...m, ...v }); setEditing(null) }} />
              </td></tr>
            ) : (
              <tr key={m.id} className={m.status === 'stopped' ? 'stopped' : ''}>
                <td><b>{medLabel(m)}</b>{m.status === 'stopped' && <span className="muted small"> (stopped)</span>}</td>
                <td>{m.directions}</td>
                <td className="small">{cname(m.conditionId)}</td>
                {!patientView && <td className="small">{onPlan.has(m.id) ? '✓' : ''}</td>}
                {canEdit && (
                  <td className="nowrap">
                    <button className="btn small ghost" onClick={() => setEditing(m.id)}>Edit</button>
                    <button className="btn small ghost" onClick={() => upsertMedication({ ...m, status: m.status === 'active' ? 'stopped' : 'active' })}>{m.status === 'active' ? 'Stop' : 'Restart'}</button>
                    {m.status === 'stopped' && <button className="btn small ghost danger" onClick={() => deleteMedication(m.id)}>Delete</button>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted small">No regular medications recorded.</p>}
      {!patientView && <p className="muted small">Add the “Take medications” action from the palette to link medications to a goal.</p>}
    </section>
  )
}
