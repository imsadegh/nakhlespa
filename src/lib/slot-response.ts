import type { SlotDTO } from '@/types'

export function isSlotDTOList(value: unknown): value is SlotDTO[] {
  return Array.isArray(value) && value.every(slot =>
    slot !== null && typeof slot === 'object' &&
    typeof slot.startTime === 'string' &&
    typeof slot.endTime === 'string' &&
    typeof slot.taken === 'boolean' &&
    typeof slot.availableCount === 'number' &&
    (slot.expired === undefined || typeof slot.expired === 'boolean'),
  )
}
