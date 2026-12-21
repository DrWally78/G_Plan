// Made-up example data only. No real patients or providers.
import type { Condition, Contact, LibraryItem, Medication, OwnerType, Patient, Plan, PracticeUser } from './types'

const SCT = 'http://snomed.info/sct'

export const USERS: PracticeUser[] = [
  { id: 'u-gp', name: 'Dr Alex Morgan', role: 'gp' },
  { id: 'u-gp2', name: 'Dr Priya Shah', role: 'gp' },
  { id: 'u-rn', name: 'Sam Lee (RN)', role: 'nurse' },
]

interface CondSeed {
  key: string
  text: string
  code?: string
  subtypes: string[]
  goals: [string, string?][] // text, target
  actions: [string, OwnerType, string?][] // text, owner, frequency
}

const CONDS: CondSeed[] = [
  {
    key: 't2dm', text: 'Type 2 diabetes', code: '44054006',
    subtypes: ['Diet-controlled', 'Oral agents', 'Insulin', 'Peripheral neuropathy', 'Retinopathy', 'Diabetic kidney disease'],
    goals: [['HbA1c at or below target', 'HbA1c ≤ 53 mmol/mol (7%)'], ['Lose weight gradually', '5% loss in 6 months'], ['Protect feet from injury'], ['Protect eyesight'], ['Keep kidneys healthy', 'Annual ACR and eGFR']],
    actions: [['Check HbA1c every 3 months', 'practice', '3-monthly'], ['Annual foot check', 'referral', 'Yearly'], ['Retinal screening', 'referral', 'Every 2 years'], ['Meal plan review with dietitian', 'referral'], ['Walk 30 minutes, 5 days a week', 'patient', '5 days/week'], ['Check feet daily', 'patient', 'Daily'], ['Diabetes education session', 'referral'], ['Take medicines as prescribed', 'patient', 'Daily']],
  },
  {
    key: 'htn', text: 'Hypertension', code: '38341003',
    subtypes: ['Well controlled', 'Poorly controlled', 'On 2+ agents'],
    goals: [['Blood pressure at target', 'BP < 130/80'], ['Reduce salt intake', '< 5 g salt a day']],
    actions: [['Home BP monitoring', 'patient', 'Twice a week'], ['BP check at practice', 'practice', '3-monthly'], ['Reduce alcohol to 10 standard drinks a week or less', 'patient']],
  },
  {
    key: 'ihd', text: 'Ischaemic heart disease', code: '414545008',
    subtypes: ['Stable angina', 'Post-MI', 'Post-stent', 'Post-CABG'],
    goals: [['LDL cholesterol at target', 'LDL < 1.8 mmol/L'], ['Stay active without chest pain']],
    actions: [['Cardiac rehabilitation program', 'referral'], ['Cardiology review', 'referral', 'Yearly'], ['Carry GTN spray', 'patient']],
  },
  {
    key: 'hf', text: 'Heart failure', code: '84114007',
    subtypes: ['HFrEF', 'HFpEF', 'NYHA class II', 'NYHA class III'],
    goals: [['Avoid hospital admission'], ['Keep weight stable', 'Within 2 kg of dry weight']],
    actions: [['Daily weights, call practice if up 2 kg in 2 days', 'patient', 'Daily'], ['Heart failure nurse review', 'referral']],
  },
  {
    key: 'af', text: 'Atrial fibrillation', code: '49436004',
    subtypes: ['Paroxysmal', 'Persistent', 'Permanent', 'On anticoagulant'],
    goals: [['Prevent stroke'], ['Control heart rate', 'Resting HR < 110']],
    actions: [['Take anticoagulant daily', 'patient', 'Daily'], ['Kidney function blood test', 'practice', '6-monthly']],
  },
  {
    key: 'copd', text: 'COPD', code: '13645005',
    subtypes: ['Mild', 'Moderate', 'Severe', 'Current smoker', 'Ex-smoker'],
    goals: [['Breathe more easily day to day'], ['Fewer flare-ups', '< 2 flare-ups a year'], ['Stop smoking']],
    actions: [['Pulmonary rehabilitation', 'referral'], ['Inhaler technique check', 'practice', 'Each visit'], ['Written COPD action plan', 'practice'], ['Annual flu vaccine', 'practice', 'Yearly'], ['Quitline referral', 'referral']],
  },
  {
    key: 'asthma', text: 'Asthma', code: '195967001',
    subtypes: ['Mild', 'Moderate', 'Severe', 'Exercise-induced'],
    goals: [['Asthma well controlled', 'ACT score ≥ 20']],
    actions: [['Written asthma action plan', 'practice'], ['Use preventer daily', 'patient', 'Daily']],
  },
  {
    key: 'ckd', text: 'Chronic kidney disease', code: '709044004',
    subtypes: ['Stage 1', 'Stage 2', 'Stage 3a', 'Stage 3b', 'Stage 4', 'Stage 5', 'Albuminuria'],
    goals: [['Slow kidney decline', 'eGFR decline < 5 mL/min/yr']],
    actions: [['eGFR and ACR blood and urine tests', 'practice', '6-monthly'], ['Nephrology review', 'referral']],
  },
  {
    key: 'oa', text: 'Osteoarthritis', code: '396275006',
    subtypes: ['Knee', 'Hip', 'Hands', 'Bilateral'],
    goals: [['Reduce joint pain', 'Pain ≤ 3/10 most days'], ['Keep walking independently']],
    actions: [['Physiotherapy: strength program', 'referral'], ['Exercise physiology: gym program', 'referral'], ['Hydrotherapy class', 'patient', 'Weekly']],
  },
  {
    key: 'lbp', text: 'Chronic low back pain', code: '278860009',
    subtypes: ['Non-specific', 'With sciatica'],
    goals: [['Return to usual activities'], ['Reduce reliance on pain medicines']],
    actions: [['Physiotherapy: core strength', 'referral'], ['Daily stretching routine', 'patient', 'Daily']],
  },
  {
    key: 'dep', text: 'Depression', code: '35489007',
    subtypes: ['Mild', 'Moderate', 'Severe', 'Recurrent'],
    goals: [['Improve mood and daily functioning', 'K10 < 20'], ['Sleep 7 hours most nights']],
    actions: [['Psychology sessions', 'referral'], ['Mental health review', 'practice', '3-monthly'], ['Daily outdoor walk', 'patient', 'Daily']],
  },
  {
    key: 'anx', text: 'Anxiety disorder', code: '197480006',
    subtypes: ['Generalised', 'Panic disorder', 'Social anxiety'],
    goals: [['Manage worry so it does not stop daily life']],
    actions: [['CBT with psychologist', 'referral'], ['Practise breathing exercises', 'patient', 'Daily']],
  },
  {
    key: 'obes', text: 'Obesity', code: '414916001',
    subtypes: ['BMI 30 to 34.9', 'BMI 35 to 39.9', 'BMI 40+'],
    goals: [['Reach a healthier weight', '5 to 10% weight loss in 12 months']],
    actions: [['Dietitian review', 'referral'], ['Keep a food diary', 'patient', 'Daily'], ['Exercise physiology program', 'referral']],
  },
  {
    key: 'gdm', text: 'Gestational diabetes', code: '11687002',
    subtypes: ['Diet-controlled', 'Insulin'],
    goals: [['Yearly diabetes screening', 'HbA1c yearly']],
    actions: [['HbA1c blood test', 'practice', 'Yearly']],
  },
]

