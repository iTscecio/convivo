// Blocca lo scorrimento della pagina sotto un pannello aperto (anche su iPhone).
import { useEffect } from 'react'

let locks = 0
let savedY = 0

function lock() {
  if (locks++ > 0) return
  savedY = window.scrollY
  const b = document.body.style
  b.position = 'fixed'
  b.top = `-${savedY}px`
  b.left = '0'
  b.right = '0'
  b.width = '100%'
  b.overflow = 'hidden'
  document.documentElement.style.overscrollBehavior = 'none'
}

function unlock() {
  if (--locks > 0) return
  locks = 0
  const b = document.body.style
  b.position = ''
  b.top = ''
  b.left = ''
  b.right = ''
  b.width = ''
  b.overflow = ''
  document.documentElement.style.overscrollBehavior = ''
  window.scrollTo(0, savedY)
}

export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return
    lock()
    return unlock
  }, [active])
}
