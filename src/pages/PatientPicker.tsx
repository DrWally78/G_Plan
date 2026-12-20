import { useState } from 'react'
import { useStore } from '../store'
import type { Patient } from '../types'
import { Field, fmtDate, Modal } from '../ui'

export function PatientPicker({ mode }: { mode: 'new' | 'review' }) {
  const patients = useStore((s) => s.patients)
  const plans = useStore((s) => s.plans)
  const { go, createPlan, startReview, toast } = useStore.getState()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)

  const latestFinal = (pid: string) => plans.filter((p) => p.patientId === pid && p.status === 'final').sort((a, b) => b.created.localeCompare(a.created))[0]
  const openDraft = (pid: string) => plans.find((p) => p.patientId === pid && p.status !== 'final')
  const list = patients.filter((p) => `${p.given} ${p.family}`.toLowerCase().includes(q.toLowerCase()))

  const choose = (p: Patient) => {
    const draft = openDraft(p.id)
    if (draft) { go({ name: 'board', planId: draft.id }); toast('This patient already has a plan in progress, so it has been opened.'); return }
    if (mode === 'review') {
      const last = latestFinal(p.id)
      if (!last) { toast('No final plan to review yet. Starting a new plan.'); go({ name: 'board', planId: createPlan(p.id) }); return }
      go({ name: 'board', planId: startReview(last.id) })
      toast('Review started from the last plan. Mark each goal achieved, ongoing or changed.')
      return
    }
    go({ name: 'board', planId: createPlan(p.id) })
  }

  return (
    <div className="page narrow">
      <button className="btn ghost small" onClick={() => go({ name: 'home' })}>← Home</button>
      <h2>{mode === 'new' ? 'New plan: choose a patient' : 'Review plan: choose a patient'}</h2>
      <div className="row-flex">
        <input className="search" placeholder="Search patients…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        <button className="btn" onClick={() => setAdding(true)}>+ New patient</button>
      </div>
      <ul className="list big">
        {list.map((p) => {
          const last = latestFinal(p.id)
          const draft = openDraft(p.id)
          return (
            <li key={p.id}>
              <span>
                <b>{p.given} {p.family}</b> <span className="muted small">DOB {fmtDate(p.birthDate)}{p.myMedicare ? ' · MyMedicare' : ''}{p.atsi ? ' · Aboriginal and/or Torres Strait Islander' : ''}</span><br />
                <span className="small muted">{draft ? 'Plan in progress' : last ? `Last plan ${fmtDate(last.created)}, review ${fmtDate(last.reviewDate)}` : 'No plan yet'}</span>
              </span>
              <button className="btn primary small" onClick={() => choose(p)}>{draft ? 'Open draft' : mode === 'review' && last ? 'Start review' : 'Start plan'}</button>
            </li>
          )
        })}
      </ul>
      {adding && <NewPatient onClose={() => setAdding(false)} onCreated={(id) => { setAdding(false); go({ name: 'board', planId: createPlan(id) }) }} />}
    </div>
  )
}

function NewPatient({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const addPatient = useStore((s) => s.addPatient)
  const [p, setP] = useState<Omit<Patient, 'id'>>({ given: '', family: '', birthDate: '', gender: 'unknown', myMedicare: true })
  const set = (patch: Partial<Patient>) => setP({ ...p, ...patch })
  return (
    <Modal title="New patient (use made-up details)" onClose={onClose}>
      <div className="row2">
        <Field label="Given name"><input value={p.given} onChange={(e) => set({ given: e.target.value })} /></Field>
        <Field label="Family name"><input value={p.family} onChange={(e) => set({ family: e.target.value })} /></Field>
      </div>
      <div className="row2">
        <Field label="Date of birth"><input type="date" value={p.birthDate} onChange={(e) => set({ birthDate: e.target.value })} /></Field>
        <Field label="Gender">
          <select value={p.gender} onChange={(e) => set({ gender: e.target.value as Patient['gender'] })}>
            <option value="female">Female</option><option value="male">Male</option><option value="other">Other</option><option value="unknown">Not stated</option>
          </select>
        </Field>
      </div>
      <div className="row2">
        <Field label="Medicare number"><input value={p.medicare ?? ''} onChange={(e) => set({ medicare: e.target.value })} /></Field>
        <Field label="Email"><input type="email" value={p.email ?? ''} onChange={(e) => set({ email: e.target.value })} /></Field>
      </div>
      <Field label="Carer"><input value={p.carer ?? ''} onChange={(e) => set({ carer: e.target.value })} /></Field>
      <label className="check"><input type="checkbox" checked={!!p.myMedicare} onChange={(e) => set({ myMedicare: e.target.checked })} /> Registered in MyMedicare at this practice</label>
      <label className="check"><input type="checkbox" checked={!!p.atsi} onChange={(e) => set({ atsi: e.target.checked })} /> Aboriginal and/or Torres Strait Islander</label>
      <div className="modal-foot">
        <button className="btn primary" disabled={!p.given || !p.family || !p.birthDate} onClick={() => onCreated(addPatient(p))}>Create and start plan</button>
      </div>
    </Modal>
  )
}
