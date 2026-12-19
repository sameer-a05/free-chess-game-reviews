// Web Locks coordinate trainer, review and report tabs. Serialize in-process
// too when running in a browser or test environment without Web Locks.
let pending = Promise.resolve()
export async function locked<T>(name: string, task: () => Promise<T>): Promise<T> {
  if (globalThis.navigator?.locks) return await navigator.locks.request(name, task)
  const result = pending.then(task)
  pending = result.then(
    () => {},
    () => {},
  )
  return result
}
