// Export a plan as an HL7 FHIR R4 transaction Bundle, following AU Core where a profile exists.
// This is the phase 1 "FHIR from day one" export; validation against AU Core comes later.
import type { Condition, Contact, Medication, Patient, Plan, PracticeUser, WhoRef } from './types'

const AU = 'http://hl7.org.au/fhir/core/StructureDefinition'
const ref = (type: string, id: string) => ({ reference: `${type}/${id}` })
const clinicalStatusCode = (s: Condition['clinicalStatus']) => s // FHIR codes: active | resolved | remission | inactive

export function toFhirBundle(plan: Plan, patient: Patient, conditions: Condition[], contacts: Contact[], users: PracticeUser[], medications: Medication[] = []) {
  const entries: object[] = []
  const add = (resource: { resourceType: string; id: string }) => entries.push({ fullUrl: `urn:uuid:${resource.id}`, resource, request: { method: 'PUT', url: `${resource.resourceType}/${resource.id}` } })

  add({
    resourceType: 'Patient', id: patient.id, meta: { profile: [`${AU}/au-core-patient`] },
    identifier: [
      ...(patient.medicare ? [{ type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0203', code: 'MC' }] }, system: 'http://ns.electronichealth.net.au/id/medicare-number', value: patient.medicare.replace(/\s/g, '') }] : []),
      ...(patient.ihi ? [{ system: 'http://ns.electronichealth.net.au/id/hi/ihi/1.0', value: patient.ihi }] : []),
    ],
    name: [{ family: patient.family, given: [patient.given] }], gender: patient.gender, birthDate: patient.birthDate,
    telecom: [patient.phone && { system: 'phone', value: patient.phone }, patient.email && { system: 'email', value: patient.email }].filter(Boolean),
  } as never)

  const gp = users.find((u) => u.id === plan.gpId)
  if (gp) add({ resourceType: 'Practitioner', id: gp.id, meta: { profile: [`${AU}/au-core-practitioner`] }, name: [{ text: gp.name }] } as never)

  const pc = conditions.filter((c) => c.patientId === patient.id)
  for (const c of pc) {
    add({
      resourceType: 'Condition', id: c.id, meta: { profile: [`${AU}/au-core-condition`] },
      clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: clinicalStatusCode(c.clinicalStatus) }] },
      category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-category', code: 'problem-list-item' }] }],
      code: { coding: c.code ? [c.code] : [], text: c.text },
      subject: ref('Patient', patient.id),
      onsetDateTime: c.onsetDate, abatementDateTime: c.abatementDate,
      note: [...c.subtypes.map((s) => ({ text: s.text })), ...(c.note ? [{ text: c.note }] : [])],
    } as never)
  }

  for (const m of medications.filter((x) => x.patientId === patient.id)) {
    add({
      resourceType: 'MedicationStatement', id: m.id, meta: { profile: [`${AU}/au-core-medicationstatement`] },
      status: m.status === 'active' ? 'active' : 'stopped',
      medicationCodeableConcept: { text: `${m.name}${m.strength ? ` ${m.strength}` : ''}` },
      subject: ref('Patient', patient.id), effectivePeriod: m.startDate ? { start: m.startDate } : undefined,
      reasonReference: m.conditionId ? [ref('Condition', m.conditionId)] : undefined,
      dosage: m.directions ? [{ text: m.directions }] : undefined,
    } as never)
  }

  const usedContacts = new Set<string>()
  const performer = (w: WhoRef) => {
    if (w.kind === 'patient') return ref('Patient', patient.id)
    if (w.kind === 'contact') { usedContacts.add(w.contactId); return ref('PractitionerRole', `role-${w.contactId}`) }
    return { display: w.role }
  }

  const activities: object[] = []
  const goalIds: string[] = []
  const shown = plan.rows.filter((r) => pc.find((c) => c.id === r.conditionId))
  for (const r of shown) for (const g of r.goals) {
    goalIds.push(g.id)
    add({
      resourceType: 'Goal', id: g.id,
      lifecycleStatus: 'active',
      achievementStatus: g.reviewOutcome === 'achieved' ? { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/goal-achievement', code: 'achieved' }] } : undefined,
      description: { text: g.text },
      subject: ref('Patient', patient.id),
      target: g.target || g.dueDate ? [{ detailString: g.target, dueDate: g.dueDate }] : undefined,
      addresses: [ref('Condition', r.conditionId)],
      note: g.patientWords ? [{ text: `Patient's words: ${g.patientWords}` }] : undefined,
    } as never)
    for (const a of g.actions) {
      if (a.ownerType === 'referral') {
        add({
          resourceType: 'ServiceRequest', id: a.id, status: plan.status === 'final' ? 'active' : 'draft', intent: 'plan',
          code: { text: a.text }, subject: ref('Patient', patient.id), reasonReference: [ref('Condition', r.conditionId)],
          performer: a.who.map(performer), occurrenceTiming: a.frequency ? { code: { text: a.frequency } } : undefined,
        } as never)
        activities.push({ reference: ref('ServiceRequest', a.id) })
      } else {
        activities.push({
          detail: {
            kind: 'ServiceRequest', status: 'not-started', description: a.text, goal: [ref('Goal', g.id)],
            reasonReference: [ref('Condition', r.conditionId)], performer: a.who.map(performer),
            scheduledString: a.frequency, extension: [{ url: 'urn:gplan:owner-type', valueCode: a.ownerType }],
            ...(a.medicationIds?.length ? { kind: 'MedicationRequest', productReference: undefined, description: `${a.text}: ${a.medicationIds.map((id) => medications.find((m) => m.id === id)?.name).filter(Boolean).join(', ')}` } : {}),
          },
        })
      }
    }
  }

  for (const id of usedContacts) {
    const c = contacts.find((x) => x.id === id)
    if (!c) continue
    add({ resourceType: 'Practitioner', id: `prac-${c.id}`, meta: { profile: [`${AU}/au-core-practitioner`] }, name: [{ text: c.name }] } as never)
    add({
      resourceType: 'PractitionerRole', id: `role-${c.id}`, meta: { profile: [`${AU}/au-core-practitionerrole`] },
      practitioner: ref('Practitioner', `prac-${c.id}`), code: [{ text: c.specialty }],
      identifier: c.providerNumber ? [{ system: 'http://ns.electronichealth.net.au/id/medicare-provider-number', value: c.providerNumber }] : undefined,
      telecom: [c.phone && { system: 'phone', value: c.phone }, c.fax && { system: 'fax', value: c.fax }, c.email && { system: 'email', value: c.email }].filter(Boolean),
    } as never)
  }

  add({
    resourceType: 'CarePlan', id: plan.id,
    status: plan.status === 'final' ? 'active' : 'draft', intent: 'plan',
    category: [{ text: 'GP Chronic Condition Management Plan' }],
    title: `GPCCMP ${plan.kind === 'review' ? 'review' : ''} v${plan.version}`.replace('  ', ' '),
    subject: ref('Patient', patient.id),
    period: { start: plan.created.slice(0, 10), end: plan.reviewDate },
    created: plan.created, author: gp ? ref('Practitioner', gp.id) : undefined,
    addresses: shown.map((r) => ref('Condition', r.conditionId)),
    goal: goalIds.map((id) => ref('Goal', id)),
    replaces: plan.previousPlanId ? [ref('CarePlan', plan.previousPlanId)] : undefined,
    activity: activities,
    note: [{ text: `Review due ${plan.reviewDate}` }],
  } as never)

  if (plan.consentShare) {
    add({
      resourceType: 'Consent', id: `consent-${plan.id}`, status: 'active',
      scope: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy' }] },
      category: [{ text: 'Share GPCCMP with care team' }], patient: ref('Patient', patient.id),
      dateTime: plan.finalisedAt ?? plan.created, sourceReference: ref('CarePlan', plan.id),
    } as never)
  }

  return { resourceType: 'Bundle', type: 'transaction', timestamp: new Date().toISOString(), entry: entries }
}
