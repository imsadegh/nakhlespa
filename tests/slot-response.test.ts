import { expect, test } from 'bun:test'
import { hasBookableSlots, isSlotDTOList } from '../src/lib/slot-response'

test('accepts a valid slots array from the availability API', () => {
  expect(isSlotDTOList([{ startTime: '09:00', endTime: '10:07', taken: false, availableCount: 2 }])).toBe(true)
})

test('rejects API error objects and malformed slot rows', () => {
  expect(isSlotDTOList({ error: 'Internal error' })).toBe(false)
  expect(isSlotDTOList([{ startTime: '09:00' }])).toBe(false)
})

test('marks a date unavailable when every returned slot is taken, expired, or in the past', () => {
  const now = new Date('2026-11-03T09:20:00Z')
  expect(hasBookableSlots([
    { startTime: '09:00', endTime: '10:00', taken: true, availableCount: 0 },
    { startTime: '12:00', endTime: '13:00', taken: false, expired: true, availableCount: 2 },
    { startTime: '12:30', endTime: '13:30', taken: false, availableCount: 2 },
  ], '2026-11-03', now)).toBe(false)
  expect(hasBookableSlots([
    { startTime: '13:00', endTime: '14:00', taken: false, availableCount: 1 },
  ], '2026-11-03', now)).toBe(true)
})
