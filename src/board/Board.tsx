import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { HINT, snapCollision, type DragData, type DropData, type PieceType } from '../dnd'
import { applyDrop, createAt, socketDrop, type Socket } from '../planOps'
import { uid, useStore } from '../store'
import { PLAN_STATUS_LABEL, type Condition, type LibraryItem } from '../types'
import { age, fmtDate } from '../ui'
import { Ctx, type PendingLibSave, type Selection } from './ctx'
import { DetailsPanel } from './DetailsPanel'
import { HistoryPanel, InactivateDialog } from './HistoryPanel'
import { Palette, type PaletteEntry, type Tab } from './Palette'
import { PlanGrid, whoLabel } from './PlanGrid'
import { MedicationPanel } from './Medications'
import { FinaliseDialog, ShareDialog } from './Finalise'
import { activeRows, alliedHealthCount } from '../checks'

export function Board({ planId }: { planId: string }) {
  const plan = useStore((s) => s.plans.find((p) => p.id === planId))
  const patients = useStore((s) => s.patients)
  const users = useStore((s) => s.users)
  const me = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!)
  const conditions = useStore((s) => s.conditions)
  const contacts = useStore((s) => s.contacts)
  const library = useStore((s) => s.library)
  const pastLen = useStore((s) => s.past[planId]?.length ?? 0)
  const futureLen = useStore((s) => s.future[planId]?.length ?? 0)
  const { editPlan, undo, redo, toast, go, startReview, upsertLibrary } = useStore.getState()

  const [selected, select] = useState<Selection>(null)
  const [socket, setSocket] = useState<Socket | null>(null)
  const [tab, setTab] = useState<Tab>('condition')
  const [activeDrag, setActiveDrag] = useState<DragData | null>(null)
  const [patientView, setPatientView] = useState(false)
  const [pendingLib, setPendingLib] = useState<PendingLibSave | null>(null)
  const [inactivate, setInactivate] = useState<Condition | null>(null)
  const [dialog, setDialog] = useState<'finalise' | 'share' | null>(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor))

  const focusSocket = useCallback((s: Socket | null) => {
    setSocket(s)
    if (s) setTab(s.kind)
  }, [])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input,textarea,select')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(planId); else undo(planId) }
      if (e.key === 'Escape') { setSocket(null); select(null) }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [planId, undo, redo])

  const patient = plan && patients.find((p) => p.id === plan.patientId)
  const ctxValue = useMemo(() => plan && patient ? {
    plan, patient, readOnly: plan.status === 'final' || (plan.status === 'ready' && me.role === 'nurse'),
    patientView, selected, select, socket, focusSocket, activeType: (activeDrag?.type ?? null) as PieceType | null,
    offerLibSave: setPendingLib,
  } : null, [plan, patient, patientView, selected, socket, focusSocket, activeDrag, me.role])

  if (!plan || !patient || !ctxValue) return <div className="page"><p>Plan not found.</p><button className="btn" onClick={() => go({ name: 'home' })}>Home</button></div>
  const readOnly = ctxValue.readOnly

  const onDragStart = (e: DragStartEvent) => { setActiveDrag(e.active.data.current as DragData); setSocket(null) }
  const onDragEnd = (e: DragEndEvent) => {
    const drag = e.active.data.current as DragData
    setActiveDrag(null)
    if (readOnly) return
    const drop = e.over?.data.current as DropData | undefined
    if (!drop) {
      if (Math.hypot(e.delta.x, e.delta.y) > 40 && drag.src !== 'board') toast(HINT[drag.type], { kind: 'warn' })
      else if (Math.hypot(e.delta.x, e.delta.y) > 40) toast(`${HINT[drag.type]}. Drop on the palette to delete.`, { kind: 'warn' })
      return
    }
    if (drop.zone === 'history' && drag.src === 'board' && drag.type === 'condition') {
      setInactivate(conditions.find((c) => c.id === drag.conditionId) ?? null)
      return
    }
    const r = applyDrop(plan.id, patient.id, drag, drop)
    if (!r.ok) toast(r.message, { kind: 'warn' })
  }

  const onPick = (entry: PaletteEntry) => {
    if (readOnly) { toast('This plan is read-only', { kind: 'warn' }); return }
    let drop: DropData | null = null
    if (socket && socket.kind === entry.drag.type) drop = socketDrop(socket)
    else if (entry.drag.type === 'condition') drop = { zone: 'newrow', accepts: ['condition'] }
    else if (selected) {
      // place next to the selected piece when it fits
      if (entry.drag.type === 'action' && selected.type === 'goal') drop = { zone: 'actions', goalId: selected.id, accepts: ['action'] }
      if (entry.drag.type === 'who' && selected.type === 'action') drop = { zone: 'who', actionId: selected.id, accepts: ['who'] }
      if (entry.drag.type === 'subtype' && selected.type === 'condition') drop = { zone: 'subtypes', conditionId: selected.id, accepts: ['subtype'] }
      if (entry.drag.type === 'goal' && selected.type === 'condition') {
        const row = plan.rows.find((r) => r.conditionId === selected.id)
        if (row) drop = { zone: 'goals', rowId: row.id, accepts: ['goal'] }
      }
    }
    if (!drop) { toast(`${HINT[entry.drag.type]}. Click an empty socket first, or drag the block.`, { kind: 'warn' }); return }
    const r = applyDrop(plan.id, patient.id, entry.drag, drop)
    if (!r.ok) toast(r.message, { kind: 'warn' })
    else setSocket(null)
  }

  const onCreate = (text: string) => {
    if (readOnly) return
    const sock: Socket | null = socket && socket.kind === tab ? socket : tab === 'condition' ? { kind: 'condition' } : null
    if (!sock) { toast(`Click an empty ${tab === 'who' ? 'Who' : tab} socket first, then create it, or use New on the socket.`, { kind: 'warn' }); return }
    const offer = createAt(plan.id, patient.id, sock, text)
    if (offer) setPendingLib({ type: offer.type, text, forConditions: offer.forConditions, apply: offer.apply })
    setSocket(null)
  }

  const saveLib = (scope: 'mine' | 'practice') => {
    if (!pendingLib) return
    const from = library.find((x) => x.id === pendingLib.fromLibId)
    const item: LibraryItem = {
      id: uid('lib'), type: pendingLib.type, text: pendingLib.text, forConditions: from?.forConditions ?? pendingLib.forConditions,
      ownerType: from?.ownerType, target: from?.target, frequency: from?.frequency, code: from?.code,
      scope, ownerUserId: scope === 'mine' ? me.id : undefined, favourite: scope === 'mine', derivedFrom: from?.id,
    }
    upsertLibrary(item)
    pendingLib.apply?.(item.id)
    toast(scope === 'mine' ? 'Saved to your favourites' : 'Saved to the practice library')
    setPendingLib(null)
  }

  const overlayLabel = (d: DragData): string => {
    if (d.src === 'palette' && d.type !== 'who') return library.find((x) => x.id === d.libId)?.text ?? ''
    if (d.src === 'palette' && d.type === 'who') {
      const w = whoLabel({ ...d.who, id: 'x' } as never)
      return w.sub ? `${w.name} · ${w.sub}` : w.name
    }
    if (d.src === 'history' || (d.src === 'board' && d.type === 'condition')) return conditions.find((c) => c.id === d.conditionId)?.text ?? ''
    if (d.src === 'board' && d.type === 'goal') return 'Goal and its actions'
    if (d.src === 'board' && d.type === 'action') return 'Action and its Who'
    if (d.src === 'board' && d.type === 'who') return 'Who'
    if (d.src === 'board' && d.type === 'subtype') return 'Subtype'
    return ''
  }

  const gp = users.find((u) => u.id === plan.gpId)
  const drafter = users.find((u) => u.id === plan.draftedBy)
  const cap = patient.atsi ? 10 : 5
  const ah = alliedHealthCount(plan, conditions, contacts)
  const nRows = activeRows(plan, conditions).length

  return (
    <Ctx.Provider value={ctxValue}>
      <DndContext sensors={sensors} collisionDetection={snapCollision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveDrag(null)}>
        <div className={`board-page ${patientView ? 'patient-view' : ''}`}>
          <header className="plan-header">
            <div className="ph-left">
              <button className="btn ghost small" onClick={() => go({ name: 'home' })}>← Home</button>
              <div>
                <h1>{patient.given} {patient.family} <span className="muted ph-age">{age(patient.birthDate)} yrs · DOB {fmtDate(patient.birthDate)}{!patientView && patient.medicare ? ` · Medicare ${patient.medicare}` : ''}</span></h1>
                <div className="ph-meta">
                  {!patientView && <span className={`badge st-${plan.status}`}>{PLAN_STATUS_LABEL[plan.status]}</span>}
                  {!patientView && <span>{plan.kind === 'review' ? `Review (v${plan.version}) · MBS 967` : 'New plan · MBS 965'}</span>}
                  {!patientView && <span>GP {gp?.name}{plan.draftedBy !== plan.gpId ? ` · drafted by ${drafter?.name}` : ''}</span>}
                  {!patientView && <label className="inline">Review date
                    <input type="date" disabled={readOnly} value={plan.reviewDate} onChange={(e) => editPlan(plan.id, (p) => { p.reviewDate = e.target.value })} />
                  </label>}
                  {patientView && <span>Your next check-in: <b>{fmtDate(plan.reviewDate)}</b></span>}
                </div>
              </div>
            </div>
            <div className="ph-right">
              {!patientView && !readOnly && <>
                <button className="btn ghost small" disabled={!pastLen} onClick={() => undo(plan.id)} title="Undo (Ctrl+Z)">Undo</button>
                <button className="btn ghost small" disabled={!futureLen} onClick={() => redo(plan.id)} title="Redo (Ctrl+Shift+Z)">Redo</button>
              </>}
              <button className={`btn small ${patientView ? 'primary' : ''}`} onClick={() => { setPatientView(!patientView); select(null); setSocket(null) }}>
                {patientView ? 'Back to GP view' : 'Patient view'}
              </button>
              {!patientView && <button className="btn small" onClick={() => setDialog('share')}>PDF and email</button>}
              {!patientView && plan.status !== 'final' && (me.role === 'gp'
                ? <button className="btn small primary" onClick={() => setDialog('finalise')}>Finalise…</button>
                : plan.status === 'draft' && <button className="btn small primary" onClick={() => setDialog('finalise')}>Mark ready for GP…</button>)}
              {!patientView && plan.status === 'final' && (
                <button className="btn small primary" onClick={() => { const id = startReview(plan.id); go({ name: 'board', planId: id }); toast('Review started from the last plan. Mark each goal achieved, ongoing or changed.') }}>Start review</button>
              )}
            </div>
          </header>
          {!patientView && (ah > cap || (plan.status === 'ready' && me.role === 'nurse') || plan.status === 'final') && (
            <div className="banner-row">
              {plan.status === 'final' && <div className="banner">Final plan, signed {fmtDate(plan.finalisedAt)}. It is read-only; start a review to make changes.</div>}
              {plan.status === 'ready' && me.role === 'nurse' && <div className="banner">Sent to the GP. Only a GP can edit or finalise it now.</div>}
              {ah > cap && <div className="banner warn">{ah} allied health referrals on this plan. Medicare funds up to {cap} allied health visits a year for this patient.</div>}
            </div>
          )}
          <HistoryPanel />
          <div className="workspace">
            {!patientView && <Palette tab={tab} setTab={setTab} onPick={onPick} onCreate={onCreate} />}
            <main className="canvas" onClick={() => { select(null) }}>
              <PlanGrid />
              <MedicationPanel />
              {patientView && <p className="pv-foot">This plan is not monitored in real time. If you have urgent symptoms, call the practice, or 000 in an emergency.</p>}
              {!patientView && nRows > 0 && <p className="muted small canvas-foot">Example data only. Double-click any piece to reword it; the new wording is offered to the library.</p>}
            </main>
            {!patientView && <DetailsPanel />}
          </div>
        </div>
        <DragOverlay dropAnimation={{ duration: 220, easing: 'cubic-bezier(.2,1.4,.4,1)' }}>
          {activeDrag ? <div className={`block b-${activeDrag.type} overlay`}><span className="btext">{overlayLabel(activeDrag)}</span></div> : null}
        </DragOverlay>
      </DndContext>

      {pendingLib && (
        <div className="lib-save" role="status">
          <span>Save “{pendingLib.text}” as a new library option?</span>
          <button className="btn small" onClick={() => saveLib('mine')}>My favourites</button>
          <button className="btn small" onClick={() => saveLib('practice')}>Share with practice</button>
          <button className="btn small ghost" onClick={() => setPendingLib(null)}>Just this plan</button>
        </div>
      )}
      {inactivate && <InactivateDialog c={inactivate} onClose={() => setInactivate(null)} />}
      {dialog === 'finalise' && <FinaliseDialog onClose={() => setDialog(null)} onShare={() => setDialog('share')} />}
      {dialog === 'share' && <ShareDialog onClose={() => setDialog(null)} />}
    </Ctx.Provider>
  )
}
