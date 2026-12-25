import type { CSSProperties } from 'react'

// One swag of wire. Every bulb hangs a row below its stretch of wire.
const WIRE = [
  "`-._                    _.-'",
  "    `-._            _.-'    ",
  "        `-.______.-'        ",
]
const SWAG_BULBS = [
  { row: 1, col: 2 }, { row: 2, col: 7 }, { row: 3, col: 11 },
  { row: 3, col: 16 }, { row: 2, col: 20 }, { row: 1, col: 25 },
]
const COLORS = ['red', 'gold', 'green', 'blue']
const SWAGS = 18 // enough to cross a 3840px window

const wire = WIRE.map((row) => row.repeat(SWAGS)).join('\n')
const bulbs = Array.from({ length: SWAGS }, (_, swag) =>
  SWAG_BULBS.map(({ row, col }) => ({ row, col: swag * WIRE[0].length + col })),
).flat().map((bulb, order) => ({ ...bulb, order }))

/** Every other bulb. The two halves twinkle in turn, so only two layers animate. */
function Bulbs({ half }: { half: 0 | 1 }) {
  return (
    <div className="holiday-lights-bulbs">
      {bulbs.filter(({ order }) => order % 2 === half).map(({ row, col, order }) => (
        <span
          key={order}
          style={{ left: `${col}ch`, top: `${row}em`, '--bulb': `var(--${COLORS[order % COLORS.length]})`, '--order': order } as CSSProperties}
        >o</span>
      ))}
    </div>
  )
}

/** Typed holiday lights strung under the top bar. */
export default function HolidayLights() {
  return (
    <div className="holiday-lights" aria-hidden="true">
      <pre>{wire}</pre>
      <Bulbs half={0} />
      <Bulbs half={1} />
    </div>
  )
}
