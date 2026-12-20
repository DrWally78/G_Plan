import { useState } from 'react'
import { Board } from './board/Board'
import { Contacts } from './pages/Contacts'
import { Home } from './pages/Home'
import { Library } from './pages/Library'
import { PatientPicker } from './pages/PatientPicker'
import { useStore } from './store'

export function App() {
  const route = useStore((s) => s.route)
  const users = useStore((s) => s.users)
  const me = useStore((s) => s.currentUserId)
  const toasts = useStore((s) => s.toasts)
  const { go, setUser, undo, dismissToast, resetDemo } = useStore.getState()
  const [armed, setArmed] = useState(false)

  return (
    <div className="app">
      <nav className="topbar">
        <button className="logo" onClick={() => go({ name: 'home' })} aria-label="G.PLAN home">
          <span className="logo-blocks" aria-hidden><i className="lb1" /><i className="lb2" /><i className="lb3" /><i className="lb4" /></span>
          G.PLAN
        </button>
        <div className="nav-links">
          <button className={route.name === 'home' ? 'on' : ''} onClick={() => go({ name: 'home' })}>Home</button>
          <button className={route.name === 'library' ? 'on' : ''} onClick={() => go({ name: 'library' })}>Library</button>
          <button className={route.name === 'contacts' ? 'on' : ''} onClick={() => go({ name: 'contacts' })}>Address book</button>
        </div>
        <label className="user-switch">
          <span className="muted small">Signed in as</span>
          <select value={me} onChange={(e) => setUser(e.target.value)}>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role === 'gp' ? 'GP' : 'Nurse'}</option>)}
          </select>
        </label>
        <button className={`btn small ${armed ? 'danger' : 'ghost'}`} title="Restore the example data" onBlur={() => setArmed(false)}
          onClick={() => { if (armed) { resetDemo(); setArmed(false) } else setArmed(true) }}>{armed ? 'Click again to reset' : 'Reset demo'}</button>
      </nav>
      {route.name === 'home' && <Home />}
      {route.name === 'pick' && <PatientPicker mode={route.mode} key={route.mode} />}
      {route.name === 'board' && <Board planId={route.planId} key={route.planId} />}
      {route.name === 'library' && <Library />}
      {route.name === 'contacts' && <Contacts />}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind ?? ''}`}>
            <span>{t.text}</span>
            {t.undoPlanId && <button className="link" onClick={() => { undo(t.undoPlanId!); dismissToast(t.id) }}>Undo</button>}
            <button className="icon-btn" onClick={() => dismissToast(t.id)} aria-label="Dismiss">×</button>
          </div>
        ))}
      </div>
    </div>
  )
}