export const LIB_ID = (key: string) => `lib-c-${key}`

/** The special "take medications" action. */
export const MED_LIB_ITEM: LibraryItem = { id: 'lib-a-meds', type: 'action', text: 'Take medications', ownerType: 'patient', frequency: 'As directed', medication: true, forConditions: [], scope: 'practice', favourite: true }

/** Names offered when adding a medication (made-up list of common generics, not a drug database). */
export const MED_NAMES = ['Amlodipine', 'Apixaban', 'Atorvastatin', 'Bisoprolol', 'Budesonide/formoterol inhaler', 'Candesartan', 'Empagliflozin', 'Escitalopram', 'Furosemide', 'Gliclazide MR', 'Insulin glargine', 'Metformin', 'Metformin XR', 'Paracetamol SR', 'Perindopril', 'Rosuvastatin', 'Salbutamol inhaler', 'Sertraline', 'Spironolactone', 'Tiotropium inhaler', 'Vitamin D']

function buildLibrary(): LibraryItem[] {
  const items: LibraryItem[] = []
  for (const c of CONDS) {
    const cid = LIB_ID(c.key)
    items.push({ id: cid, type: 'condition', text: c.text, code: c.code ? { system: SCT, code: c.code, display: c.text } : undefined, forConditions: [], scope: 'practice' })
    c.subtypes.forEach((s, i) => items.push({ id: `lib-s-${c.key}-${i}`, type: 'subtype', text: s, forConditions: [cid], scope: 'practice' }))
    c.goals.forEach(([t, target], i) => items.push({ id: `lib-g-${c.key}-${i}`, type: 'goal', text: t, target, forConditions: [cid], scope: 'practice' }))
    c.actions.forEach(([t, o, f], i) => items.push({ id: `lib-a-${c.key}-${i}`, type: 'action', text: t, ownerType: o, frequency: f, forConditions: [cid], scope: 'practice' }))
  }
  // General items for every condition
  items.push({ id: 'lib-g-gen-0', type: 'goal', text: 'Understand my condition and medicines', forConditions: [], scope: 'practice' })
  items.push({ id: 'lib-a-gen-0', type: 'action', text: 'Medication review by pharmacist (HMR)', ownerType: 'referral', forConditions: [], scope: 'practice' })
  items.push(MED_LIB_ITEM)
  items.push({ id: 'lib-a-gen-1', type: 'action', text: 'Plan review with GP', ownerType: 'practice', frequency: '3-monthly', forConditions: [], scope: 'practice' })
  // Favourites so the palette has something at the top
  for (const id of ['lib-g-t2dm-0', 'lib-a-t2dm-0', 'lib-a-t2dm-4', 'lib-g-htn-0']) {
    const it = items.find((x) => x.id === id)
    if (it) it.favourite = true
  }
  return items
}

