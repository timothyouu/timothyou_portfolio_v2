'use client'

import { useState } from 'react'
import type { Tweaks } from './useTweaks'
import Changelog from './Changelog'
import { revealFrom } from '@/lib/v2/motion'

type Props = {
  t: Tweaks
  setTweak: <K extends keyof Tweaks>(k: K, v: Tweaks[K]) => void
  onClose: () => void
  /** The lights and snow switches only show while there is something to switch off. */
  holidaySeason?: boolean
}

const fonts = ['JetBrains Mono', 'IBM Plex Mono', 'Fira Code', 'Space Mono']

export default function SettingsPanel({ t, setTweak, onClose, holidaySeason = false }: Props) {
  const cur = t.hoverReveal === 'ascii' ? 'ascii' : 'realistic'
  const [showChangelog, setShowChangelog] = useState(false)
  return (
    <div className="settings-panel settings-panel--topright">
      <div className="settings-header">
        <span>settings</span>
        <button className="settings-close" onClick={onClose}>✕</button>
      </div>
      <div className="settings-row">
        <span className="settings-label">theme</span>
        <div className="settings-seg">
          {(['light', 'dark'] as const).map((v) => (
            <button key={v} className={t.theme === v ? 'active' : ''} onClick={(e) => { if (t.theme !== v) revealFrom(e.currentTarget, () => setTweak('theme', v)) }}>{v}</button>
          ))}
        </div>
      </div>
      <div className="settings-row">
        <span className="settings-label">font</span>
        <select className="settings-select" value={t.font} onChange={(e) => setTweak('font', e.target.value)}>
          {fonts.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
      </div>
      <div className="settings-row">
        <span className="settings-label">photo reveal</span>
        <div className="settings-seg">
          {(['ascii', 'realistic'] as const).map((v) => (
            <button key={v} className={cur === v ? 'active' : ''} onClick={() => setTweak('hoverReveal', v)}>{v}</button>
          ))}
        </div>
      </div>
      {(holidaySeason ? ['motion', 'lights', 'snow'] as const : ['motion'] as const).map((name) => (
        <div className="settings-row" key={name}>
          <span className="settings-label">{name}</span>
          <div className="settings-seg">
            {(['on', 'off'] as const).map((v) => {
              const active = t[name] === (v === 'on')
              return <button key={v} className={active ? 'active' : ''} aria-label={`${name} ${v}`} aria-pressed={active} onClick={() => setTweak(name, v === 'on')}>{v}</button>
            })}
          </div>
        </div>
      ))}
      <div className="settings-divider" />
      <button
        className="settings-changelog-toggle"
        aria-expanded={showChangelog}
        onClick={() => setShowChangelog((s) => !s)}
      >
        <span>changelog</span>
        <span aria-hidden="true">{showChangelog ? '▲' : '▼'}</span>
      </button>
      {showChangelog && (
        <div className="settings-changelog">
          <Changelog />
        </div>
      )}
    </div>
  )
}
