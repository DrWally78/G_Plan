import { useState } from 'react'
import { useStore } from '../store'
import { PLAN_STATUS_LABEL } from '../types'
import { fmtDate } from '../ui'

const MENU = [
  { id: 'new', title: 'New Plan', text: 'Start a GPCCMP for a patient', cls: 'm-cond' },
  { id: 'review', title: 'Review Plan', text: 'Open the last plan and mark each goal', cls: 'm-goal' },
  { id: 'library', title: 'Library', text: 'Conditions, subtypes, goals and actions', cls: 'm-action' },
  { id: 'contacts', title: 'Address book', text: 'The practice care team and services', cls: 'm-who' },
] as const

export function Home() {
  const { go, startReview, toast } = useStore.getState()
  const plans = useStore((s) => s.plans)
  const patients = useStore((s) => s.patients)
  const users = useStore((s) => s.users)
  const me = useStore((s) => s.currentUserId)
  const [q, setQ] = useState('')

  const pname = (id: string) => { const p = patients.find((x) => x.id === id); return p ? `${p.given} ${p.family}` : '' }
  const latestFinal = (pid: string) => plans.filter((p) => p.patientId === pid && p.status === 'final').sort((a, b) => b.created.localeCompare(a.created))[0]
  const hasNewer = (planId: string, pid: string) => plans.some((p) => p.patientId === pid && p.previousPlanId === planId)
  const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)
  const due = patients.map((p) => latestFinal(p.id)).filter((p) => p && p.reviewDate <= soon && !hasNewer(p.id, p.patientId))
  const drafts = plans.filter((p) => p.status !== 'final').sort((a, b) => (a.status === 'ready' ? -1 : 1) - (b.status === 'ready' ? -1 : 1))
  const found = q.trim() ? patients.filter((p) => `${p.given} ${p.family}`.toLowerCase().includes(q.toLowerCase())) : []

  return (
    <div className="page home">
      <section className="menu">
        {MENU.map((m) => (
          <button key={m.id} className={`menu-tile ${m.cls}`} onClick={() => {
            if (m.id === 'new' || m.id === 'review') go({ name: 'pick', mode: m.id })
            else go({ name: m.id })
          }}>
            <span className="mt-title">{m.title}</span>
            <span className="mt-text">{m.text}</span>
          </button>
        ))}
      </section>
      <section className="today">
        <div className="card">
          <h3>Find a patient</h3>
          <input className="search" placeholder="Search by name…" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="list">
            {found.map((p) => {
              const last = plans.filter((x) => x.patientId === p.id).sort((a, b) => b.created.localeCompare(a.created))[0]
              return (
                <li key={p.id}>
                  <span>{p.given} {p.family} <span className="muted small">DOB {fmtDate(p.birthDate)}</span></span>
                  {last ? <button className="btn small" onClick={() => go({ name: 'board', planId: last.id })}>Open plan</button>
                    : <button className="btn small" onClick={() => go({ name: 'pick', mode: 'new' })}>New plan</button>}
                </li>
              )
            })}
            {q && !found.length && <li className="muted">No match</li>}
          </ul>
        </div>
        <div className="card">
          <h3>Due for review</h3>
          <ul className="list">
            {due.map((p) => p && (
              <li key={p.id}>
                <span>{pname(p.patientId)} <span className="muted small">due {fmtDate(p.reviewDate)}</span></span>
                <button className="btn small" onClick={() => { go({ name: 'board', planId: startReview(p.id) }); toast('Review started from the last plan. Mark each goal achieved, ongoing or changed.') }}>Start review</button>
              </li>
            ))}
            {!due.length && <li className="muted">Nothing due in the next 30 days</li>}
          </ul>
        </div>
        <div className="card">
          <h3>Drafts not finalised</h3>
          <ul className="list">
            {drafts.map((p) => (
              <li key={p.id}>
                <span>{pname(p.patientId)} <span className={`badge st-${p.status}`}>{PLAN_STATUS_LABEL[p.status]}</span>
                  <span className="muted small"> by {users.find((u) => u.id === p.draftedBy)?.name}{p.status === 'ready' && users.find((u) => u.id === me)?.role === 'gp' ? ' · waiting for you' : ''}</span></span>
                <button className="btn small" onClick={() => go({ name: 'board', planId: p.id })}>Open</button>
              </li>
            ))}
            {!drafts.length && <li className="muted">No drafts</li>}
          </ul>
        </div>
      </section>
      <p className="muted small foot">Prototype. All patients, providers and numbers are made-up examples. Data stays in this browser.</p>
    </div>
  )
}
