import { isHolidaySeason } from '@/lib/v2/season'

test.each([
  [new Date(2026, 10, 30, 23, 59), false],
  [new Date(2026, 11, 1), true],
  [new Date(2026, 11, 25), true],
  [new Date(2027, 0, 2, 23, 59), true],
  [new Date(2027, 0, 3), false],
  [new Date(2027, 6, 4), false],
])('%s is in season: %s', (date, expected) => {
  expect(isHolidaySeason(date)).toBe(expected)
})
