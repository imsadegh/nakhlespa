import { expect, test } from 'bun:test'
import { isSlotDTOList } from '../src/lib/slot-response'

test('accepts a valid slots array from the availability API', () => {
  expect(isSlotDTOList([{ startTime: '09:00', endTime: '10:07', taken: false, availableCount: 2 }])).toBe(true)
})

test('rejects API error objects and malformed slot rows', () => {
  expect(isSlotDTOList({ error: 'Internal error' })).toBe(false)
  expect(isSlotDTOList([{ startTime: '09:00' }])).toBe(false)
})
