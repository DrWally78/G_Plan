import type { CollisionDetection } from '@dnd-kit/core'
import { pointerWithin } from '@dnd-kit/core'
import type { ID, LibraryType, WhoRef } from './types'

export type PieceType = LibraryType | 'who'

export type WhoSpec = { kind: 'contact'; contactId: ID } | { kind: 'patient' } | { kind: 'role'; role: string }
export const whoFromSpec = (spec: WhoSpec, id: ID): WhoRef => ({ ...spec, id }) as WhoRef

export type DragData =
  | { src: 'palette'; type: LibraryType; libId: ID }
  | { src: 'palette'; type: 'who'; who: WhoSpec }
  | { src: 'history'; type: 'condition'; conditionId: ID }
  | { src: 'board'; type: 'condition'; rowId: ID; conditionId: ID }
  | { src: 'board'; type: 'subtype'; conditionId: ID; subtypeId: ID }
  | { src: 'board'; type: 'goal'; goalId: ID }
  | { src: 'board'; type: 'action'; actionId: ID }
  | { src: 'board'; type: 'who'; whoId: ID }

export type DropData =
  | { zone: 'newrow'; accepts: PieceType[] }
  | { zone: 'row'; rowId: ID; conditionId: ID; accepts: PieceType[] }
  | { zone: 'subtypes'; conditionId: ID; accepts: PieceType[] }
  | { zone: 'goals'; rowId: ID; beforeGoalId?: ID; accepts: PieceType[] }
  | { zone: 'actions'; goalId: ID; beforeActionId?: ID; accepts: PieceType[] }
  | { zone: 'who'; actionId: ID; accepts: PieceType[] }
  | { zone: 'trash'; accepts: PieceType[] }
  | { zone: 'history'; accepts: PieceType[] }

/** The socket a piece fits. Used for hints when a piece is dropped in the wrong place. */
export const HINT: Record<PieceType, string> = {
  condition: 'Drop a condition at the bottom to start a new row, or onto another condition to make it a subtype',
  subtype: 'Subtypes and comments stack under a condition',
  goal: 'Goals attach to the right of a condition',
  action: 'Actions attach to a goal',
  who: 'Who pieces attach to an action',
}

/** Which zones a dragged piece may land in. */
export function canDrop(drag: DragData, drop: DropData): boolean {
  if (drop.zone === 'trash') return drag.src === 'board'
  if (drop.zone === 'history') return drag.src === 'board' && drag.type === 'condition'
  if (drop.zone === 'row') {
    if (drag.type === 'condition') return !(drag.src === 'board' && drag.rowId === drop.rowId) && !(drag.src === 'history' && drag.conditionId === drop.conditionId)
    return drag.type === 'goal' || drag.type === 'subtype'
  }
  return drop.accepts.includes(drag.type)
}

const area = (r: { width: number; height: number }) => r.width * r.height

/**
 * Magnetic snap: only sockets that accept the piece are candidates. Among the ones under the
 * pointer, the smallest (most specific) wins. With none under the pointer, a socket within
 * MAGNET px pulls the piece in.
 */
const MAGNET = 36
export const snapCollision: CollisionDetection = (args) => {
  const drag = args.active.data.current as DragData | undefined
  if (!drag) return []
  const valid = args.droppableContainers.filter((c) => {
    const d = c.data.current as DropData | undefined
    return d && canDrop(drag, d)
  })
  const within = pointerWithin({ ...args, droppableContainers: valid })
  if (within.length) {
    return within
      .map((c) => ({ c, a: area(args.droppableRects.get(c.id) ?? { width: 1e9, height: 1 }) }))
      .sort((x, y) => x.a - y.a)
      .map((x) => x.c)
  }
  const pt = args.pointerCoordinates
  if (!pt) return []
  // nearest valid socket to the pointer
  let best: (typeof valid)[number] | undefined, bestD = Infinity
  for (const c of valid) {
    if ((c.data.current as DropData).zone === 'trash') continue
    const r = args.droppableRects.get(c.id)
    if (!r) continue
    const d = Math.hypot(Math.max(0, r.left - pt.x, pt.x - (r.left + r.width)), Math.max(0, r.top - pt.y, pt.y - (r.top + r.height)))
    if (d < bestD) { bestD = d; best = c }
  }
  if (!best) return []
  if (!best) return []
  return bestD <= MAGNET ? [{ id: best.id, data: { droppableContainer: best, value: bestD } }] : []
}
