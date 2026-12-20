import { createContext, useContext } from 'react'
import type { Socket } from '../planOps'
import type { ID, Plan, Patient } from '../types'
import type { PieceType } from '../dnd'

export type Selection = { type: PieceType; id: ID; conditionId?: ID } | null

export interface PendingLibSave {
  type: 'condition' | 'subtype' | 'goal' | 'action'
  text: string
  fromLibId?: ID
  forConditions: ID[]
  apply?: (newLibId: ID) => void
}

export interface BoardCtx {
  plan: Plan
  patient: Patient
  readOnly: boolean
  patientView: boolean
  selected: Selection
  select: (s: Selection) => void
  socket: Socket | null
  focusSocket: (s: Socket | null) => void
  activeType: PieceType | null
  offerLibSave: (p: PendingLibSave) => void
}

export const Ctx = createContext<BoardCtx>(null as unknown as BoardCtx)
export const useBoard = () => useContext(Ctx)
