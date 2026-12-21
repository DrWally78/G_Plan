// Printable plan (PDF), plain text for clinical notes, and file saving.
import { jsPDF } from 'jspdf'
import autoTable, { type RowInput } from 'jspdf-autotable'
import { activeRows } from './checks'
import { STATUS_LABEL, type Condition, type Contact, type Medication, type Patient, type Plan, type PracticeUser, type WhoRef } from './types'

export interface OutCtx { plan: Plan; patient: Patient; conditions: Condition[]; contacts: Contact[]; users: PracticeUser[]; medications: Medication[] }

const medText = (m: Medication) => `${m.name}${m.strength ? ` ${m.strength}` : ''}`

const fmt = (iso?: string) => {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })
}

function whoText(w: WhoRef, ctx: OutCtx, patientCopy: boolean) {
  if (w.kind === 'patient') return patientCopy ? 'You' : 'Patient'
  if (w.kind === 'role') return w.role
  const c = ctx.contacts.find((x) => x.id === w.contactId)
  if (!c) return ''
  const extra = patientCopy ? (c.phone ? `\nPh ${c.phone}` : '') : c.providerNumber ? `\nProv. ${c.providerNumber}` : ''
  return `${c.name} · ${c.specialty}${extra}`
}

const COLS = { cond: [10, 70, 160], goal: [21, 128, 61], action: [161, 98, 7], who: [190, 38, 33] } as const

// The built-in PDF fonts only cover Latin-1, so swap common symbols for plain text.
const latin = (s: string) => s.replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/•/g, '-').replace(/[^\x00-\xff]/g, '?')

/** autoTable with rounded outer corners, drawn per page when a table runs over a page. */
function roundedTable(doc: jsPDF, opts: Parameters<typeof autoTable>[1]) {
  const R = 2.5 // corner radius, mm
  const boxes = new Map<number, { x1: number; y1: number; x2: number; y2: number }>()
  const userDidDraw = opts.didDrawCell
  autoTable(doc, {
    ...opts,
    didDrawCell: (d) => {
      userDidDraw?.(d)
      const pg = doc.getCurrentPageInfo().pageNumber
      const b = boxes.get(pg) ?? { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity }
      b.x1 = Math.min(b.x1, d.cell.x); b.y1 = Math.min(b.y1, d.cell.y)
      b.x2 = Math.max(b.x2, d.cell.x + d.cell.width); b.y2 = Math.max(b.y2, d.cell.y + d.cell.height)
      boxes.set(pg, b)
    },
  })
  const last = doc.getCurrentPageInfo().pageNumber
  for (const [pg, b] of boxes) {
    doc.setPage(pg)
    const w = b.x2 - b.x1, h = b.y2 - b.y1
    // a white band just outside the edge hides the square corners...
    const L = 2
    doc.setDrawColor(255, 255, 255).setLineWidth(L)
    doc.roundedRect(b.x1 - L / 2, b.y1 - L / 2, w + L, h + L, R + L / 2, R + L / 2, 'S')
    // ...then a thin rounded outline
    doc.setDrawColor(190, 190, 190).setLineWidth(0.3)
    doc.roundedRect(b.x1, b.y1, w, h, R, R, 'S')
  }
  doc.setPage(last)
  doc.setDrawColor(0, 0, 0).setLineWidth(0.2)
}

