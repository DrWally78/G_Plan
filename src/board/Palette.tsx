import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DragData, PieceType, WhoSpec } from '../dnd'
import { isMine, useStore } from '../store'
import { ROLES } from '../seed'
import type { LibraryItem } from '../types'
import { useBoard } from './ctx'

export type Tab = PieceType
const TABS: { id: Tab; label: string }[] = [
  { id: 'condition', label: 'Conditions' },
  { id: 'subtype', label: 'Subtypes' },
  { id: 'goal', label: 'Goals' },
  { id: 'action', label: 'Actions' },
  { id: 'who', label: 'Who' },
]

export interface PaletteEntry { key: string; label: string; sub?: string; drag: DragData; fav?: boolean; mine?: boolean }

function Block({ e, onPick, highlight }: { e: PaletteEntry; onPick: (e: PaletteEntry) => void; highlight: boolean }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `pal-${e.key}`, data: e.drag })
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} role="button" tabIndex={0}
      className={`block b-${e.drag.type} ${isDragging ? 'dragging' : ''} ${highlight ? 'hl' : ''}`}
      onClick={() => onPick(e)} onKeyDown={(k) => { if (k.key === 'Enter') onPick(e) }}
      title="Drag onto the board, or click to place in the selected socket">
      <span className="btext">{e.label}{e.sub && <span className="bsub"> · {e.sub}</span>}</span>
      {e.fav && <span className="star" aria-label="favourite">★</span>}
      {e.mine && <span className="mine-tag">mine</span>}
    </div>
  )
}

export function Palette({ tab, setTab, onPick, onCreate }: { tab: Tab; setTab: (t: Tab) => void; onPick: (e: PaletteEntry) => void; onCreate: (text: string) => void }) {
  const { socket, readOnly, activeType } = useBoard()
  const library = useStore((s) => s.library)
  const contacts = useStore((s) => s.contacts)
  const me = useStore((s) => s.currentUserId)
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const filterCond = socket && 'libConditionId' in socket ? socket.libConditionId : undefined
  const condName = filterCond ? library.find((x) => x.id === filterCond)?.text : undefined

  useEffect(() => { setShowAll(false); if (socket) search.current?.focus() }, [socket])

  const { setNodeRef, isOver } = useDroppable({ id: 'trash', data: { zone: 'trash', accepts: [] } })

  const entries: PaletteEntry[] = useMemo(() => {
    const ql = q.trim().toLowerCase()
    if (tab === 'who') {
      const list: PaletteEntry[] = [
        { key: 'who-patient', label: 'Patient', drag: { src: 'palette', type: 'who', who: { kind: 'patient' } } },
        ...ROLES.map((r) => ({ key: `who-role-${r}`, label: r, drag: { src: 'palette', type: 'who', who: { kind: 'role', role: r } as WhoSpec } as DragData })),
        ...contacts.map((c) => ({ key: `who-${c.id}`, label: c.name, sub: c.specialty, drag: { src: 'palette', type: 'who', who: { kind: 'contact', contactId: c.id } } as DragData })),
      ]
      return list.filter((e) => !ql || `${e.label} ${e.sub ?? ''}`.toLowerCase().includes(ql))
    }
    const items = library.filter((it) => it.type === tab && isMine(it, me))
      .filter((it) => !ql || it.text.toLowerCase().includes(ql))
      .filter((it) => showAll || !filterCond || tab === 'condition' || it.forConditions.length === 0 || it.forConditions.includes(filterCond))
    const rank = (it: LibraryItem) => (it.favourite ? 0 : 2) + (it.scope === 'mine' ? 0 : 1)
    return [...items].sort((a, b) => rank(a) - rank(b) || a.text.localeCompare(b.text)).map((it) => ({
      key: it.id, label: it.text, sub: it.target ?? it.frequency, fav: it.favourite, mine: it.scope === 'mine',
      drag: { src: 'palette', type: it.type, libId: it.id } as DragData,
    }))
  }, [tab, q, library, contacts, me, filterCond, showAll])

  const trashing = !!activeType && isOver

  return (
    <aside ref={setNodeRef} className={`palette ${trashing ? 'trash-over' : ''}`} aria-label="Palette">
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab t-${t.id} ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <input ref={search} className="search" placeholder={`Search ${TABS.find((t) => t.id === tab)!.label.toLowerCase()}…`} value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { if (entries[0]) onPick(entries[0]); else if (q.trim()) { onCreate(q.trim()); setQ('') } } }} />
      {condName && tab !== 'condition' && tab !== 'who' && (
        <div className="filter-note">
          {showAll ? 'Showing everything' : <>Suggested for <b>{condName}</b></>}
          <button className="link" onClick={() => setShowAll(!showAll)}>{showAll ? 'Only suggested' : 'Show all'}</button>
        </div>
      )}
      {socket && <div className="socket-note">Click a block to place it in the highlighted socket, or press Enter for the first match.</div>}
      <div className="blocks">
        {entries.map((e) => <Block key={e.key} e={e} onPick={onPick} highlight={!!socket} />)}
        {q.trim() && !readOnly && (
          <button className={`block create b-${tab}`} onClick={() => { onCreate(q.trim()); setQ('') }}>
            <span className="btext">+ Create new: “{q.trim()}”</span>
          </button>
        )}
        {entries.length === 0 && !q.trim() && <div className="muted small">Nothing here yet. Use New on a socket to create one.</div>}
      </div>
      {readOnly ? <div className="trash-hint">This plan is final. Start a review to change it.</div>
        : <div className="trash-hint">{trashing ? 'Release to delete' : 'Drag a piece here to delete it'}</div>}
    </aside>
  )
}
