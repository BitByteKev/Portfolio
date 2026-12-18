(() => {
  const page = document.currentScript?.dataset.page
  if (!page || navigator.cookieEnabled === false || navigator.globalPrivacyControl ||
      navigator.doNotTrack === '1' || window.top !== window.self) return

  let timer, sending = false
  async function checkIn() {
    if (sending || document.visibilityState !== 'visible') return
    sending = true
    try {
      await fetch('/api/visitors', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        referrerPolicy: 'origin',
        body: JSON.stringify({page, language: /^es/i.test(document.documentElement.lang) ? 'ES' : 'EN'}),
        signal: AbortSignal.timeout(9000)
      })
    } catch {
      // A missed check-in never interrupts the site or its forms.
    } finally {
      sending = false
    }
  }
  function stop() { clearInterval(timer) }
  function resume() {
    stop()
    if (document.visibilityState !== 'visible') return
    checkIn()
    timer = setInterval(checkIn, 20000)
  }
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('pagehide', stop)
  window.addEventListener('pageshow', event => { if (event.persisted) resume() })
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', resume, {once:true})
  else resume()
})()
