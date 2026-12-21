import { useState } from 'react'
import { planChecks } from '../checks'
import { toFhirBundle } from '../fhir'
import { buildPdf, dobPassword, inArtifact, pdfName, planText, saveFile, type OutCtx } from '../output'
import { useStore } from '../store'
import { fmtDate, Modal } from '../ui'
import { useBoard } from './ctx'

function useOutCtx(): OutCtx {
  const { plan, patient } = useBoard()
  const conditions = useStore((s) => s.conditions)
  const contacts = useStore((s) => s.contacts)
  const users = useStore((s) => s.users)
  const medications = useStore((s) => s.medications)
  return { plan, patient, conditions, contacts, users, medications }
}

export function FinaliseDialog({ onClose, onShare }: { onClose: () => void; onShare: () => void }) {
  const { plan, patient } = useBoard()
  const ctx = useOutCtx()
  const me = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!)
  const { editPlan, toast } = useStore.getState()
  const checks = planChecks(plan, patient, ctx.conditions, ctx.contacts)
  const blocking = checks.filter((c) => !c.ok && c.blocking)
  const isGp = me.role === 'gp'

  return (
    <Modal title={isGp ? 'Finalise plan' : 'Send to GP'} onClose={onClose}>
      <ul className="checklist">
        {checks.map((c, i) => (
          <li key={i} className={c.ok ? 'ok' : c.blocking ? 'bad' : 'warn'}>
            <span className="mark" aria-hidden>{c.ok ? '✓' : c.blocking ? '✕' : '!'}</span>{c.text}
          </li>
        ))}
      </ul>
      <label className="check">
        <input type="checkbox" checked={plan.consentShare} onChange={(e) => editPlan(plan.id, (p) => { p.consentShare = e.target.checked })} />
        Patient agrees to the plan and consents to sharing it with the care team
      </label>
      <label className="check">
        <input type="checkbox" checked={plan.copyOffered} onChange={(e) => editPlan(plan.id, (p) => { p.copyOffered = e.target.checked })} />
        Copy offered to the patient{patient.carer ? ` and carer (${patient.carer})` : ''}
      </label>
      <p className="small muted">Review date: {fmtDate(plan.reviewDate)}. The GP stays responsible for the plan's clinical content and the MBS claim.</p>
      <div className="modal-foot">
        {isGp ? (
          <button className="btn primary" disabled={blocking.length > 0} onClick={() => {
            editPlan(plan.id, (p) => { p.status = 'final'; p.finalisedBy = me.id; p.finalisedAt = new Date().toISOString() })
            toast('Plan finalised and signed')
            onShare()
          }}>{blocking.length ? `Fix ${blocking.length} item${blocking.length > 1 ? 's' : ''} first` : 'Finalise and sign'}</button>
        ) : (
          <button className="btn primary" onClick={() => {
            editPlan(plan.id, (p) => { p.status = 'ready' })
            toast('Marked ready for GP. It now shows in the GP’s list.')
            onClose()
          }}>Mark ready for GP</button>
        )}
      </div>
    </Modal>
  )
}

export function ShareDialog({ onClose }: { onClose: () => void }) {
  const { plan, patient } = useBoard()
  const ctx = useOutCtx()
  const { editPlan, toast } = useStore.getState()
  const [protect, setProtect] = useState(true)
  const [text, setText] = useState<string | null>(null)

  const pdf = async (patientCopy: boolean) => {
    const doc = buildPdf(ctx, { patientCopy, password: protect ? dobPassword(patient.birthDate) : undefined })
    const ok = await saveFile(pdfName(ctx, patientCopy), doc.output('blob'))
    if (!ok) toast(inArtifact() ? 'The PDF was not saved. If no save prompt appeared, open the artifact page itself in a browser.' : 'The download was cancelled', { kind: 'warn' })
  }
  const fhir = async () => {
    const json = JSON.stringify(toFhirBundle(plan, patient, ctx.conditions, ctx.contacts, ctx.users, ctx.medications), null, 2)
    const ok = await saveFile(`GPCCMP_${patient.family}_${plan.created.slice(0, 10)}_fhir.json`, new Blob([json], { type: 'application/fhir+json' }))
    if (!ok) { setText(json); toast('Showing the FHIR Bundle to copy instead', { kind: 'warn' }) }
  }
  const copy = async () => {
    const t = planText(ctx)
    try { await navigator.clipboard.writeText(t); toast('Plan copied. Paste it into the clinical notes.') } catch { setText(t) }
  }

  const subject = 'Your GP care plan'
  const body = `Dear ${patient.given},\n\nPlease find attached a copy of your GP Chronic Condition Management Plan.${protect ? ' The PDF is protected with your date of birth (DDMMYYYY).' : ''}\n\nYour next review is due on ${fmtDate(plan.reviewDate)}.\n\nThis email is not monitored for urgent matters. If you have urgent symptoms, call the practice, or 000 in an emergency.\n\nKind regards,\nThe practice`
  const mailto = `mailto:${encodeURIComponent(patient.email ?? '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  return (
    <Modal title="PDF and email" onClose={onClose} wide>
      {plan.status !== 'final' && <div className="banner warn">This plan is not finalised yet, so the PDF is marked DRAFT.</div>}
      <label className="check"><input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} /> Password-protect PDFs with the patient’s date of birth (DDMMYYYY)</label>
      <div className="share-grid">
        <section>
          <h4>Print or save</h4>
          <button className="btn" onClick={() => pdf(false)}>Download plan PDF</button>
          <button className="btn" onClick={() => pdf(true)}>Download patient copy PDF</button>
          <p className="small muted">The plan PDF is the four-column table with history, consent and signature lines. The patient copy uses plain language and shows phone numbers instead of provider numbers.</p>
        </section>
        <section>
          <h4>Email to patient</h4>
          <label className="check"><input type="checkbox" checked={plan.consentEmail} onChange={(e) => editPlan(plan.id, (p) => { p.consentEmail = e.target.checked })} /> Patient consents to receiving the plan by email</label>
          <p className="small">To: <b>{patient.email || 'no email on file'}</b></p>
          {plan.consentEmail && patient.email
            ? <a className="btn primary" href={mailto} target="_blank" rel="noreferrer" onClick={() => editPlan(plan.id, (p) => { p.emailedAt = new Date().toISOString() })}>Open email to patient</a>
            : <button className="btn" disabled>Open email to patient</button>}
          <p className="small muted">Opens your own email program with the address and message filled in. Attach the patient copy PDF you downloaded. {plan.emailedAt && <>Last opened {fmtDate(plan.emailedAt)}.</>}</p>
        </section>
        <section>
          <h4>Clinical record</h4>
          <button className="btn" onClick={copy}>Copy as text for clinical notes</button>
          <button className="btn" onClick={fhir}>Export FHIR Bundle (JSON)</button>
          <p className="small muted">The FHIR export uses CarePlan, Condition, Goal, ServiceRequest, PractitionerRole and Consent, following AU Core.</p>
        </section>
      </div>
      {text && <textarea className="copy-box" readOnly value={text} rows={12} onFocus={(e) => e.target.select()} />}
    </Modal>
  )
}
