export type BadgeProject = {
  /** Must match a title in HOME_PROJECTS. */
  title: string
  event: string
  winner?: boolean
}

export const BADGE_ROLE = 'director, FullyHacks'

export const BADGE_PROJECTS: BadgeProject[] = [
  { title: "Ender's Bench", event: 'Cal Hacks 13.0', winner: true },
  { title: 'Encore', event: 'LA Hacks AI Hackathon' },
  { title: 'Tenet', event: 'LA Hacks 2026' },
  { title: 'Policy Intelligence Assistant', event: 'CSU AI Summer Camp', winner: true },
  { title: 'Figillion', event: 'Figma Campus Leaders' },
]
