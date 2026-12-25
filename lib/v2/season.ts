/** Dec 1 through Jan 2, by the visitor's own clock. */
export function isHolidaySeason(date: Date = new Date()): boolean {
  const month = date.getMonth()
  return month === 11 || (month === 0 && date.getDate() <= 2)
}