export const LIBRARY: LibraryItem[] = buildLibrary()

export const CONTACTS: Contact[] = [
  { id: 'ct-1', name: 'Tom Reid', specialty: 'Physiotherapist', organisation: 'Bayside Physio', providerNumber: '2345671A', phone: '03 9000 1101', email: 'tom@example.com', alliedHealth: true },
  { id: 'ct-2', name: 'Grace Nguyen', specialty: 'Dietitian', organisation: 'Healthy Plate Nutrition', providerNumber: '3456782B', phone: '03 9000 1102', email: 'grace@example.com', alliedHealth: true },
  { id: 'ct-3', name: 'Mark Ellis', specialty: 'Podiatrist', organisation: 'Step Well Podiatry', providerNumber: '4567893C', phone: '03 9000 1103', alliedHealth: true },
  { id: 'ct-4', name: 'Hannah Brooks', specialty: 'Diabetes educator', organisation: 'Northside Diabetes Centre', providerNumber: '5678904D', phone: '03 9000 1104', alliedHealth: true },
  { id: 'ct-5', name: 'Dr Lena Fischer', specialty: 'Psychologist', organisation: 'Clear Mind Psychology', providerNumber: '6789015E', phone: '03 9000 1105', alliedHealth: true },
  { id: 'ct-6', name: 'Ravi Patel', specialty: 'Exercise physiologist', organisation: 'Move Clinic', providerNumber: '7890126F', phone: '03 9000 1106', alliedHealth: true },
  { id: 'ct-7', name: 'Dr Chen Wu', specialty: 'Optometrist', organisation: 'Clear View Eyecare', providerNumber: '8901237G', phone: '03 9000 1107', alliedHealth: false },
  { id: 'ct-8', name: 'Dr Sarah Okafor', specialty: 'Cardiologist', organisation: 'Harbour Heart Specialists', providerNumber: '9012348H', phone: '03 9000 1108', fax: '03 9000 2108', alliedHealth: false },
  { id: 'ct-9', name: 'Dr James Kowalski', specialty: 'Endocrinologist', organisation: 'City Endocrine', providerNumber: '0123459J', phone: '03 9000 1109', alliedHealth: false },
  { id: 'ct-10', name: 'Olivia Martin', specialty: 'Pharmacist (HMR)', organisation: 'Corner Pharmacy', phone: '03 9000 1110', alliedHealth: false },
  { id: 'ct-11', name: 'Pulmonary Rehab Program', specialty: 'Respiratory service', organisation: 'Example Community Health', phone: '03 9000 1111', alliedHealth: false },
  { id: 'ct-12', name: 'Quitline', specialty: 'Smoking cessation', phone: '13 78 48', alliedHealth: false },
]

export const ROLES = ['Practice nurse', 'GP', 'Practice', 'Carer']

