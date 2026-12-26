'use client'

import { lazy, Suspense, useMemo, useState, useEffect, useLayoutEffect, useRef, Fragment, type ReactNode } from 'react'
import { LINKS } from '@/data/v2/config'
import { HOME_PROJECTS } from '@/data/v2/projects'
import { asksForSnowman, coolClimate, finishWeather, fireRequest, fixWeatherTypo, WEATHER_LINES } from '@/lib/v2/climate'
import { motionOff } from '@/lib/v2/motion'
import { FULL_WINDOW, matches, TOUCH } from '@/lib/v2/screen'
import Changelog from './Changelog'

export type TerminalApi = {
  goTo: (p: string) => void
  navigate: (p: string, id: string | null) => void
  setTheme: (t: string) => void
  setVersion: (v: string) => void
  setTweak: (k: string, v: unknown) => void
  getState: () => { page: string; theme: string; version: string; font: string; asciiSize: number; hoverReveal: string | boolean }
  openProject: (title: string) => void
  scrollTo: (id: string) => void
  close: () => void
}

const Tetris = lazy(() => import('./Tetris'))
const EtchSketch = lazy(() => import('./EtchSketch'))
const SnakeGame = lazy(() => import('./SnakeGame'))
const DinoGame = lazy(() => import('./DinoGame'))
const Campfire = lazy(() => import('./Campfire'))
const games = { snake: SnakeGame, tetris: Tetris, etch: EtchSketch }
type GameName = keyof typeof games

type CommandContext = {
  out: (text: string) => void
  ok: (text: string) => void
  err: (text: string) => void
  node: (node: ReactNode) => void
  playGame: (game: GameName) => void
  clear: () => void
  close: () => void
}
type Command = {
  desc: string
  hidden?: boolean
  usage?: string
  args?: string[] | (() => string[])
  run: (args: string[], ctx: CommandContext) => void
}

function projectKey(value: string): string {
  return value.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}
const ESSENTIALS = ['help', 'ls', 'cd', 'open', 'whoami', 'resume', 'contact', 'clear', 'exit']
const SETTINGS = ['theme', 'font', 'reveal']
const EXTRAS = [...SETTINGS, 'changelog', 'snake', 'tetris', 'etch']
const EGGS = ['sudo', 'rm', 'coffee', 'matcha', 'unmatcha', 'timmy', 'untimmy', 'disc', 'disconnect']

function WelcomeBanner() {
  return (
    <div className="term-block">
      <div className="term-line out"><span className="accent">timothy_ou</span> :: interactive shell</div>
      <div className="term-line out" style={{ color: 'var(--fg-dim)' }}>
        Try <span className="accent">help</span> or <span className="accent">ls</span> to get started.
      </div>
    </div>
  );
}