export function buildPdf(ctx: OutCtx, opts: { patientCopy?: boolean; password?: string } = {}): jsPDF {
  const { plan, patient, conditions } = ctx
  const pc = !!opts.patientCopy
  const doc = new jsPDF({
    orientation: 'landscape', unit: 'mm', format: 'a4',
    ...(opts.password ? { encryption: { userPassword: opts.password, ownerPassword: opts.password + '-owner', userPermissions: ['print'] } } : {}),
  })
  const gp = ctx.users.find((u) => u.id === plan.gpId)
  const W = doc.internal.pageSize.getWidth()

  doc.setFont('helvetica', 'bold').setFontSize(16)
  doc.text(pc ? 'My care plan' : 'GP Chronic Condition Management Plan', 14, 16)
  doc.setFont('helvetica', 'normal').setFontSize(9.5)
  const status = plan.status === 'final' ? `Final, signed ${fmt(plan.finalisedAt)}` : 'DRAFT, not finalised'
  doc.text([
    `Patient: ${patient.given} ${patient.family}   DOB: ${fmt(patient.birthDate)}${!pc && patient.medicare ? `   Medicare: ${patient.medicare}` : ''}`,
    `GP: ${gp?.name ?? ''}   Plan date: ${fmt(plan.created)}   ${plan.kind === 'review' ? `Review of plan v${plan.version - 1}   ` : ''}${!pc ? status : ''}`,
  ], 14, 23)
  doc.setFont('helvetica', 'bold').setFontSize(11)
  doc.text(`Next review: ${fmt(plan.reviewDate)}`, W - 14, 16, { align: 'right' })

  // Medical history
  const mine = conditions.filter((c) => c.patientId === patient.id)
  const active = mine.filter((c) => c.clinicalStatus === 'active').map((c) => c.text)
  const past = mine.filter((c) => c.clinicalStatus !== 'active').map((c) => `${c.text} (${STATUS_LABEL[c.clinicalStatus].toLowerCase()}${c.abatementDate ? ` ${c.abatementDate.slice(0, 4)}` : ''})`)
  doc.setFont('helvetica', 'normal').setFontSize(9)
  const hist = doc.splitTextToSize(latin(`${pc ? 'Health history' : 'Medical history'}: ${active.join(', ')}${past.length ? `. Past or inactive: ${past.join(', ')}` : ''}`), W - 28)
  doc.text(hist, 14, 33)

  // Plan table
  const body: RowInput[] = []
  for (const r of activeRows(plan, conditions)) {
    const c = conditions.find((x) => x.id === r.conditionId)!
    const condText = `${c.text}${c.subtypes.length ? `\n${c.subtypes.map((s) => `• ${s.text}`).join('\n')}` : ''}`
    const lines = Math.max(1, r.goals.reduce((n, g) => n + Math.max(1, g.actions.length), 0))
    let first = true
    if (!r.goals.length) body.push([{ content: condText, styles: { fontStyle: 'bold' } }, '', '', ''])
    for (const g of r.goals) {
      const gl = Math.max(1, g.actions.length)
      const goalText = `${pc && g.patientWords ? g.patientWords : g.text}${g.target ? `\nTarget: ${g.target}` : ''}${g.dueDate ? ` by ${fmt(g.dueDate)}` : ''}${!pc && g.patientWords ? `\nPatient's words: "${g.patientWords}"` : ''}${!pc && g.reviewOutcome ? `\nReview: ${g.reviewOutcome}` : ''}`
      const acts = g.actions.length ? g.actions : [null]
      acts.forEach((a, i) => {
        const row: RowInput = []
        if (first) { row.push({ content: condText, rowSpan: lines, styles: { fontStyle: 'bold' } }); first = false }
        if (i === 0) row.push({ content: goalText, rowSpan: gl })
        const meds = a?.medicationIds?.map((id) => ctx.medications.find((m) => m.id === id)).filter(Boolean).map((m) => `- ${m!.name}`).join('\n')
        row.push(a ? `${a.text}${a.frequency ? `\n${a.frequency}` : ''}${meds ? `\n${meds}` : ''}` : '')
        row.push(a ? a.who.map((w) => whoText(w, ctx, pc)).join('\n') : '')
        body.push(row)
      })
    }
  }
  roundedTable(doc, {
    startY: 33 + hist.length * 4 + 3,
    head: [[pc ? 'My health condition' : 'Condition', pc ? 'My goals' : 'Goals', pc ? 'What we will do' : 'Actions', pc ? 'Who helps' : 'Who']],
    body,
    theme: 'grid',
    styles: { fontSize: pc ? 11 : 9, cellPadding: 2.2, valign: 'top', lineColor: [200, 200, 200], lineWidth: 0.2 },
    headStyles: { textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 60 }, 1: { cellWidth: 70 }, 2: { cellWidth: 80 } },
    didParseCell: (d) => {
      d.cell.text = d.cell.text.map(latin)
      if (d.section === 'head') d.cell.styles.fillColor = [...[COLS.cond, COLS.goal, COLS.action, COLS.who][d.column.index]] as [number, number, number]
    },
  })

  // Regular medications
  let y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
  const meds = ctx.medications.filter((m) => m.patientId === patient.id && m.status === 'active')
  if (meds.length) {
    roundedTable(doc, {
      startY: y,
      head: [[pc ? 'My regular medicines' : 'Regular medications', 'Directions', 'For']],
      // keep the medication chart in one piece: start it on a new page if it won't fit
      pageBreak: 'avoid',
      rowPageBreak: 'avoid',
      body: meds.map((m) => [medText(m), m.directions ?? '', conditions.find((c) => c.id === m.conditionId)?.text ?? '']),
      theme: 'grid',
      styles: { fontSize: pc ? 11 : 9, cellPadding: 2, valign: 'top', lineColor: [200, 200, 200], lineWidth: 0.2 },
      headStyles: { fillColor: [60, 66, 80], textColor: 255 },
      columnStyles: { 0: { cellWidth: 70 }, 1: { cellWidth: 120 } },
      didParseCell: (d) => { d.cell.text = d.cell.text.map(latin) },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
  }

  // Footer: consent and signatures
  if (y > doc.internal.pageSize.getHeight() - 35) { doc.addPage(); y = 20 }
  doc.setFontSize(9)
  if (pc) {
    doc.text(['If you have urgent symptoms, call the practice, or 000 in an emergency.', 'Bring this plan to your review appointment.'], 14, y)
  } else {
    doc.text(`${plan.consentShare ? '☑' : '☐'} The patient agreed to this plan and consented to sharing it with the care team listed.`.replace('☑', '[x]').replace('☐', '[ ]'), 14, y)
    doc.text(`${plan.copyOffered ? '[x]' : '[ ]'} A copy was offered to the patient${patient.carer ? ' and carer' : ''}.`, 14, y + 5)
    doc.line(14, y + 20, 100, y + 20); doc.line(120, y + 20, 206, y + 20)
    doc.text(`GP signature (${gp?.name ?? ''})`, 14, y + 25); doc.text('Patient signature', 120, y + 25)
    const drafter = ctx.users.find((u) => u.id === plan.draftedBy)
    doc.setFontSize(7.5).setTextColor(120)
    doc.text(`Drafted by ${drafter?.name ?? ''}${plan.finalisedBy ? ` · finalised by ${ctx.users.find((u) => u.id === plan.finalisedBy)?.name}` : ''} · G.PLAN prototype · example data only`, 14, doc.internal.pageSize.getHeight() - 8)
  }
  return doc
}

export function planText(ctx: OutCtx): string {
  const { plan, patient, conditions } = ctx
  const out: string[] = []
  out.push(`GP CHRONIC CONDITION MANAGEMENT PLAN${plan.kind === 'review' ? ' (REVIEW)' : ''}`)
  out.push(`Patient: ${patient.given} ${patient.family}, DOB ${fmt(patient.birthDate)}`)
  out.push(`Plan date: ${fmt(plan.created)}. Review due: ${fmt(plan.reviewDate)}`)
  const past = conditions.filter((c) => c.patientId === patient.id && c.clinicalStatus !== 'active')
  if (past.length) out.push(`Past or inactive: ${past.map((c) => `${c.text} (${STATUS_LABEL[c.clinicalStatus].toLowerCase()})`).join(', ')}`)
  out.push('')
  for (const r of activeRows(plan, conditions)) {
    const c = conditions.find((x) => x.id === r.conditionId)!
    out.push(`${c.text.toUpperCase()}${c.subtypes.length ? ` (${c.subtypes.map((s) => s.text).join(', ')})` : ''}`)
    for (const g of r.goals) {
      out.push(`  Goal: ${g.text}${g.target ? ` [${g.target}]` : ''}${g.reviewOutcome ? ` (review: ${g.reviewOutcome})` : ''}`)
      for (const a of g.actions) {
        out.push(`    - ${a.text}${a.frequency ? ` (${a.frequency})` : ''}: ${a.who.map((w) => whoText(w, ctx, false).replace('\n', ', ')).join('; ') || 'unassigned'}`)
        for (const id of a.medicationIds ?? []) { const m = ctx.medications.find((x) => x.id === id); if (m) out.push(`        * ${m.name}`) }
      }
    }
    out.push('')
  }
  const meds = ctx.medications.filter((m) => m.patientId === patient.id && m.status === 'active')
  if (meds.length) { out.push('REGULAR MEDICATIONS'); for (const m of meds) out.push(`  ${medText(m)}${m.directions ? `, ${m.directions}` : ''}`); out.push('') }
  out.push(`Consent to share with care team: ${plan.consentShare ? 'yes' : 'no'}. Copy offered to patient: ${plan.copyOffered ? 'yes' : 'no'}.`)
  return out.join('\n')
}

// ---------- saving files ----------
// Inside a claude.ai artifact, downloads go through the platform's downloads capability.
// Anywhere else, a normal browser download.

interface Downloads { save: (f: { filename: string; data: Blob | string | Uint8Array }) => Promise<unknown> }
type ClaudeHost = { use?: (n: string) => Promise<unknown> }

let dl: Promise<Downloads | null> | null = null
function downloads(): Promise<Downloads | null> {
  const c = (window as unknown as { claude?: ClaudeHost }).claude
  if (!c?.use) return Promise.resolve(null)
  dl ||= Promise.race([c.use('downloads') as Promise<Downloads | null>, new Promise<null>((r) => setTimeout(() => r(null), 4000))]).catch(() => null)
  return dl
}
export const inArtifact = () => !!(window as unknown as { claude?: ClaudeHost }).claude?.use

export async function saveFile(filename: string, blob: Blob): Promise<boolean> {
  const d = await downloads()
  if (d) {
    try { await d.save({ filename, data: blob }); return true } catch { return false }
  }
  if (inArtifact()) return false
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return true
}

export const pdfName = (ctx: OutCtx, patientCopy = false) =>
  `GPCCMP_${ctx.patient.family}_${ctx.patient.given}_${ctx.plan.created.slice(0, 10)}${patientCopy ? '_patient' : ''}.pdf`

export const dobPassword = (dob: string) => { const [y, m, d] = dob.split('-'); return `${d}${m}${y}` }
