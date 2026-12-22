import { clamp } from '~/utils/geometry'

const pointer = { x: 0, y: 0, moved: false, isTouch: false }
let listening = false

/** Position du pointeur, partagée par toutes les animations. */
export function usePointer () {
  if (import.meta.client && !listening) {
    listening = true
    pointer.x = window.innerWidth / 2
    pointer.y = window.innerHeight / 2
    const update = (event: PointerEvent) => {
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.moved = true
      pointer.isTouch = event.pointerType === 'touch'
    }
    window.addEventListener('pointermove', update, { passive: true, capture: true })
    window.addEventListener('pointerdown', update, { passive: true, capture: true })
  }
  return pointer
}

/** Pointeur ramené entre 0 et 1 dans la fenêtre. */
export const pointerRatio = () => ({
  x: clamp(0, 1, pointer.x / window.innerWidth),
  y: clamp(0, 1, pointer.y / window.innerHeight),
})