export const PATIENTS: Patient[] = [
  { id: 'p-1', given: 'Margaret', family: 'Example', birthDate: '1958-04-12', gender: 'female', medicare: '1234 56789 1', email: 'margaret.example@example.com', phone: '0400 000 001', myMedicare: true },
  { id: 'p-2', given: 'David', family: 'Sample', birthDate: '1949-11-03', gender: 'male', medicare: '2345 67890 1', email: 'david.sample@example.com', phone: '0400 000 002', myMedicare: true, carer: 'Ann Sample (wife)' },
  { id: 'p-3', given: 'Leila', family: 'Testcase', birthDate: '1975-07-22', gender: 'female', medicare: '3456 78901 1', email: 'leila.t@example.com', phone: '0400 000 003', atsi: true, myMedicare: false },
  { id: 'p-4', given: 'Ken', family: 'Mockford', birthDate: '1966-01-30', gender: 'male', medicare: '4567 89012 1', email: 'ken.m@example.com', phone: '0400 000 004', myMedicare: true },
]

const cond = (id: string, patientId: string, key: string, status: Condition['clinicalStatus'], subtypes: string[] = [], onset?: string, abatement?: string): Condition => {
  const c = CONDS.find((x) => x.key === key)!
  return {
    id, patientId, libraryId: LIB_ID(key), text: c.text,
    code: c.code ? { system: SCT, code: c.code, display: c.text } : undefined,
    clinicalStatus: status, onsetDate: onset, abatementDate: abatement,
    subtypes: subtypes.map((t, i) => ({ id: `${id}-s${i}`, text: t })),
  }
}

export const CONDITIONS: Condition[] = [
  cond('c-1', 'p-1', 't2dm', 'active', ['Oral agents', 'Peripheral neuropathy'], '2015-03-01'),
  cond('c-2', 'p-1', 'htn', 'active', ['Well controlled'], '2012-06-01'),
  cond('c-3', 'p-1', 'oa', 'active', ['Knee', 'Bilateral'], '2019-01-01'),
  cond('c-4', 'p-1', 'gdm', 'resolved', [], '1988-05-01', '1988-11-01'),
  cond('c-5', 'p-1', 'dep', 'remission', ['Mild'], '2009-02-01', '2011-02-01'),
  cond('c-6', 'p-2', 'copd', 'active', ['Moderate', 'Ex-smoker'], '2014-01-01'),
  cond('c-7', 'p-2', 'hf', 'active', ['HFrEF', 'NYHA class II'], '2020-08-01'),
  cond('c-8', 'p-2', 'af', 'active', ['Persistent', 'On anticoagulant'], '2020-08-01'),
  cond('c-9', 'p-2', 'ckd', 'active', ['Stage 3a'], '2021-03-01'),
  cond('c-10', 'p-3', 't2dm', 'active', ['Diet-controlled'], '2024-02-01'),
  cond('c-11', 'p-3', 'obes', 'active', ['BMI 35 to 39.9'], '2018-01-01'),
  cond('c-12', 'p-3', 'anx', 'active', ['Generalised'], '2022-05-01'),
  cond('c-13', 'p-4', 'lbp', 'active', ['With sciatica'], '2023-04-01'),
  cond('c-14', 'p-4', 'htn', 'active', [], '2021-09-01'),
]

const daysFromNow = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const isoDaysAgo = (n: number) => new Date(Date.now() - n * 864e5).toISOString()

