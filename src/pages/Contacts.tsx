import { useState } from 'react'
import { uid, useStore } from '../store'
import type { Contact } from '../types'
import { Field, Modal } from '../ui'

const CSV_COLS = ['name', 'specialty', 'organisation', 'providerNumber', 'phone', 'fax', 'email', 'address', 'alliedHealth'] as const

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (ch === '"') q = false; else cell += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim()))
}

export function Contacts() {
  const contacts = useStore((s) => s.contacts)
  const { go, upsertContact, deleteContact, toast } = useStore.getState()
  const [q, setQ] = useState('')
  const [spec, setSpec] = useState('')
  const [cards, setCards] = useState(false)
  const [edit, setEdit] = useState<Contact | null>(null)
  const specs = [...new Set(contacts.map((c) => c.specialty))].sort()
  const list = contacts.filter((c) => (!spec || c.specialty === spec) && (!q || `${c.name} ${c.specialty} ${c.organisation ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name))

  const importCsv = async (f: File) => {
    const rows = parseCsv(await f.text())
    if (!rows.length) return
    const head = rows[0].map((h) => h.trim().toLowerCase())
    const idx = (k: string) => head.indexOf(k.toLowerCase())
    const hasHead = idx('name') >= 0
    let n = 0
    for (const r of hasHead ? rows.slice(1) : rows) {
      const get = (k: typeof CSV_COLS[number], i: number) => (hasHead ? r[idx(k)] : r[i])?.trim() ?? ''
      const name = get('name', 0)
      if (!name) continue
      upsertContact({
        id: uid('ct'), name, specialty: get('specialty', 1) || 'Other', organisation: get('organisation', 2) || undefined,
        providerNumber: get('providerNumber', 3) || undefined, phone: get('phone', 4) || undefined, fax: get('fax', 5) || undefined,
        email: get('email', 6) || undefined, address: get('address', 7) || undefined, alliedHealth: /^(y|yes|true|1)$/i.test(get('alliedHealth', 8)),
      })
      n++
    }
    toast(`Imported ${n} contact${n === 1 ? '' : 's'}`)
  }

  return (
    <div className="page">
      <button className="btn ghost small" onClick={() => go({ name: 'home' })}>← Home</button>
      <h2>Address book</h2>
      <p className="muted">Shared across the practice. Contacts appear in the palette’s Who tab as “name · specialty”, ready to drag onto an action.</p>
      <div className="row-flex">
        <input className="search" placeholder="Search name, specialty or organisation…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={spec} onChange={(e) => setSpec(e.target.value)}>
          <option value="">All specialties</option>
          {specs.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn ghost" onClick={() => setCards(!cards)}>{cards ? 'List view' : 'Card view'}</button>
        <label className="btn ghost file-btn">Import CSV<input type="file" accept=".csv,text/csv" onChange={(e) => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = '' }} /></label>
        <button className="btn primary" onClick={() => setEdit({ id: uid('ct'), name: '', specialty: '', alliedHealth: false })}>+ Add contact</button>
      </div>
      <p className="small muted">CSV columns: {CSV_COLS.join(', ')} (first row as headers).</p>
      {cards ? (
        <div className="cards">
          {list.map((c) => (
            <button key={c.id} className="contact-tile" onClick={() => setEdit(c)}>
              <b>{c.name}</b><span>{c.specialty}</span>
              <span className="small muted">{c.organisation}</span>
              <span className="small">{c.phone}</span>
              {c.alliedHealth && <span className="tag">Allied health</span>}
            </button>
          ))}
        </div>
      ) : (
        <table className="table">
          <thead><tr><th>Name · specialty</th><th>Organisation</th><th>Provider no.</th><th>Phone</th><th>Email</th><th></th></tr></thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b> · {c.specialty}{c.alliedHealth && <span className="tag">Allied health</span>}</td>
                <td className="small">{c.organisation}</td><td className="small">{c.providerNumber}</td>
                <td className="small nowrap">{c.phone}</td><td className="small">{c.email}</td>
                <td><button className="btn small ghost" onClick={() => setEdit(c)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {edit && <ContactEdit c={edit} onClose={() => setEdit(null)} onSave={(c) => { upsertContact(c); setEdit(null) }} onDelete={() => { deleteContact(edit.id); setEdit(null) }} />}
    </div>
  )
}

function ContactEdit({ c, onClose, onSave, onDelete }: { c: Contact; onClose: () => void; onSave: (c: Contact) => void; onDelete: () => void }) {
  const [v, setV] = useState(c)
  const exists = useStore((s) => s.contacts.some((x) => x.id === c.id))
  const set = (p: Partial<Contact>) => setV({ ...v, ...p })
  const txt = (k: keyof Contact, label: string) => (
    <Field label={label}><input value={(v[k] as string) ?? ''} onChange={(e) => set({ [k]: e.target.value || undefined } as Partial<Contact>)} /></Field>
  )
  return (
    <Modal title={exists ? 'Edit contact' : 'New contact'} onClose={onClose}>
      <div className="row2">{txt('name', 'Name')}{txt('specialty', 'Specialty or profession')}</div>
      <div className="row2">{txt('organisation', 'Organisation')}{txt('providerNumber', 'Provider number')}</div>
      <div className="row2">{txt('phone', 'Phone')}{txt('fax', 'Fax')}</div>
      <div className="row2">{txt('email', 'Email')}{txt('secureMessagingId', 'Secure messaging ID')}</div>
      {txt('address', 'Address')}
      <label className="check"><input type="checkbox" checked={v.alliedHealth} onChange={(e) => set({ alliedHealth: e.target.checked })} /> Allied health provider (counts toward the MBS yearly cap)</label>
      <div className="modal-foot">
        {exists && <button className="btn ghost danger" onClick={onDelete}>Delete</button>}
        <button className="btn primary" disabled={!v.name || !v.specialty} onClick={() => onSave(v)}>Save</button>
      </div>
    </Modal>
  )
}
