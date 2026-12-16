import { icon } from './icons'

/** `chrome.storage.local` keys and defaults (V14 contract §6). */
export const SOUND_DEFAULTS = { soundMuted: false, soundVolume: 0.6 }

export type SoundSettings = { muted: boolean; volume: number }
const settings: SoundSettings = {
  muted: SOUND_DEFAULTS.soundMuted,
  volume: SOUND_DEFAULTS.soundVolume,
}
/** The current settings, kept in step with storage by connectSoundControls. */
export const soundSettings = (): Readonly<SoundSettings> => settings

function volumeOf(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(1, Math.max(0, value))
    : SOUND_DEFAULTS.soundVolume
}

/** One-click mute plus a keyboard-operable volume slider. */
export const soundControls =
  () => `<div class="sound-controls" role="group" aria-label="Move sounds">
  <button type="button" id="sound-mute" aria-pressed="false" aria-label="Mute sounds" title="Mute sounds">${icon('volume', 18)}</button>
  <input type="range" id="sound-volume" min="0" max="100" step="5" value="${Math.round(SOUND_DEFAULTS.soundVolume * 100)}" aria-label="Sound volume" title="Sound volume">
</div>`

/**
 * Wire the controls rendered by soundControls (if present), load the saved
 * settings and follow changes made in other pages. Returns a disconnect function.
 */
export function connectSoundControls(root: ParentNode = document) {
  const mute = root.querySelector<HTMLButtonElement>('#sound-mute')
  const slider = root.querySelector<HTMLInputElement>('#sound-volume')
  function render() {
    if (mute) {
      mute.setAttribute('aria-pressed', String(settings.muted))
      mute.title = settings.muted ? 'Unmute sounds' : 'Mute sounds'
      mute.innerHTML = icon(settings.muted ? 'mute' : 'volume', 18)
    }
    if (slider) {
      const percent = Math.round(settings.volume * 100)
      if (slider.valueAsNumber !== percent) slider.value = String(percent)
      slider.setAttribute('aria-valuetext', percent + '%')
      slider.classList.toggle('off', settings.muted)
    }
  }
  function apply(values: Record<string, unknown>) {
    if ('soundMuted' in values) settings.muted = values.soundMuted === true
    if ('soundVolume' in values) settings.volume = volumeOf(values.soundVolume)
    render()
  }
  const save = (values: Record<string, unknown>) =>
    void browser.storage.local.set(values).catch(() => {})
  render()
  void browser.storage.local
    .get(Object.keys(SOUND_DEFAULTS))
    .then(apply)
    .catch(() => {})
  const changed = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'local') return
    const values: Record<string, unknown> = {}
    for (const key of Object.keys(SOUND_DEFAULTS))
      if (changes[key]) values[key] = changes[key].newValue
    if (Object.keys(values).length) apply(values)
  }
  browser.storage.onChanged.addListener(changed)
  if (mute)
    mute.onclick = () => {
      settings.muted = !settings.muted
      render()
      save({ soundMuted: settings.muted })
    }
  if (slider) {
    // Update at once while dragging and save when the value is committed, so a
    // storage echo of an older value can never pull the thumb back.
    slider.oninput = () => {
      settings.volume = volumeOf(slider.valueAsNumber / 100)
      // Turning the volume up is an unmistakable request for sound.
      if (settings.muted && settings.volume > 0) settings.muted = false
      render()
    }
    slider.onchange = () => save({ soundVolume: settings.volume, soundMuted: settings.muted })
  }
  return () => browser.storage.onChanged.removeListener(changed)
}
