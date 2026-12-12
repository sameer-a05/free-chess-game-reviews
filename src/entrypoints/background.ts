export default defineBackground(() => {
  void browser.storage.local.setAccessLevel({accessLevel:"TRUSTED_CONTEXTS"})
  browser.runtime.onMessage.addListener((message) => {
    if (message?.type !== 'OPEN_REVIEW' || !/^\d+$/.test(message.gameId)) return
    const params = new URLSearchParams({gameId: message.gameId, type: message.gameType})
    void browser.tabs.create({url: browser.runtime.getURL('/review.html') + '?' + params})
  })
})