export const PLANS: Plan[] = [
  {
    id: 'plan-1', patientId: 'p-1', kind: 'new', status: 'final', created: isoDaysAgo(85), reviewDate: daysFromNow(5),
    gpId: 'u-gp', draftedBy: 'u-gp', finalisedBy: 'u-gp', finalisedAt: isoDaysAgo(85), consentShare: true, consentEmail: true, copyOffered: true, version: 1,
    rows: [
      {
        id: 'r-1', conditionId: 'c-1', goals: [
          { id: 'g-1', libraryId: 'lib-g-t2dm-0', text: 'HbA1c at or below target', target: 'HbA1c ≤ 53 mmol/mol (7%)', patientWords: 'Get my sugar levels under control', actions: [
            { id: 'a-1', libraryId: 'lib-a-t2dm-0', text: 'Check HbA1c every 3 months', ownerType: 'practice', frequency: '3-monthly', who: [{ id: 'w-1', kind: 'role', role: 'Practice nurse' }] },
            { id: 'a-2', libraryId: 'lib-a-t2dm-6', text: 'Diabetes education session', ownerType: 'referral', who: [{ id: 'w-2', kind: 'contact', contactId: 'ct-4' }] },
            { id: 'a-2m', libraryId: 'lib-a-meds', text: 'Take medications', ownerType: 'patient', frequency: 'As directed', medicationIds: ['m-1', 'm-3'], who: [{ id: 'w-2m', kind: 'patient' }] },
          ] },
          { id: 'g-2', libraryId: 'lib-g-t2dm-2', text: 'Protect feet from injury', actions: [
            { id: 'a-3', libraryId: 'lib-a-t2dm-1', text: 'Annual foot check', ownerType: 'referral', frequency: 'Yearly', who: [{ id: 'w-3', kind: 'contact', contactId: 'ct-3' }] },
            { id: 'a-4', libraryId: 'lib-a-t2dm-5', text: 'Check feet daily', ownerType: 'patient', frequency: 'Daily', who: [{ id: 'w-4', kind: 'patient' }] },
          ] },
        ],
      },
      {
        id: 'r-2', conditionId: 'c-2', goals: [
          { id: 'g-3', libraryId: 'lib-g-htn-0', text: 'Blood pressure at target', target: 'BP < 130/80', actions: [
            { id: 'a-5', libraryId: 'lib-a-htn-0', text: 'Home BP monitoring', ownerType: 'patient', frequency: 'Twice a week', who: [{ id: 'w-5', kind: 'patient' }] },
          ] },
        ],
      },
      {
        id: 'r-3', conditionId: 'c-3', goals: [
          { id: 'g-4', libraryId: 'lib-g-oa-0', text: 'Reduce joint pain', target: 'Pain ≤ 3/10 most days', actions: [
            { id: 'a-6', libraryId: 'lib-a-oa-0', text: 'Physiotherapy: strength program', ownerType: 'referral', who: [{ id: 'w-6', kind: 'contact', contactId: 'ct-1' }] },
          ] },
        ],
      },
    ],
  },
  {
    id: 'plan-2', patientId: 'p-2', kind: 'new', status: 'ready', created: isoDaysAgo(1), reviewDate: daysFromNow(90),
    gpId: 'u-gp', draftedBy: 'u-rn', consentShare: false, consentEmail: false, copyOffered: false, version: 1,
    rows: [
      {
        id: 'r-4', conditionId: 'c-6', goals: [
          { id: 'g-5', libraryId: 'lib-g-copd-0', text: 'Breathe more easily day to day', actions: [
            { id: 'a-7', libraryId: 'lib-a-copd-0', text: 'Pulmonary rehabilitation', ownerType: 'referral', who: [{ id: 'w-7', kind: 'contact', contactId: 'ct-11' }] },
            { id: 'a-8', libraryId: 'lib-a-copd-1', text: 'Inhaler technique check', ownerType: 'practice', frequency: 'Each visit', who: [] },
          ] },
        ],
      },
      { id: 'r-5', conditionId: 'c-7', goals: [] },
    ],
  },
]

export const MEDICATIONS: Medication[] = [
  { id: 'm-1', patientId: 'p-1', name: 'Metformin XR', strength: '1 g', directions: '1 tablet twice a day with meals', conditionId: 'c-1', status: 'active' },
  { id: 'm-2', patientId: 'p-1', name: 'Perindopril', strength: '5 mg', directions: '1 tablet in the morning', conditionId: 'c-2', status: 'active' },
  { id: 'm-3', patientId: 'p-1', name: 'Atorvastatin', strength: '20 mg', directions: '1 tablet at night', conditionId: 'c-1', status: 'active' },
  { id: 'm-4', patientId: 'p-1', name: 'Paracetamol SR', strength: '665 mg', directions: '2 tablets up to three times a day when needed', conditionId: 'c-3', status: 'active' },
  { id: 'm-5', patientId: 'p-2', name: 'Tiotropium inhaler', strength: '2.5 microgram', directions: '2 puffs once a day', conditionId: 'c-6', status: 'active' },
  { id: 'm-6', patientId: 'p-2', name: 'Bisoprolol', strength: '2.5 mg', directions: '1 tablet in the morning', conditionId: 'c-7', status: 'active' },
  { id: 'm-7', patientId: 'p-2', name: 'Furosemide', strength: '40 mg', directions: '1 tablet in the morning', conditionId: 'c-7', status: 'active' },
  { id: 'm-8', patientId: 'p-2', name: 'Apixaban', strength: '5 mg', directions: '1 tablet twice a day', conditionId: 'c-8', status: 'active' },
  { id: 'm-9', patientId: 'p-3', name: 'Sertraline', strength: '50 mg', directions: '1 tablet in the morning', conditionId: 'c-12', status: 'active' },
  { id: 'm-10', patientId: 'p-4', name: 'Amlodipine', strength: '5 mg', directions: '1 tablet in the morning', conditionId: 'c-14', status: 'active' },
]
