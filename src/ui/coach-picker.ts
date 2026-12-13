import { icon } from './icons'
import { element } from './shared'

const coaches = ['Mira', 'Jonah', 'Lin', 'Theo'] as const
type Coach = (typeof coaches)[number]
const portrait = (coach: Coach) => `<span class="portrait" data-coach="${coach}" aria-hidden="true"></span>`

export function connectCoachPicker() {
  const trigger = element<HTMLButtonElement>('#coach-picker')
  let current: Coach = coaches[0]
  function display(value: unknown) {
    current = coaches.find((name) => name === value) ?? coaches[0]
    trigger.innerHTML = portrait(current) + `<span class="edit">${icon('edit', 12)}</span>`
    trigger.title = `Change coach · ${current}`
    trigger.setAttribute('aria-label', trigger.title)
    for (const option of document.querySelectorAll<HTMLButtonElement>('.coach-options button')) {
      option.setAttribute('aria-pressed', String(option.value === current))
    }
  }
  display(current)
  void browser.storage.local.get('coach').then(({ coach }) => display(coach)).catch(() => {})
  const changed = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === 'local' && changes.coach) display(changes.coach.newValue)
  }
  browser.storage.onChanged.addListener(changed)

  trigger.onclick = () => {
    const dialog = document.createElement('dialog')
    dialog.className = 'coach-dialog'
    dialog.setAttribute('aria-labelledby', 'coach-title')
    dialog.innerHTML = `<div class="inline"><h2 id="coach-title">Choose your coach</h2>
      <button aria-label="Close">${icon('close', 20)}</button></div>
      <div class="coach-options"></div>
      <p role="alert" hidden>Couldn’t save your choice. Please try again.</p>`
    dialog.querySelector('button')!.onclick = () => dialog.close()
    const options = dialog.querySelector('.coach-options')!
    for (const coach of coaches) {
      const option = document.createElement('button')
      option.value = coach
      option.setAttribute('aria-pressed', String(coach === current))
      option.innerHTML = `${portrait(coach)}<span>${coach}</span>${icon('check', 19)}`
      option.onclick = async () => {
        try {
          await browser.storage.local.set({ coach })
          dialog.close()
        } catch {
          dialog.querySelector<HTMLElement>('[role=alert]')!.hidden = false
        }
      }
      options.append(option)
    }
    dialog.onclose = () => dialog.remove()
    trigger.after(dialog)
    dialog.showModal()
    options.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.focus()
  }
  return () => browser.storage.onChanged.removeListener(changed)
}
