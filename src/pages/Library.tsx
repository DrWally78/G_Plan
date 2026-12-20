import { useState } from 'react'
import { isMine, uid, useStore } from '../store'
import type { LibraryItem, LibraryType, OwnerType } from '../types'
import { Field, Modal } from '../ui'

const TYPES: { id: LibraryType; label: string }[] = [
  { id: 'condition', label: 'Conditions' }, { id: 'subtype', label: 'Subtypes' }, { id: 'goal', label: 'Goals' }, { id: 'action', label: 'Actions' },
]

export function Library() {
  const library = useStore((s) => s.library)
  const me = useStore((s) => s.currentUserId)
  const { go, upsertLibrary, deleteLibrary } = useStore.getState()
  const [type, setType] = useState<LibraryType>('goal')
  const [cond, setCond] = useState('')
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<LibraryItem | null>(null)
  const conds = library.filter((x) => x.type === 'condition')
  const name = (id: string) => conds.find((c) => c.id === id)?.text ?? ''
  const items = library.filter((x) => x.type === type && isMine(x, me))
    .filter((x) => !cond || x.forConditions.includes(cond))
    .filter((x) => !q || x.text.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(!!b.favourite) - Number(!!a.favourite) || a.text.localeCompare(b.text))

  return (
    <div className="page">
      <button className="btn ghost small" onClick={() => go({ name: 'home' })}>← Home</button>
      <h2>Library</h2>
      <p className="muted">Every block in the palette comes from here. Wording you change on the board is saved here as a new option, next to the original.</p>
      <div className="tabs lib-tabs">
        {TYPES.map((t) => <button key={t.id} className={`tab t-${t.id} ${type === t.id ? 'on' : ''}`} onClick={() => setType(t.id)}>{t.label}</button>)}
      </div>
      <div className="row-flex">
        <input className="search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        {type !== 'condition' && (
          <select value={cond} onChange={(e) => setCond(e.target.value)}>
            <option value="">All conditions</option>
            {conds.map((c) => <option key={c.id} value={c.id}>{c.text}</option>)}
          </select>
        )}
        <button className="btn primary" onClick={() => setEdit({ id: uid('lib'), type, text: '', forConditions: cond ? [cond] : [], scope: 'practice', ownerType: type === 'action' ? 'practice' : undefined })}>+ Add</button>
      </div>
      <table className="table">
        <thead><tr><th></th><th>Text</th>{type !== 'condition' && <th>For</th>}<th>Details</th><th>Scope</th><th></th></tr></thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id}>
              <td><button className={`star-btn ${it.favourite ? 'on' : ''}`} aria-label="Favourite" onClick={() => upsertLibrary({ ...it, favourite: !it.favourite })}>★</button></td>
              <td><span className={`lib-dot d-${it.type}`} />{it.text}{it.derivedFrom && <span className="muted small"> (edited from “{library.find((x) => x.id === it.derivedFrom)?.text}”)</span>}</td>
              {type !== 'condition' && <td className="small">{it.forConditions.map(name).join(', ') || 'Any condition'}</td>}
              <td className="small muted">{[it.code && `SNOMED ${it.code.code}`, it.target, it.ownerType, it.frequency].filter(Boolean).join(' · ')}</td>
              <td className="small">{it.scope === 'mine' ? 'Mine' : 'Practice'}</td>
              <td className="nowrap"><button className="btn small ghost" onClick={() => setEdit(it)}>Edit</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {edit && <LibEdit item={edit} conds={conds} onClose={() => setEdit(null)} onSave={(it) => { upsertLibrary({ ...it, ownerUserId: it.scope === 'mine' ? me : undefined }); setEdit(null) }}
        onDelete={() => { deleteLibrary(edit.id); setEdit(null) }} />}
    </div>
  )
}

function LibEdit({ item, conds, onClose, onSave, onDelete }: { item: LibraryItem; conds: LibraryItem[]; onClose: () => void; onSave: (i: LibraryItem) => void; onDelete: () => void }) {
  const [it, setIt] = useState(item)
  const set = (p: Partial<LibraryItem>) => setIt({ ...it, ...p })
  const exists = useStore((s) => s.library.some((x) => x.id === item.id))
  return (
    <Modal title={exists ? 'Edit library item' : 'New library item'} onClose={onClose}>
      <Field label="Text"><textarea rows={2} value={it.text} onChange={(e) => set({ text: e.target.value })} /></Field>
      {it.type === 'condition' && <Field label="SNOMED CT-AU code"><input value={it.code?.code ?? ''} onChange={(e) => set({ code: { system: 'http://snomed.info/sct', code: e.target.value, display: it.text } })} /></Field>}
      {it.type !== 'condition' && (
        <Field label="Suggested for">
          <select multiple size={6} value={it.forConditions} onChange={(e) => set({ forConditions: [...e.target.selectedOptions].map((o) => o.value) })}>
            {conds.map((c) => <option key={c.id} value={c.id}>{c.text}</option>)}
          </select>
        </Field>
      )}
      {it.type === 'goal' && <Field label="Default target"><input value={it.target ?? ''} onChange={(e) => set({ target: e.target.value || undefined })} /></Field>}
      {it.type === 'action' && (
        <div className="row2">
          <Field label="Owner">
            <select value={it.ownerType} onChange={(e) => set({ ownerType: e.target.value as OwnerType })}>
              <option value="patient">Patient</option><option value="practice">Practice</option><option value="referral">Referral</option>
            </select>
          </Field>
          <Field label="Default frequency"><input value={it.frequency ?? ''} onChange={(e) => set({ frequency: e.target.value || undefined })} /></Field>
        </div>
      )}
      <Field label="Scope">
        <select value={it.scope} onChange={(e) => set({ scope: e.target.value as LibraryItem['scope'] })}>
          <option value="practice">Shared with the practice</option><option value="mine">My favourites only</option>
        </select>
      </Field>
      <div className="modal-foot">
        {exists && <button className="btn ghost danger" onClick={onDelete}>Delete</button>}
        <button className="btn primary" disabled={!it.text.trim()} onClick={() => onSave({ ...it, text: it.text.trim() })}>Save</button>
      </div>
    </Modal>
  )
}
