import { gsap } from '~/utils/gsap'
import { mixPoint, toClipPath } from '~/utils/geometry'
import type { Quad } from '~/utils/geometry'
import { BAND_GREY } from '~/utils/project-colors'

const DURATION = 0.9
/** Retard du bas de la bande sur le haut : le bord de la couleur avance en biais, comme à l'ouverture de la bande */
const LAG = 0.07

/** Une couleur qui traverse la bande. `top` et `bottom` : avancée de son bord en haut et en bas, de 0 à 1 */
interface Sweep { element: HTMLElement, top: number, bottom: number, forward: boolean, timeline?: gsap.core.Timeline }

/** Dernière couleur affichée, que la liste suivante reprend. État du navigateur seulement */
let current = BAND_GREY

/** Couleur de la bande : chaque nouvelle couleur recouvre la précédente avec le mouvement d'ouverture de la bande. */
export function createBandColors (band: HTMLElement) {
  let sweeps: Sweep[] = []
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function clear () {
    for (const { element, timeline } of sweeps) {
      timeline?.kill()
      element.remove()
    }
    sweeps = []
  }

  function set (color: string) {
    clear()
    current = color
    band.style.background = color
  }

  /** Vers la droite, ou vers la gauche si `forward` est faux. Plusieurs couleurs peuvent se suivre pendant un défilement rapide */
  function sweep (color: string, forward = true, duration = DURATION) {
    if (color === current) { return }
    if (reduced) { set(color); return }
    current = color
    const element = document.createElement('span')
    element.style.background = color
    element.style.clipPath = 'polygon(0 0, 0 0, 0 0)'
    band.append(element)
    const state: Sweep = { element, top: 0, bottom: 0, forward }
    sweeps.push(state)
    state.timeline = gsap.timeline({
      onComplete () {
        // Celles d'en dessous sont recouvertes
        for (const covered of sweeps.splice(0, sweeps.indexOf(state) + 1)) {
          covered.timeline?.kill()
          covered.element.remove()
        }
        band.style.background = color
      },
    })
      .to(state, { top: 1, duration, ease: 'power4.inOut' }, 0)
      .to(state, { bottom: 1, duration, ease: 'power4.inOut' }, LAG)
  }

  return {
    current: () => current,
    set,
    sweep,
    /** Suit la forme de la bande, qui peut s'ouvrir ou s'agrandir pendant qu'une couleur la traverse */
    render ({ p1, p2, p3, p4 }: Quad) {
      for (const { element, top, bottom, forward } of sweeps) {
        element.style.clipPath = toClipPath(forward
          ? { p1, p2: mixPoint(p1, p2, top), p3: mixPoint(p4, p3, bottom), p4 }
          : { p1: mixPoint(p2, p1, top), p2, p3, p4: mixPoint(p3, p4, bottom) })
      }
    },
    dispose: clear,
  }
}
