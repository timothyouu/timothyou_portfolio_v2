export type ChangelogEntry = {
  version: string
  date: string
  changes: string[]
}

// Newest first. CURRENT_VERSION is derived from the top entry, so bumping the
// site version is just a matter of adding a new entry here.
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.1.7',
    date: '2026-12-26',
    changes: [
      'the terminal fills the screen on sideways phones, and is bigger on tablets, where you can drag it by touch',
      'the campfire and snowman are drawn larger on tablets, and the keyboard gets out of the way so you can play',
      'short hints walk you through your first snowman, and snowmen shuffle aside when a fire is lit so you can see both',
      'more snow on phones, and brighter holiday lights',
    ],
  },
  {
    version: '2.1.6',
    date: '2026-12-26',
    changes: [
      'the terminal keeps telling you how to put the campfire out when you toss on another log',
    ],
  },
  {
    version: '2.1.5',
    date: '2026-12-26',
    changes: [
      'animations now play even when your device has them turned off. switch motion off in settings to keep the page still',
    ],
  },
  {
    version: '2.1.4',
    date: '2026-12-25',
    changes: [
      "the campfire and snowman are now in the terminal's easter egg list. type egg to see them",
      "the terminal finishes it's chilly, put it out, and snowman as you type, and fixes small typos like chily or snowmna",
    ],
  },
  {
    version: '2.1.3',
    date: '2026-12-25',
    changes: [
      "tell the terminal it's chilly and it lights an ASCII campfire that warms the page, bends in the wind, and melts the snow. say put it out when you're done",
      'the flames and smoke move with your cursor, and a bigger terminal gives off more light',
      'snow and icicles now settle on the terminal over the holidays. clear the terminal, roll the snow into balls and stack three to build a snowman',
      'a light breeze blows through the snow',
      'the fire, snow, and snowman are drawn larger on phones',
    ],
  },
  {
    version: '2.1.2',
    date: '2026-12-25',
    changes: [
      'hung typed holiday lights under the top bar through January 2. switch them off in settings, and they stop twinkling if you prefer reduced motion',
    ],
  },
  {
    version: '2.1.1',
    date: '2026-12-25',
    changes: [
      'it snows here from December 1 through January 2. turn it off in settings, and it stays off if you prefer reduced motion',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-24',
    changes: [
      'added a draggable hackathon badge to the homepage. flip it over to open a project',
      'added Figillion, a multiplayer Figma trivia game, and noted that Tenet was built at LA Hacks 2026',
      "kept Ender's Bench and Encore previews in landscape as the images load",
      'projects now scroll into view as they open, with smoother transitions that respect reduced motion',
      'updated my bio and FullyHacks director role, and added links to my Cal Hacks and CSU AI Summer Camp awards',
      'trimmed terminal help and autocomplete to nine essentials and made contact links clickable',
      'removed the blinking cursor beside my name and put the webring arrows on either side of my name in the footer',
    ],
  },
  {
    version: '2.0.6',
    date: '2026-11-05',
    changes: [
      'added three full-window terminal games that follow the light and dark themes',
      'type snake to play Snake with WASD or the arrow keys',
      'type tetris to play Tetris. Press C to hold or swap a piece once before it locks',
      'Snake and Tetris now save separate high scores in your browser',
      'type etch to draw with WASD, the arrow keys, or by dragging. Press C to clear the sketch',
    ],
  },
  {
    version: '2.0.5',
    date: '2026-10-29',
    changes: [
      "replaced AI Recipe Assistant with Ender's Bench and Encore, and reordered featured projects",
      "updated project descriptions, tech stacks, and links, including Ender's Bench's 4th-place SpacetimeDB award",
      "added Encore's glasses preview and both Ender's Bench simulation previews on hover or tap",
      "updated Ender's Bench and Tenet hardware details to DGX Spark",
      'updated whoami for OpenAI Product Lab and split Product Lab and ChatGPT Student Lab into separate experience entries',
      'updated my IEMs to SIMGOT SuperMix 4',
      'replaced my resume across both portfolio versions',
      'terminal: help now lists every command, with current project details, tech stacks, and experience/gear shortcuts',
      'terminal: improved project-name matching and autocomplete, and updated whoami',
    ],
  },
  {
    version: '2.0.4',
    date: '2026-07-27',
    changes: [
      'featured projects now include Policy Intelligence Assistant and Oculi',
      'updated community roles — FullyHacks title is now Director · Marketing · Operations',
      'reordered the experience timeline',
      'updated resume',
      'whoami now notes I\'m Director of FullyHacks, working on bringing it to life',
    ],
  },
  {
    version: '2.0.3',
    date: '2026-07-27',
    changes: [
      'added Policy Intelligence Assistant and Oculi to featured projects',
      'reordered the experience timeline and retitled the FullyHacks role',
    ],
  },
  {
    version: '2.0.2',
    date: '2026-05-31',
    changes: [
      'music column now auto-updates daily with my real top tracks (via last.fm)',
      'added `untimmy` and `unmatcha` to leave the easter-egg themes and return to your light/dark theme',
      'tidied `help` so every command fits on one line; shortened `disconnect network` to `disc network`',
      'mobile: terminal now shrinks with the on-screen keyboard so the input line stays visible',
      'mobile: centered the footer — webring, copyright, and socials',
    ],
  },
  {
    version: '2.0.1',
    date: '2026-05-31',
    changes: [
      'fixed font switching — settings dropdown and the `font` command now actually change the typeface',
      'restyled the terminal launcher button and made the settings toggles more compact',
      'moved the webring into the footer; unified the v1 nav colors',
      'renamed the `tim` command to `timmy` and tidied `disconnect network`',
      'added the site favicon',
      'mobile: terminal now opens full-screen with a close button',
      'mobile: navbar collapses into a burger menu',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-05-31',
    changes: [
      'launched the terminal portfolio (v2)',
      'interactive shell with cd/ls navigation, autocomplete, history, and easter eggs',
      'home and about pages with ascii ↔ photo hover reveals',
      'light/dark themes plus selectable mono fonts',
      'matcha and lavender easter-egg themes',
      '`disconnect network` hides a playable dino game',
      'v1 ↔ v2 version toggle',
    ],
  },
]

export const CURRENT_VERSION = CHANGELOG[0].version
