import type { KeyboardEvent } from 'react'

// cards hold block layouts that a <button> can't contain, so they get button semantics instead
export function clickable(onActivate: () => void) {
  return {
    role: 'button',
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (event: KeyboardEvent) => {
      // keys on a nested button belong to that button
      if (event.target !== event.currentTarget) return
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      onActivate()
    }
  } as const
}
