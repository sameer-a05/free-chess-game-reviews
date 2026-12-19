// Drill options (plan 2.4), kept in chrome.storage.local under the UI's own key.
import type { Options } from '../types'

export const SETTINGS_KEY = 'trainer.ui.v1'
export interface Settings extends Options {
  /** A pack id, or '' for all repertoires. */
  pack: string
  /** Play it out strength, an index into LEVELS. */
  level: number
}
export const DEFAULT_SETTINGS: Settings = { dueFirst: true, mainOnly: false, includeRare: false, pack: '', level: 0 }

export async function loadSettings(): Promise<Settings> {
  try {
    const value = (await browser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY] as Partial<Settings> | undefined
    const s = { ...DEFAULT_SETTINGS }
    if (value && typeof value === 'object') {
      for (const name of ['dueFirst', 'mainOnly', 'includeRare'] as const)
        if (typeof value[name] === 'boolean') s[name] = value[name]
      if (typeof value.pack === 'string') s.pack = value.pack
      if (Number.isInteger(value.level) && value.level! >= 0 && value.level! <= 2) s.level = value.level!
    }
    return s
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: Settings) {
  return browser.storage.local.set({ [SETTINGS_KEY]: settings }).catch(() => {})
}
