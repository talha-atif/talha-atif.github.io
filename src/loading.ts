/**
 * Drives the loading screen in index.html. It lives in the HTML, not in React, so it is there
 * before any code has arrived. Every step below is reported by real work, not by a timer.
 */
const root = document.documentElement
const el = document.getElementById('loading')
let at = 0

export function progress(value: number, what: string) {
  if (!el || value <= at) return
  at = value
  el.style.setProperty('--at', String(value))
  el.querySelector('.load-track')!.setAttribute('aria-valuenow', String(Math.round(value * 100)))
  el.querySelector('.load-what')!.textContent = what
  el.querySelector('.load-number')!.textContent = `${Math.round(value * 100)}%`
}

/** Opens the page. Safe to call more than once. */
export function openPage() {
  if (!root.classList.contains('loading')) return
  progress(1, 'Ready')
  el?.classList.add('plugged')
  // Leave a moment to see the plug go in.
  setTimeout(() => window.openNow?.(), 480)
}

declare global {
  interface Window { openNow?: () => void }
}
