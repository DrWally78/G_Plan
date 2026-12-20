import type { Condition, Contact, Patient, Plan } from './types'

export interface Check { ok: boolean; text: string; blocking: boolean }

export function activeRows(plan: Plan, conditions: Condition[]) {
  return plan.rows.filter((r) => conditions.find((c) => c.id === r.conditionId)?.clinicalStatus === 'active')
}

export function alliedHealthCount(plan: Plan, conditions: Condition[], contacts: Contact[]) {
  let n = 0
  for (const r of activeRows(plan, conditions)) for (const g of r.goals) for (const a of g.actions) for (const w of a.who) {
    if (w.kind === 'contact' && contacts.find((c) => c.id === w.contactId)?.alliedHealth) n++
  }
  return n
}

export function planChecks(plan: Plan, patient: Patient, conditions: Condition[], contacts: Contact[]): Check[] {
  const rows = activeRows(plan, conditions)
  let noGoal = 0, noAction = 0, noWho = 0
  for (const r of rows) {
    if (!r.goals.length) noGoal++
    for (const g of r.goals) {
      if (!g.actions.length) noAction++
      for (const a of g.actions) if (!a.who.length) noWho++
    }
  }
  const cap = patient.atsi ? 10 : 5
  const ah = alliedHealthCount(plan, conditions, contacts)
  const patientAction = rows.some((r) => r.goals.some((g) => g.actions.some((a) => a.ownerType === 'patient' || a.who.some((w) => w.kind === 'patient'))))
  return [
    { ok: rows.length > 0, text: 'At least one condition on the plan', blocking: true },
    { ok: noGoal === 0, text: noGoal ? `${noGoal} condition${noGoal > 1 ? 's have' : ' has'} no goal` : 'Every condition has a goal', blocking: true },
    { ok: noAction === 0, text: noAction ? `${noAction} goal${noAction > 1 ? 's have' : ' has'} no action` : 'Every goal has an action', blocking: true },
    { ok: noWho === 0, text: noWho ? `${noWho} action${noWho > 1 ? 's have' : ' has'} nobody assigned` : 'Every action has someone assigned', blocking: true },
    { ok: patientAction, text: patientAction ? 'Includes actions the patient will take' : 'No actions for the patient yet (MBS asks for patient actions)', blocking: false },
    { ok: !!plan.reviewDate, text: plan.reviewDate ? 'Review date set' : 'No review date', blocking: true },
    { ok: plan.consentShare, text: plan.consentShare ? 'Consent to share with the care team recorded' : 'Consent to share with the care team not recorded', blocking: true },
    { ok: ah <= cap, text: `${ah} allied health referral${ah === 1 ? '' : 's'}; Medicare funds up to ${cap} allied health visits a year`, blocking: false },
    { ok: !!patient.myMedicare, text: patient.myMedicare ? 'Patient registered in MyMedicare at this practice' : 'Patient not registered in MyMedicare here: check eligibility', blocking: false },
  ]
}
