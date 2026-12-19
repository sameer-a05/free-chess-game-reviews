// The trainer page: routes between Home and the study modes with ?pack, ?path and ?mode.
import { NAME } from '../../lib/config'
import { brand } from '../../ui/shared'
import { icon } from '../../ui/icons'
import { preloadSounds } from '../../ui/sound'
import { connectSoundControls, soundControls } from '../../ui/sound-settings'
import type { Pack } from '../types'
import { linkFor, loadPacks, parseLink, type Mode } from './data'
import { mountDrill } from './drill'
import { mountHome } from './home'
import { mountEditor } from './editor'
import { mountLearn } from './learn'
import { mountPlayout } from './playout'
import { loadSettings, saveSettings, type Settings } from './settings'

export async function startTrainer(app: HTMLElement) {
  document.title = 'Opening Trainer · ' + NAME
  app.innerHTML = `<div class="page">
    <header class="top">
      <a class="home-link" href="trainer.html" aria-label="Opening Trainer home">${brand}</a>
      <span class="title">Opening Trainer</span>
      <nav class="links" aria-label="Pages"><a href="review.html" id="to-reviews">${icon('graph', 16)}Game reviews</a></nav>
      ${soundControls()}
    </header>
    <main id="view"></main>
  </div>`
  connectSoundControls(app)
  void preloadSounds()
  const view = app.querySelector<HTMLElement>('#view')!
  let packs: Pack[] = []
  let fixture = false
  try {
    ;({ packs, fixture } = await loadPacks())
  } catch {
    packs = []
  }
  let settings: Settings = await loadSettings()
  let teardown: (() => void) | undefined

  /** Packs edited elsewhere on the page (the report's Add a line, the editor) replace the copy
   * loaded at start, so links into the new moves validate. */
  function update(pack: Pack) {
    const i = packs.findIndex((p) => p.id === pack.id)
    if (i >= 0) packs[i] = pack
  }
  function open(mode: Mode, pack?: Pack, path: string[] = [], due = false) {
    if (pack) update(pack)
    history.pushState(null, '', linkFor(mode, pack, path, due))
    route()
  }
  function home(notice?: string) {
    if (location.search) history.pushState(null, '', location.pathname)
    route(notice)
  }

  function route(notice?: string) {
    teardown?.()
    teardown = undefined
    window.scrollTo(0, 0)
    const link = parseLink(location.search, packs)
    if (!link || 'error' in link || !packs.length) {
      if (link && location.search) history.replaceState(null, '', location.pathname)
      void mountHome(view, {
        packs,
        fixture,
        notice: notice ?? (link && 'error' in link ? link.error : undefined),
        open,
      })
      view.querySelector<HTMLElement>('h1')?.focus?.()
      return
    }
    if (link.mode === 'drill') {
      teardown = mountDrill(view, {
        packs,
        pack: link.pack,
        path: link.path,
        due: link.due,
        settings,
        saveSettings(s) {
          settings = s
          void saveSettings(s)
        },
        home: () => home(),
        open,
      })
      return
    }
    const settingsHooks = {
      settings,
      saveSettings(s: Settings) {
        settings = s
        void saveSettings(s)
      },
    }
    if (link.mode === 'learn' && link.pack) {
      teardown = mountLearn(view, { pack: link.pack, path: link.path, home: () => home(), open })
      return
    }
    if (link.mode === 'play' && link.pack) {
      teardown = mountPlayout(view, { pack: link.pack, path: link.path, ...settingsHooks, home: () => home(), open })
      return
    }
    if (link.mode === 'edit' && link.pack) {
      teardown = mountEditor(view, { pack: link.pack, path: link.path, update, home: () => home(), open })
      return
    }
    history.replaceState(null, '', location.pathname)
    route('Pick a repertoire first.')
  }

  window.addEventListener('popstate', () => route())
  route()
}
