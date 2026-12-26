/** Phones, upright or sideways, where the terminal fills the window. Matches the media query in v2.css. */
export const FULL_WINDOW = '(max-width: 760px), (pointer: coarse) and (max-height: 500px)'
export const TOUCH = '(pointer: coarse)'

export const matches = (query: string): boolean =>
  typeof window !== 'undefined' && (window.matchMedia?.(query).matches ?? false)
