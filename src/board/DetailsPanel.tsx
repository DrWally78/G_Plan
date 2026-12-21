import { findAction, findGoal, findWho, useStore } from '../store'
import { moveRow } from '../planOps'
import { STATUS_LABEL, type OwnerType, type ReviewOutcome } from '../types'
import { Field, fmtDate } from '../ui'
import { useBoard } from './ctx'
import { whoLabel } from './PlanGrid'

export function DetailsPanel() {
  const { selected, plan, readOnly, select } = useBoard()
  const editPlan = useStore((s) => s.editPlan)
  const conditions = useStore((s) => s.conditions)
  const contacts = useStore((s) => s.contacts)
  const update = useStore((s) => s.updateCondition)

  if (!selected) {
    return (
      <aside className="details">
        <h3>Details</h3>
        <p className="muted small">Click a piece to see and edit its details here. Double-click a piece to change its wording on the board.</p>
        <h4>Shortcuts</h4>
        <ul className="small muted tips">
          <li>Click an empty socket, then click a palette block to place it.</li>
          <li>Type in the palette search and press Enter to place the first match.</li>
          <li>Drag a piece onto the palette to delete it.</li>
          <li>Drag a condition up to the medical history to make it inactive.</li>
          <li>Drop a condition onto another condition to make it a subtype.</li>
          <li>Ctrl+Z undo, Ctrl+Shift+Z redo.</li>
        </ul>
      </aside>
    )
  }

  const ro = readOnly
  let body: React.ReactNode = null

  if (selected.type === 'condition') {
    const c = conditions.find((x) => x.id === selected.id)
    if (!c) return null
    body = (
      <>
        <Field label="Condition"><input disabled={ro} value={c.text} onChange={(e) => update(c.id, { text: e.target.value })} /></Field>
        <p className="small muted">{STATUS_LABEL[c.clinicalStatus]}{c.onsetDate && ` · since ${fmtDate(c.onsetDate)}`}</p>
        <div className="row2">
          <Field label="SNOMED CT-AU code"><input disabled={ro} value={c.code?.code ?? ''} onChange={(e) => update(c.id, { code: { system: 'http://snomed.info/sct', code: e.target.value, display: c.text } })} /></Field>
          <Field label="Onset"><input disabled={ro} type="date" value={c.onsetDate ?? ''} onChange={(e) => update(c.id, { onsetDate: e.target.value || undefined })} /></Field>
        </div>
        <Field label="Comment"><textarea disabled={ro} rows={3} value={c.note ?? ''} onChange={(e) => update(c.id, { note: e.target.value })} /></Field>
        {!ro && (() => {
          const row = plan.rows.find((r) => r.conditionId === c.id)
          return row && (
            <div className="row-flex">
              <button className="btn small" onClick={() => moveRow(plan.id, row.id, -1)}>Move up</button>
              <button className="btn small" onClick={() => moveRow(plan.id, row.id, 1)}>Move down</button>
            </div>
          )
        })()}
      </>
    )
  } else if (selected.type === 'subtype') {
    const c = conditions.find((x) => x.id === selected.conditionId)
    const st = c?.subtypes.find((x) => x.id === selected.id)
    if (!c || !st) return null
    body = <Field label={`Subtype of ${c.text}`}><input disabled={ro} value={st.text} onChange={(e) => update(c.id, { subtypes: c.subtypes.map((x) => x.id === st.id ? { ...x, text: e.target.value } : x) })} /></Field>
  } else if (selected.type === 'goal') {
    const f = findGoal(plan, selected.id)
    if (!f) return null
    const g = f.goal
    const set = (patch: Partial<typeof g>) => editPlan(plan.id, (p) => { Object.assign(findGoal(p, g.id)!.goal, patch) }, `g-${g.id}-${Object.keys(patch)[0]}`)
    body = (
      <>
        <Field label="Goal"><textarea disabled={ro} rows={2} value={g.text} onChange={(e) => set({ text: e.target.value })} /></Field>
        <Field label="Target (measure and value)"><input disabled={ro} value={g.target ?? ''} placeholder="e.g. HbA1c ≤ 53 mmol/mol" onChange={(e) => set({ target: e.target.value || undefined })} /></Field>
        <Field label="Target date"><input disabled={ro} type="date" value={g.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || undefined })} /></Field>
        <Field label="Patient's own words"><textarea disabled={ro} rows={2} value={g.patientWords ?? ''} placeholder="Shown in patient view and on the patient copy" onChange={(e) => set({ patientWords: e.target.value || undefined })} /></Field>
        {plan.kind === 'review' && (
          <Field label="At this review">
            <select disabled={ro} value={g.reviewOutcome ?? 'ongoing'} onChange={(e) => set({ reviewOutcome: e.target.value as ReviewOutcome })}>
              <option value="ongoing">Ongoing</option><option value="achieved">Achieved</option><option value="changed">Changed</option>
            </select>
          </Field>
        )}
      </>
    )
  } else if (selected.type === 'action') {
    const f = findAction(plan, selected.id)
    if (!f) return null
    const a = f.action
    const set = (patch: Partial<typeof a>) => editPlan(plan.id, (p) => { Object.assign(findAction(p, a.id)!.action, patch) }, `a-${a.id}-${Object.keys(patch)[0]}`)
    body = (
      <>
        <Field label="Action"><textarea disabled={ro} rows={2} value={a.text} onChange={(e) => set({ text: e.target.value })} /></Field>
        <Field label="Who owns it">
          <select disabled={ro} value={a.ownerType} onChange={(e) => set({ ownerType: e.target.value as OwnerType })}>
            <option value="patient">Patient</option><option value="practice">Practice</option><option value="referral">Referral</option>
          </select>
        </Field>
        <Field label="Frequency"><input disabled={ro} value={a.frequency ?? ''} placeholder="e.g. 3-monthly" onChange={(e) => set({ frequency: e.target.value || undefined })} /></Field>
        <Field label="Notes"><textarea disabled={ro} rows={2} value={a.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} /></Field>
        <p className="small muted">Who: {a.who.map((w) => whoLabel(w).name).join(', ') || 'nobody yet'}</p>
      </>
    )
  } else if (selected.type === 'who') {
    const f = findWho(plan, selected.id)
    if (!f) return null
    const w = f.who
    const c = w.kind === 'contact' ? contacts.find((x) => x.id === w.contactId) : undefined
    body = c ? (
      <dl className="contact-card">
        <dt>Name</dt><dd>{c.name}</dd>
        <dt>Specialty</dt><dd>{c.specialty}</dd>
        {c.organisation && <><dt>Organisation</dt><dd>{c.organisation}</dd></>}
        {c.providerNumber && <><dt>Provider no.</dt><dd>{c.providerNumber}</dd></>}
        {c.phone && <><dt>Phone</dt><dd>{c.phone}</dd></>}
        {c.fax && <><dt>Fax</dt><dd>{c.fax}</dd></>}
        {c.email && <><dt>Email</dt><dd>{c.email}</dd></>}
        <dt>Allied health</dt><dd>{c.alliedHealth ? 'Yes, counts toward the MBS cap' : 'No'}</dd>
      </dl>
    ) : <p>{whoLabel(w).name}</p>
  }

  return (
    <aside className="details">
      <div className="details-head">
        <h3>{selected.type === 'who' ? 'Who' : selected.type[0].toUpperCase() + selected.type.slice(1)}</h3>
        <button className="icon-btn" onClick={() => select(null)} aria-label="Close details">×</button>
      </div>
      {body}
    </aside>
  )
}