export function buildCommands(api: TerminalApi, getNavPath: () => string[], setNavPath: (p: string[]) => void) {
  const L = LINKS;
  const projects = (HOME_PROJECTS).map((p) => ({
    key: projectKey(p.title),
    title: p.title,
    blurb: p.blurb,
  }));
  const projectKeys = projects.map((p) => p.key);

  const openUrl = (url: string) => { window.open(url, '_blank', 'noopener'); };

  const makeEasterToggle = (theme: string, onMsg: string, offMsg: string) => ({
    hidden: true,
    desc: `toggle ${theme} mode`,
    run: (a: string[], ctx: CommandContext) => {
      const current = (window as any).PORTFOLIO_EASTER || 'none'
      const next = current === theme ? 'none' : theme
      ;(window as any).PORTFOLIO_EASTER = next
      window.dispatchEvent(new CustomEvent('portfolio:easter', { detail: { theme: next } }))
      document.body.classList.toggle(theme, next === theme)
      const other = theme === 'matcha' ? 'lavender' : 'matcha'
      document.body.classList.remove(other)
      ctx.ok(next === theme ? onMsg : offMsg)
    },
  })

  const makeEasterOff = (theme: string, offMsg: string) => ({
    hidden: true,
    desc: `leave ${theme} mode`,
    run: (a: string[], ctx: CommandContext) => {
      const wasOn = ((window as any).PORTFOLIO_EASTER || 'none') === theme
      ;(window as any).PORTFOLIO_EASTER = 'none'
      window.dispatchEvent(new CustomEvent('portfolio:easter', { detail: { theme: 'none' } }))
      document.body.classList.remove(theme)
      ctx.ok(wasOn ? `${theme} mode off — back to ${api.getState().theme} theme` : `${theme} mode is already off.`)
    },
  })

  const contacts = [
    ['Email', L.email],
    ['GitHub', L.github],
    ['LinkedIn', L.linkedin],
    ['Website', L.web],
    ['X', L.x],
  ]

  // navigable filesystem: dir -> { page, section id }
  const DESTS: Record<string, { page: string; id: string | null }> = {
    home:       { page: 'home', id: null },
    about:      { page: 'about', id: 'about-top' },
    projects:   { page: 'home', id: 'projects' },
    experience: { page: 'about', id: 'experience' },
    community:  { page: 'about', id: 'community' },
    awards:     { page: 'about', id: 'awards' },
    ram:        { page: 'about', id: 'ram' },
    lore:       { page: 'about', id: 'lore' },
  };

  const commandList = (names: string[], phrases: Record<string, string> = {}) => (
    <div className="term-block term-cols">
      {names.map(name => (
        <Fragment key={name}>
          <div className="k">{name}{cmds[name].usage && ' ' + cmds[name].usage}</div>
          <div className="v">{cmds[name].desc}</div>
        </Fragment>
      ))}
      {Object.entries(phrases).map(([line, desc]) => (
        <Fragment key={line}>
          <div className="k">{line}</div>
          <div className="v">{desc}</div>
        </Fragment>
      ))}
    </div>
  )

  const cmds: Record<string, Command> = {
    help: {
      desc: 'show commands',
      run: (_, ctx) => ctx.node(commandList(ESSENTIALS)),
    },
    extras: {
      hidden: true,
      desc: 'optional commands',
      run: (_, ctx) => ctx.node(commandList(EXTRAS)),
    },
    egg: {
      hidden: true,
      desc: 'easter eggs',
      run: (_, ctx) => ctx.node(commandList(EGGS, WEATHER_LINES)),
    },
    cd: {
      desc: 'go to a section',
      usage: '<dir>',
      args: () => Object.keys(DESTS).concat(['settings', '~', '..']),
      run: (args: string[], ctx: CommandContext) => {
        let dest = (args[0] || '').toLowerCase().replace(/^\.?\/+/, '').replace(/\/+$/, '');
        // back / root
        if (!dest || dest === '~') {
          setNavPath([]); api.navigate('home', null); ctx.ok('cd ~/'); return;
        }
        if (dest === '..') {
          const cur = getNavPath();
          if (cur.length === 0) { ctx.ok('cd ~/'); return; }
          const parent = cur.slice(0, -1);
          setNavPath(parent);
          if (parent.length === 0) { api.navigate('home', null); }
          else { const pk = parent[parent.length - 1]; const d = DESTS[pk]; if (d) api.navigate(d.page, d.id); }
          ctx.ok('cd ~/' + (parent.length ? parent.join('/') : ''));
          return;
        }
        // settings
        if (dest === 'settings') { setNavPath(['settings']); ctx.ok('cd ~/settings'); return; }
        // navigate destinations
        const d = DESTS[dest];
        if (!d) return ctx.err(`cd: no such directory: ${dest} — run ls`);
        const subDirs = ['experience', 'community', 'awards', 'ram', 'lore'];
        const newPath = dest === 'home' ? [] : subDirs.includes(dest) ? ['about', dest] : [dest];
        setNavPath(newPath);
        api.navigate(d.page, d.id);
        ctx.ok('cd ~/' + newPath.join('/'));
      },
    },
    ls: {
      desc: 'list contents',
      usage: '[projects]',
      args: ['projects'],
      run: (args: string[], ctx: CommandContext) => {
        const cwd = getNavPath();
        // settings directory listing
        if (cwd[0] === 'settings' && (args[0] || '') !== 'projects') {
          ctx.node(
            <div className="term-block">
              <div className="term-line out" style={{ marginBottom: 4 }}><span className="accent">~/settings/</span></div>
              <div className="term-cols">
                <div className="k">theme [light|dark]</div><div className="v">switch color theme</div>
                <div className="k">font &lt;name&gt;</div><div className="v">change mono font</div>
                <div className="k">reveal [ascii|realistic]</div><div className="v">photo reveal mode</div>
                <div className="k">cd ..</div><div className="v">back to ~/</div>
              </div>
            </div>
          );
          return;
        }
        if ((args[0] || '').toLowerCase() === 'projects' || (!args.length && cwd[0] === 'projects')) {
          ctx.node(
            <div className="term-block">
              {projects.map((p) => (
                <div className="term-line out" key={p.key}>
                  <span className="accent">{p.key}</span>{'  '}{p.blurb}
                </div>
              ))}
              <div className="term-line out" style={{ marginTop: 6, color: 'var(--fg-dim)' }}>
                {projects.length} projects &middot; run <span className="accent">open &lt;name&gt;</span> to view
              </div>
            </div>
          );
          return;
        }
        ctx.node(
          <div className="term-block">
            <div className="term-line out"><span className="accent">home/</span></div>
            <div className="term-line out"><span className="accent">about/</span></div>
            <div className="term-line out" style={{ paddingLeft: 18, color: 'var(--fg-muted)' }}>experience  community  awards  ram  lore</div>
            <div className="term-line out"><span className="accent">projects/</span> <span style={{ color: 'var(--fg-dim)' }}>({projects.length} items &mdash; ls projects)</span></div>
            <div className="term-line out"><span className="accent">settings/</span> <span style={{ color: 'var(--fg-dim)' }}>appearance &amp; tweaks</span></div>
            <div className="term-line out" style={{ marginTop: 6, color: 'var(--fg-dim)' }}>cd into any of these</div>
          </div>
        );
      },
    },
    resume: {
      desc: 'open the PDF',
      run: (a: string[], ctx: CommandContext) => { openUrl(L.resume); ctx.ok('opening resume.pdf in a new tab'); },
    },

    changelog: {
      desc: 'changes by version',
      run: (a: string[], ctx: CommandContext) => { ctx.node(<Changelog />); },
    },

    theme: {
      desc: 'switch color theme',
      usage: '[light|dark]',
      args: ['light', 'dark', 'toggle'],
      run: (args: string[], ctx: CommandContext) => {
        const cur = api.getState().theme;
        let next = args[0];
        if (!next || next === 'toggle') next = cur === 'dark' ? 'light' : 'dark';
        if (next !== 'light' && next !== 'dark') return ctx.err(`unknown theme "${next}" — try light or dark`);
        api.setTheme(next);
        ctx.ok(`theme set to ${next}`);
      },
    },

    open: {
      desc: 'view a project',
      usage: '<project>',
      args: () => projectKeys,
      run: (args: string[], ctx: CommandContext) => {
        const key = projectKey(args.join(' '));
        if (!key) return ctx.err('usage: open <project> — try "open ' + (projectKeys[0] || 'tenet') + '"');
        const matches = projects.filter((x) => x.key === key || x.key.startsWith(key));
        if (matches.length > 1) return ctx.err('ambiguous project: ' + matches.map((p) => p.key).join(', '));
        const p = matches[0];
        if (!p) return ctx.err(`no project "${key}" — run ls projects`);
        api.openProject(p.title);
        ctx.ok(`opening ${p.title}`);
      },
    },

    whoami: {
      desc: 'a quick intro',
      run: (a: string[], ctx: CommandContext) => {
        ctx.node(
          <div className="term-block">
            <div className="term-line out"><span className="accent">Timothy Ou</span> — full-stack engineer &amp; AI builder</div>
            <div className="term-line out">junior cs @ cal state fullerton</div>
            <div className="term-line out">figma campus leader · openai product lab · fullyhacks director</div>
            <div className="term-line out" style={{ color: 'var(--fg-dim)' }}>interests: full-stack · ai/ml · product</div>
          </div>
        );
      },
    },

    contact: {
      desc: 'how to reach me',
      run: (_, ctx) => ctx.node(
        <div className="term-block term-contact">
          {contacts.map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer">
              {label} <span aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
      ),
    },
    reveal: {
      desc: 'photo reveal mode',
      usage: '[ascii|realistic]',
      args: ['ascii', 'realistic'],
      run: (args: string[], ctx: CommandContext) => {
        const s = api.getState();
        const cur = (s.hoverReveal === true || s.hoverReveal === 'ascii') ? 'ascii' : 'realistic';
        let next = (args[0] || '').toLowerCase();
        if (next === 'real') next = 'realistic';
        if (!next) next = cur === 'ascii' ? 'realistic' : 'ascii';
        if (next !== 'ascii' && next !== 'realistic') return ctx.err('usage: reveal ascii | realistic');
        api.setTweak('hoverReveal', next);
        ctx.ok(`photo reveal → ${next} (${next === 'ascii' ? 'hover to see photo' : 'hover to see ascii'})`);
      },
    },

    font: {
      desc: 'change the mono font',
      usage: '<name>',
      args: ['JetBrains', 'IBM', 'Fira', 'Space'],
      run: (args: string[], ctx: CommandContext) => {
        const map: Record<string, string> = { jetbrains: 'JetBrains Mono', ibm: 'IBM Plex Mono', fira: 'Fira Code', space: 'Space Mono' };
        const k = (args[0] || '').toLowerCase();
        if (!map[k]) return ctx.err('try: font jetbrains | ibm | fira | space');
        api.setTweak('font', map[k]);
        ctx.ok(`font set to ${map[k]}`);
      },
    },
    snake: { desc: 'play classic Snake', run: (_, ctx) => ctx.playGame('snake') },
    tetris: { desc: 'clear lines', run: (_, ctx) => ctx.playGame('tetris') },
    etch: { desc: 'draw with pixels', run: (_, ctx) => ctx.playGame('etch') },
    clear: { desc: 'clear screen', run: (a: string[], ctx: CommandContext) => { ctx.clear(); ctx.node(<WelcomeBanner />); } },
    exit: { desc: 'close terminal', run: (a: string[], ctx: CommandContext) => ctx.close() },

    sudo: { hidden: true, desc: 'ask for root', run: (a: string[], ctx: CommandContext) => ctx.err("nice try. you don't have root here :)") },
    matcha: makeEasterToggle('matcha', 'matcha mode on 🍵 brewing...', 'matcha mode off. back to terminal.'),
    unmatcha: makeEasterOff('matcha', 'matcha mode off'),
    coffee: { hidden: true, desc: 'order a drink', run: (a: string[], ctx: CommandContext) => ctx.out('we use matcha in this house. try `matcha`.') },
    disc: { hidden: true, desc: 'play the dino game', usage: 'network', args: ['network'], run: (args: string[], ctx: CommandContext) => {
      if ((args[0] || '').toLowerCase() !== 'network') return ctx.err('usage: disc network');
      ctx.err('✕ network connection lost.');
      ctx.out('no internet — but here is something to do:');
      ctx.node(<Suspense fallback={<div role="status">Loading game…</div>}><DinoGame /></Suspense>);
    } },
    disconnect: { hidden: true, desc: 'play the dino game', usage: 'network', args: ['network'], run: (args: string[], ctx: CommandContext) => cmds.disc.run(args, ctx) },
    rm: { hidden: true, desc: 'try deleting a file', run: (a: string[], ctx: CommandContext) => ctx.err('absolutely not.') },
    timmy: makeEasterToggle('lavender', 'lavender mode on 💜', 'lavender mode off.'),
    untimmy: makeEasterOff('lavender', 'lavender mode off'),
  };
  return cmds;
}

// Repeated with every log, because feeding the fire wipes the lines before it.
const PUT_OUT_HINT = 'say "put it out" when you\'re warm.';

export default function Terminal({ open, onClose, api, snow = false }: { open: boolean; onClose: () => void; api: TerminalApi; snow?: boolean }) {
  const [lines, setLines] = useState<any[]>([]);
  const [game, setGame] = useState<GameName | null>(null);
  const ActiveGame = game && games[game];
  // The fire. `rise` is how far the window lifts to stay centered as it grows.
  const [fire, setFire] = useState({ lit: false, used: false, logs: 0, rise: 0 });
  // True until a command prints something that would sit on top of a snowman.
  const [clear, setClear] = useState(true);
  const winRef = useRef<HTMLDivElement>(null);
  const midRef = useRef<HTMLDivElement>(null);
  const sizeBeforeFire = useRef<{ height: string; marginTop: string } | null>(null);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const [pos, setPos] = useState(() => {
    if (typeof window === 'undefined') return { x: 20, y: 20 }
    // Sizes match v2.css. On a tablet it sits high, clear of the on-screen keyboard.
    const [width, height, space] = matches(TOUCH) ? [680, 420, 0.55] : [580, 360, 1]
    return {
      x: Math.max(20, (window.innerWidth - width) / 2),
      y: Math.max(20, (window.innerHeight * space - height) / 2),
    }
  });
  const [isDragging, setIsDragging] = useState(false);
  const [navPath, setNavPath] = useState<string[]>([]);
  // On phones, track the visual viewport so the input row stays above the
  // on-screen keyboard instead of being pushed off the bottom of the screen.
  const [vv, setVv] = useState<{ h: number; top: number } | null>(null);
  const dragOffset = useRef<{ active: boolean; dx: number; dy: number }>({ active: false, dx: 0, dy: 0 });
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const commands = useMemo(() => buildCommands(api, () => navPath, setNavPath), [api, navPath]);
  const commandNames = navPath[0] === 'settings' ? [...ESSENTIALS, ...SETTINGS] : ESSENTIALS;

  // Drag handlers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragOffset.current.active) return;
      setPos({ x: Math.max(0, e.clientX - dragOffset.current.dx), y: Math.max(0, e.clientY - dragOffset.current.dy) });
    };
    const onUp = () => {
      if (!dragOffset.current.active) return;
      dragOffset.current.active = false;
      setIsDragging(false);
      document.body.style.userSelect = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  // Turning a tablet must not leave the terminal off the side of the screen.
  useEffect(() => {
    const onResize = () => {
      const win = winRef.current;
      if (!win || !matches(TOUCH)) return;
      setPos((p) => ({
        x: Math.max(0, Math.min(p.x, window.innerWidth - win.offsetWidth)),
        y: Math.max(0, Math.min(p.y, window.innerHeight - win.offsetHeight)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onBarPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragOffset.current = { active: true, dx: e.clientX - pos.x, dy: e.clientY - pos.y };
    setIsDragging(true);
    document.body.style.userSelect = 'none';
  };

  // Keep the terminal height pinned to the visual viewport on phones so the
  // keyboard can't hide the input line. Only active under the mobile breakpoint.
  useEffect(() => {
    if (!open) return;
    const view = window.visualViewport;
    if (!view) return;
    const mq = window.matchMedia(FULL_WINDOW);
    const update = () => {
      if (mq.matches) setVv({ h: view.height, top: view.offsetTop });
      else setVv(null);
    };
    update();
    view.addEventListener('resize', update);
    view.addEventListener('scroll', update);
    mq.addEventListener('change', update);
    return () => {
      view.removeEventListener('resize', update);
      view.removeEventListener('scroll', update);
      mq.removeEventListener('change', update);
    };
  }, [open]);

  // welcome banner on first open
  useEffect(() => {
    if (open && lines.length === 0) {
      setLines([{ kind: 'node', node: <WelcomeBanner /> }]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) setGame(null);
    else if (!game) inputRef.current?.focus();
  }, [open, game]);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [lines, open, vv, game, fire.lit]);

  // Closing the terminal puts the fire out.
  useEffect(() => {
    if (open) return;
    setFire((f) => f.used ? { lit: false, used: false, logs: 0, rise: 0 } : f);
    coolClimate();
  }, [open]);
  useEffect(() => coolClimate, []);

  // The window grows to make room for the fire and shrinks once it is out.
  useLayoutEffect(() => {
    const win = winRef.current;
    const before = sizeBeforeFire.current;
    sizeBeforeFire.current = null;
    if (!win?.animate || !before || motionOff()) return;
    const { height, marginTop } = getComputedStyle(win);
    win.animate([before, { height, marginTop }], { duration: 700, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  }, [fire.lit]);

  // ---- completion ----
  const getCompletion = (val: string) => {
    const lead = val.replace(/^\s+/, '');
    if (!lead) return null;
    const trailingSpace = /\s$/.test(val);
    const tokens = lead.split(/\s+/);
    if (tokens.length === 1 && !trailingSpace) {
      const tok = tokens[0].toLowerCase();
      const match = commandNames.find((c) => c.startsWith(tok) && c !== tok);
      if (match) return { full: match, suffix: match.slice(tok.length), isCmd: true };
    }
    const weather = finishWeather(lead);
    if (weather) return { ...weather, isCmd: false };
    const cmd = commands[tokens[0].toLowerCase()];
    if (!cmd || cmd.hidden || !cmd.args || tokens.length > 2) return null;
    const opts = typeof cmd.args === 'function' ? cmd.args() : cmd.args;
    const argTok = trailingSpace ? '' : (tokens[1] || '');
    const match = opts.find((o: string) => o.toLowerCase().startsWith(argTok.toLowerCase()) && o.toLowerCase() !== argTok.toLowerCase());
    if (match) return { full: tokens[0] + ' ' + match, suffix: match.slice(argTok.length), isCmd: false };
    return null;
  };
  const completion = getCompletion(input);

  const acceptCompletion = () => {
    if (!completion) return;
    let next = completion.full;
    const cmd = commands[next.split(/\s+/)[0]];
    if (completion.isCmd && cmd && cmd.args) next += ' ';
    setInput(next);
  };

  // ---- run ----
  const ctxFor = () => {
    const push = (kind: string, payload: any) => setLines((ls) => [...ls, kind === 'node' ? { kind, node: payload } : { kind, text: payload }]);
    return {
      out: (t: any) => push('out', t),
      ok: (t: any) => push('ok', t),
      err: (t: any) => push('err', t),
      node: (n: any) => push('node', n),
      playGame: setGame,
      clear: () => setLines([]),
      close: () => setTimeout(onClose, 120),
    };
  };

  const tendFire = (request: 'light' | 'out', ctx: CommandContext) => {
    if (request === 'light' && fire.lit) {
      setFire((f) => ({ ...f, logs: f.logs + 1 }));
      ctx.ok('tossed another log on.');
      ctx.out(PUT_OUT_HINT);
      return;
    }
    if (request === 'out' && !fire.lit) return ctx.out('nothing is burning.');
    if (winRef.current) {
      const { height, marginTop } = getComputedStyle(winRef.current);
      sizeBeforeFire.current = { height, marginTop };
    }
    if (request === 'light') {
      setFire({ lit: true, used: true, logs: 0, rise: Math.max(0, Math.min(70, pos.y - 20)) });
      ctx.ok('come sit by the fire.');
      ctx.out(PUT_OUT_HINT);
    } else {
      // A terminal made taller by hand stays lifted if its prompt would drop off the screen.
      const height = parseFloat(winRef.current?.style.height || '') || (matches(TOUCH) ? 420 : 360);
      const over = Math.max(0, pos.y + height + 20 - window.innerHeight);
      setFire((f) => ({ ...f, lit: false, logs: 0, rise: Math.min(f.rise, over) }));
      ctx.ok('fire out. bundle up.');
    }
  };

  const submit = () => {
    const typed = input.trim();
    const pathStr = navPath.length ? '~/' + navPath.join('/') : '~/';
    const known = Object.prototype.hasOwnProperty.call(commands, typed.split(/\s+/)[0].toLowerCase());
    const raw = known ? typed : fixWeatherTypo(typed);
    const request = known ? null : fireRequest(raw);
    const building = !known && asksForSnowman(raw) && snow && !motionOff();
    // The fire and the snowman each wipe what came before, so nothing covers them.
    const wipes = !!request || building;
    const line = { kind: 'cmd', text: raw === typed ? input : raw, path: pathStr };
    setLines((ls) => wipes ? [line] : [...ls, line]);
    setClear(wipes || raw.toLowerCase() === 'clear');
    // Puts the on-screen keyboard away, so there is room to see the fire or build.
    if (wipes && matches(TOUCH)) inputRef.current?.blur();
    if (raw) {
      setHistory((h) => [...h, raw]);
      setHistIdx(-1);
      const tokens = raw.split(/\s+/);
      const name = tokens[0].toLowerCase();
      const cmd = commands[name];
      const ctx = ctxFor();
      if (known) {
        try { cmd.run(tokens.slice(1), ctx); }
        catch (e: any) { ctx.err('error: ' + e.message); }
      } else if (asksForSnowman(raw)) {
        if (building) ctx.ok('drag the snow below to roll a ball. stack three.');
        else ctx.out('no snow to roll right now.');
      } else if (request) {
        tendFire(request, ctx);
      } else {
        ctx.err(`command not found: ${name} — type help`);
      }
    }
    setInput('');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' && !e.shiftKey && completion) { e.preventDefault(); acceptCompletion(); return; }
    if (e.key === 'ArrowRight') {
      const el = e.target as HTMLInputElement;
      if (completion && el.selectionStart === input.length) { e.preventDefault(); acceptCompletion(); return; }
    }
    if (e.key === 'Enter') { e.preventDefault(); submit(); return; }
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!history.length) return;
      const idx = histIdx === -1 ? history.length - 1 : Math.max(0, histIdx - 1);
      setHistIdx(idx); setInput(history[idx]);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (histIdx === -1) return;
      const idx = histIdx + 1;
      if (idx >= history.length) { setHistIdx(-1); setInput(''); }
      else { setHistIdx(idx); setInput(history[idx]); }
      return;
    }
  };

  if (!open) return null;

  const focusEnd = () => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    const len = el.value.length;
    try { el.setSelectionRange(len, len); } catch (e) {}
  };

  return (
    <div
      ref={winRef}
      className={`term-win${fire.lit && !game ? ' lit' : ''}${snow ? ' snowy' : ''}`}
      onContextMenu={event => {
        if (ActiveGame && event.target instanceof Element && event.target.closest('button')) {
          event.preventDefault()
        }
      }}
      role="dialog"
      aria-label="terminal"
      style={{
        left: pos.x,
        top: pos.y,
        marginTop: fire.rise && !game ? -fire.rise : undefined,
        ...(vv ? { ['--term-h']: `${vv.h}px`, ['--term-top']: `${vv.top}px` } as React.CSSProperties : {}),
      }}
    >
      <div
        className={`term-bar${isDragging ? ' dragging' : ''}`}
        onPointerDown={onBarPointerDown}
        onMouseDown={(e) => e.preventDefault()}
      >
        <div className="lights"><span></span><span></span><span></span></div>
        <div className="title">timothy_ou — zsh</div>
        <div className="hint" hidden={!!game}>close<span className="kbd" style={{cursor:'pointer'}} onClick={onClose}>esc</span></div>
        <button
          className="term-close"
          aria-label="close terminal"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
        >✕</button>
      </div>
      {ActiveGame ? (
        <Suspense fallback={<div className="term-body" role="status">Loading game…</div>}>
          <ActiveGame onExit={() => setGame(null)} />
        </Suspense>
      ) : <>
        <div className="term-mid" ref={midRef} onMouseDown={(e) => {
          if (e.target instanceof Element && e.target.closest('a, button')) return;
          e.preventDefault();
          focusEnd();
        }}>
          {(snow || fire.used) && (
            <Suspense fallback={null}>
              <Campfire win={winRef} mid={midRef} lit={fire.lit} snow={snow} clear={clear} logs={fire.logs}
                onSnowman={() => setLines([{ kind: 'ok', text: 'you built a snowman. keep it away from the fire.' }])} />
            </Suspense>
          )}
          <div className="term-body" ref={bodyRef}>
          {lines.map((l, i) => {
            if (l.kind === 'node') return <div key={i}>{l.node}</div>;
            if (l.kind === 'cmd') return <div key={i} className="term-line cmd"><span className="ps">{l.path || '~/'} $</span> {l.text}</div>;
            return <div key={i} className={`term-line ${l.kind}`}>{l.text}</div>;
          })}
          </div>
        </div>
        <div className="term-inputrow">
          <span className="ps">{(navPath.length ? '~/' + navPath.join('/') : '~/') + ' $'}</span>
          <div className="term-inputwrap">
            <input
              ref={inputRef}
              className="term-input"
              aria-label="Terminal command"
              value={input}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              enterKeyHint="go"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              onMouseDown={(e) => { e.preventDefault(); focusEnd(); }}
            />
            {completion && (
              <div className="term-ghost" aria-hidden="true">
                <span className="typed">{input}</span><span>{completion.suffix}</span>
                <span className="tabhint">tab</span>
              </div>
            )}
          </div>
          {completion && (
            <button type="button" className="term-complete" aria-label={`Complete ${completion.full}`}
              onMouseDown={e => e.preventDefault()} onClick={() => { acceptCompletion(); inputRef.current?.focus(); }}>
              Tab
            </button>
          )}
        </div>
      </>}
    </div>
  );
}
