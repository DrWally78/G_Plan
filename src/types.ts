// Data model for G.PLAN.
// Every entity is shaped so it maps one-to-one onto an HL7 FHIR R4 / AU Core resource.
// The mapping itself lives in fhir.ts.

export type ID = string

/** A coded concept (FHIR CodeableConcept, simplified). SNOMED CT-AU is the default system. */
export interface Coding {
  system: string // e.g. http://snomed.info/sct
  code: string
  display: string
}

/** FHIR Condition.clinicalStatus codes, plus the app's "not actively managed" reason. */
export type ClinicalStatus = 'active' | 'resolved' | 'remission' | 'inactive'

export const STATUS_LABEL: Record<ClinicalStatus, string> = {
  active: 'Active',
  resolved: 'Resolved',
  remission: 'In remission',
  inactive: 'Not actively managed',
}

/** AU Core Patient */
export interface Patient {
  id: ID
  given: string
  family: string
  birthDate: string // YYYY-MM-DD
  gender: 'female' | 'male' | 'other' | 'unknown'
  medicare?: string // identifier: Medicare number
  ihi?: string // identifier: Individual Healthcare Identifier
  email?: string
  phone?: string
  atsi?: boolean // Aboriginal and/or Torres Strait Islander (raises allied health cap to 10)
  myMedicare?: boolean // registered in MyMedicare at this practice
  carer?: string
}

export interface Subtype {
  id: ID
  text: string
  libraryId?: ID
  /** Set when a whole condition from the history was dropped in as a subtype. */
  fromConditionId?: ID
}

/** AU Core Condition. Lives in the patient's medical history; a plan row points to it. */
export interface Condition {
  id: ID
  patientId: ID
  libraryId?: ID
  text: string
  code?: Coding
  clinicalStatus: ClinicalStatus
  onsetDate?: string
  abatementDate?: string // set when made inactive
  subtypes: Subtype[] // more specific code / stage / severity / comments
  note?: string
}

/** Who carries out an action: a contact from the address book, the patient, or a practice role. */
export type WhoRef =
  | { id: ID; kind: 'contact'; contactId: ID }
  | { id: ID; kind: 'patient' }
  | { id: ID; kind: 'role'; role: string }

export type OwnerType = 'patient' | 'practice' | 'referral'

/** CarePlan.activity (patient / practice) or ServiceRequest (referral) */
export interface Action {
  id: ID
  libraryId?: ID
  text: string
  ownerType: OwnerType
  frequency?: string
  note?: string
  who: WhoRef[]
  /** Present on a "take medications" action: the patient's medications it covers. */
  medicationIds?: ID[]
}

export type ReviewOutcome = 'achieved' | 'ongoing' | 'changed'

/** FHIR Goal */
export interface Goal {
  id: ID
  libraryId?: ID
  text: string
  target?: string // e.g. "HbA1c ≤ 53 mmol/mol"
  dueDate?: string
  patientWords?: string // the patient's own words, shown in patient view
  reviewOutcome?: ReviewOutcome
  actions: Action[]
}

/** One horizontal chain on the board, starting at a condition. */
export interface PlanRow {
  id: ID
  conditionId: ID
  goals: Goal[]
}

export type PlanStatus = 'draft' | 'ready' | 'final'

export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = {
  draft: 'Draft',
  ready: 'Ready for GP',
  final: 'Final',
}

/** FHIR CarePlan (+ Consent + DocumentReference for the printed copy) */
export interface Plan {
  id: ID
  patientId: ID
  kind: 'new' | 'review' // MBS 965 vs 967
  status: PlanStatus
  created: string // ISO datetime
  reviewDate: string // YYYY-MM-DD
  gpId: ID // author / responsible GP (a practice user)
  draftedBy: ID
  finalisedBy?: ID
  finalisedAt?: string
  consentShare: boolean
  consentEmail: boolean
  copyOffered: boolean
  emailedAt?: string
  version: number
  previousPlanId?: ID
  rows: PlanRow[]
}

/** AU Core Practitioner + PractitionerRole + Organization, or HealthcareService */
export interface Contact {
  id: ID
  name: string
  specialty: string // profession / specialty, shown as "Name · Specialty"
  organisation?: string
  providerNumber?: string
  phone?: string
  fax?: string
  email?: string
  secureMessagingId?: string
  address?: string
  alliedHealth: boolean // counts toward the MBS allied health cap
}

export type LibraryType = 'condition' | 'subtype' | 'goal' | 'action'

export interface LibraryItem {
  id: ID
  type: LibraryType
  text: string
  code?: Coding
  /** Library ids of conditions this item is suggested for (drives palette filtering). */
  forConditions: ID[]
  ownerType?: OwnerType // actions
  target?: string // goals
  frequency?: string // actions
  medication?: boolean // a "take medications" action: lets you pick from the medication list
  scope: 'practice' | 'mine'
  ownerUserId?: ID // when scope is 'mine'
  favourite?: boolean
  derivedFrom?: ID // set when saved from an edit on the board
}

/** FHIR MedicationStatement (AU Core). One of the patient's regular medications. */
export interface Medication {
  id: ID
  patientId: ID
  name: string // e.g. Metformin
  strength?: string // e.g. 1 g modified release
  directions?: string // e.g. 1 tablet twice a day with meals
  conditionId?: ID // what it is for
  status: 'active' | 'stopped'
  startDate?: string
}

export interface PracticeUser {
  id: ID
  name: string
  role: 'gp' | 'nurse'
}
