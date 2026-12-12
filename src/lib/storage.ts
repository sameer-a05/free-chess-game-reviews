export async function getUsername(): Promise<string> {
  return ((await browser.storage.local.get('username')).username as string) || ''
}
export async function saveUsername(username: string) {
  await browser.storage.local.set({ username })
}
