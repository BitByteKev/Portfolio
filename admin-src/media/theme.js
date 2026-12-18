// Runs before the panel stylesheet so even the first frame uses the saved theme.
(() => {
  const key = 'kc-admin-theme'
  const root = document.documentElement
  const device = matchMedia('(prefers-color-scheme: dark)')
  const valid = value => value === 'light' || value === 'dark' ? value : 'system'

  function apply(value) {
    const preference = valid(value)
    root.dataset.appearance = preference
    root.dataset.theme = preference === 'system' ? (device.matches ? 'dark' : 'light') : preference
    window.dispatchEvent(new Event('kc-theme-changed'))
  }
  function load() {
    let saved
    try { saved = localStorage.getItem(key) } catch {}
    apply(saved)
  }
  load()
  device.addEventListener('change', () => apply(root.dataset.appearance))
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) load()
  })
  window.addEventListener('pageshow', event => { if (event.persisted) load() })
  window.addEventListener('kc-set-theme', event => {
    const preference = valid(event.detail)
    try {
      if (preference === 'system') localStorage.removeItem(key)
      else localStorage.setItem(key, preference)
    } catch {} // The selection still works for this page if storage is unavailable.
    apply(preference)
  })
})()
